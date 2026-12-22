"""
Playwright-based crawler to fetch official VinFast pages.
Bypasses 403 errors by using a real browser.
"""

import asyncio
import logging
from pathlib import Path

import yaml

try:
    from playwright.async_api import async_playwright
except ImportError:
    print("Error: playwright is not installed. Run: pip install playwright && playwright install chromium")
    import sys
    sys.exit(1)

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = PROJECT_ROOT / "data"
RAW_DIR = DATA_DIR / "raw" / "vinfast"
SOURCES_FILE = DATA_DIR / "sources" / "vinfast_sources.yaml"

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

async def fetch_page(page, url: str, output_path: Path):
    try:
        logger.info(f"Navigating to {url}")
        # Wait until network is mostly idle to ensure dynamic content loads
        response = await page.goto(url, wait_until="networkidle", timeout=60000)

        if response and response.status >= 400:
            logger.warning(f"HTTP {response.status} for {url}")
            return False

        # Give it a bit more time to render JS
        await page.wait_for_timeout(5000)

        content = await page.content()
        if len(content) < 1000:
            logger.warning("Page content too short to be a useful source: %s", url)
            return False
        output_path.parent.mkdir(parents=True, exist_ok=True)
        output_path.write_text(content, encoding="utf-8")
        logger.info(f"Saved {len(content)} bytes to {output_path}")
        return True
    except Exception as e:
        logger.error(f"Failed to fetch {url}: {e}")
        return False

async def crawl():
    if not SOURCES_FILE.exists():
        logger.error(f"Sources file not found: {SOURCES_FILE}")
        return

    with open(SOURCES_FILE, encoding="utf-8") as f:
        sources_data = yaml.safe_load(f)

    urls_to_crawl = []

    # Extract general sources
    for source in sources_data.get("vinfast", {}).get("general_sources", []):
        if source.get("url"):
            urls_to_crawl.append({
                "vehicle_id": "general",
                "source_id": source["source_id"],
                "url": source["url"],
                "is_pdf": source["url"].endswith(".pdf")
            })

    # Extract vehicle-specific sources
    vehicles = sources_data.get("vinfast", {}).get("vehicles", {})
    for vehicle_id, vehicle_data in vehicles.items():
        for category, sources_list in vehicle_data.items():
            if isinstance(sources_list, list):
                for source in sources_list:
                    if source.get("url"):
                        urls_to_crawl.append({
                            "vehicle_id": vehicle_id,
                            "source_id": source["source_id"],
                            "url": source["url"],
                            "is_pdf": source["url"].lower().endswith(".pdf")
                        })

    if not urls_to_crawl:
        logger.info("No URLs found to crawl.")
        return

    # Use playwright for HTML pages
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            viewport={"width": 1920, "height": 1080}
        )
        page = await context.new_page()

        for task in urls_to_crawl:
            vehicle_id = task["vehicle_id"]
            source_id = task["source_id"]
            url = task["url"]
            is_pdf = task.get("is_pdf", False)

            output_dir = RAW_DIR / vehicle_id

            if is_pdf:
                # We can handle PDFs differently, skipping for browser crawl
                logger.info(f"Skipping PDF for browser crawl: {url}. Use HTTP GET instead.")
                continue

            output_path = output_dir / f"{source_id}.html"

            await fetch_page(page, url, output_path)
            # Be nice to the server
            await asyncio.sleep(3)

        await browser.close()

if __name__ == "__main__":
    asyncio.run(crawl())
