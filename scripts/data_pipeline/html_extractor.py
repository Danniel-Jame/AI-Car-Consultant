"""
Parses raw HTML from data/raw and extracts structured data.
"""
import json
import logging
from pathlib import Path

try:
    from bs4 import BeautifulSoup
except ImportError:
    print("Error: beautifulsoup4 is not installed. Run: pip install beautifulsoup4")
    import sys
    sys.exit(1)

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = PROJECT_ROOT / "data"
RAW_DIR = DATA_DIR / "raw" / "vinfast"
PROCESSED_DIR = DATA_DIR / "processed"

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

def extract_from_html(html_path: Path):
    if not html_path.exists():
        logger.error(f"File not found: {html_path}")
        return None

    html_content = html_path.read_text(encoding="utf-8")
    soup = BeautifulSoup(html_content, "html.parser")

    title = soup.title.string if soup.title else ""

    # Strip scripts and styles to get clean text
    for script in soup(["script", "style", "noscript", "meta", "link"]):
        script.extract()

    text = soup.get_text(separator="\n", strip=True)

    logger.info(f"Extracted {len(text)} chars from {html_path.name}")

    # Extract structural elements
    headings = [h.get_text(strip=True) for h in soup.find_all(['h1', 'h2', 'h3']) if h.get_text(strip=True)]

    return {
        "title": title,
        "text_length": len(text),
        "headings": headings[:10]  # Store top 10 headings as preview
    }

def main():
    if not RAW_DIR.exists():
        logger.error(f"Raw directory not found: {RAW_DIR}. Run crawler first.")
        return

    results = {}

    for vehicle_dir in RAW_DIR.iterdir():
        if vehicle_dir.is_dir():
            vehicle_id = vehicle_dir.name
            results[vehicle_id] = {}
            for html_file in vehicle_dir.glob("*.html"):
                logger.info(f"Processing {html_file}")
                data = extract_from_html(html_file)
                if data:
                    results[vehicle_id][html_file.stem] = data

    # Save a summary report
    quality_dir = DATA_DIR / "quality"
    quality_dir.mkdir(parents=True, exist_ok=True)
    report_path = quality_dir / "html_extraction_report.json"

    report_path.write_text(
        json.dumps(results, indent=2, ensure_ascii=False),
        encoding="utf-8"
    )
    logger.info(f"Extraction report saved to {report_path}")

if __name__ == "__main__":
    main()
