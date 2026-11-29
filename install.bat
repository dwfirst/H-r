@echo off
setlocal
cd /d "%~dp0"
echo [Hor] Checking Python...
where python >nul 2>nul || (echo Python 3.11+ not found in PATH. Install it from python.org & pause & exit /b 1)
python -c "import sys; sys.exit(0 if sys.version_info>=(3,11) else 1)" || (echo Python 3.11+ required. & pause & exit /b 1)
if not exist .venv (
    echo [Hor] Creating venv...
    python -m venv .venv || (echo venv creation failed. & pause & exit /b 1)
)
echo [Hor] Installing dependencies...
.venv\Scripts\python.exe -m pip install --upgrade pip >nul
.venv\Scripts\python.exe -m pip install -r requirements.txt || (echo pip install failed. & pause & exit /b 1)
echo.
echo [Hor] Done. Now run run.bat to start the HUD.
echo [Hor] Then load the extension folder in chrome://extensions (Developer mode - Load unpacked).
pause
