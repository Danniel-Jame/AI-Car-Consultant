@echo off
REM Cross-platform Python launcher for AI log hooks (Windows cmd.exe).
REM Tries each interpreter by executing it, not only by checking PATH. Some
REM Windows machines expose py.exe even when no Python runtime is installed.
REM Exits 0 silently if no Python is found - hooks must never block the AI tool.

where python >nul 2>nul
if not errorlevel 1 python -c "import sys" >nul 2>nul
if not errorlevel 1 (
  python %*
  exit /b %ERRORLEVEL%
)

where python3 >nul 2>nul
if not errorlevel 1 python3 -c "import sys" >nul 2>nul
if not errorlevel 1 (
  python3 %*
  exit /b %ERRORLEVEL%
)

where py >nul 2>nul
if not errorlevel 1 py -3 -c "import sys" >nul 2>nul
if not errorlevel 1 (
  py -3 %*
  exit /b %ERRORLEVEL%
)

exit /b 0
