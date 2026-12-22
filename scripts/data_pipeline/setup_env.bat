@echo off
echo Installing Python dependencies for Data Pipeline...
pip install playwright pyyaml beautifulsoup4

echo.
echo Installing Playwright Browsers (Chromium)...
playwright install chromium

echo.
echo Environment setup complete!
echo You can now run the crawler:
echo python scripts\data_pipeline\crawler.py
pause
