@echo off
setlocal
cd /d "%~dp0"

echo ========================================================
echo   UdyamSaathi AI - One-Click Local Launcher
echo ========================================================
echo.

REM Detect Python executable (prefer project virtual environment)
if exist "%~dp0backend\.venv\Scripts\python.exe" (
    set "PYTHON_EXE=%~dp0backend\.venv\Scripts\python.exe"
) else if exist "%~dp0backend\venv\Scripts\python.exe" (
    set "PYTHON_EXE=%~dp0backend\venv\Scripts\python.exe"
) else (
    set "PYTHON_EXE=python"
)

echo Using Python: %PYTHON_EXE%
echo Starting Flask backend on http://127.0.0.1:5000 ...
start "UdyamSaathi Backend (Port 5000)" cmd /k "cd /d ""%~dp0"" && ""%PYTHON_EXE%"" backend\run.py"

echo Waiting 3 seconds for backend startup...
timeout /t 3 /nobreak >nul

echo Starting Vite frontend on http://localhost:5173 ...
start "UdyamSaathi Frontend (Port 5173)" cmd /k "cd /d ""%~dp0frontend"" && npm run dev"

echo Waiting 3 seconds for frontend startup...
timeout /t 3 /nobreak >nul

echo Opening http://localhost:5173 in your browser...
start "" "http://localhost:5173"

echo.
echo Both servers launched in their own windows.
echo Close those two terminal windows when you are done.
endlocal
