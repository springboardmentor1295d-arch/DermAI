# DermAI 1-Click Launch Script for PowerShell
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "   Launching Complete DermAI Clinical System" -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan

$baseDir = "D:\infosys"
$pyExe = "D:\infosys1\venv\Scripts\python.exe"

# 1. Start Backend in separate window
Write-Host "1. Starting FastAPI Backend on http://127.0.0.1:8001 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Write-Host '--- DermAI Backend Server (Port 8001) ---' -ForegroundColor Cyan; cd '$baseDir\backend'; & '$pyExe' -m uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload"

# 2. Start Frontend in separate window
Write-Host "2. Starting Vite Frontend on http://localhost:5173 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Write-Host '--- DermAI Frontend Server (Port 5173) ---' -ForegroundColor Cyan; cd '$baseDir\frontend'; npm run dev -- --host 127.0.0.1 --port 5173"

# 3. Wait 3 seconds and automatically open browser
Write-Host "3. Opening DermAI Portal in your browser..." -ForegroundColor Yellow
Start-Sleep -Seconds 3
Start-Process "http://localhost:5173"

Write-Host ""
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host " System is running!" -ForegroundColor Cyan
Write-Host " Frontend: http://localhost:5173" -ForegroundColor Green
Write-Host " Backend:  http://127.0.0.1:8001" -ForegroundColor Green
Write-Host " API Docs: http://127.0.0.1:8001/docs" -ForegroundColor Green
Write-Host "========================================================" -ForegroundColor Cyan
