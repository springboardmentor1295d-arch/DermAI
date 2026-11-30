@echo off
echo ========================================================
echo   Starting DermAI FastAPI Clinical Backend Server
echo ========================================================
cd /d %~dp0backend
if exist "D:\infosys1\venv\Scripts\python.exe" (
    set "PY_EXE=D:\infosys1\venv\Scripts\python.exe"
) else if exist "%~dp0.venv\Scripts\python.exe" (
    set "PY_EXE=%~dp0.venv\Scripts\python.exe"
) else (
    set "PY_EXE=python"
)

echo Using Python: %PY_EXE%
"%PY_EXE%" -m uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload
