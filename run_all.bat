@echo off
echo ========================================================
echo   Launching Complete DermAI Clinical System
echo ========================================================
cd /d "%~dp0"
echo Starting FastAPI Backend on http://localhost:8001 ...
start "DermAI Backend" cmd /k ""%~dp0run_backend.bat""

echo Starting Vite Frontend on http://localhost:5173 ...
start "DermAI Frontend" cmd /k ""%~dp0run_frontend.bat""

echo Opening browser at http://localhost:5173 ...
timeout /t 3 /nobreak >nul
start http://localhost:5173

echo.
echo ========================================================
echo  System is running!
echo  Frontend UI:  http://localhost:5173
echo  Backend Docs: http://localhost:8001/docs
echo ========================================================
