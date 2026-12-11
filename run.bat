@echo off
title AgroMate Launcher
echo ============================================
echo   Starting AgroMate (Database, Backend, Frontend)
echo ============================================

cd /d "%~dp0"

echo [1/3] Running database migrations...
cd backend
call npm run migrate
if errorlevel 1 (
    echo Database migration failed! Check PostgreSQL service and backend\.env
    pause
    exit /b 1
)

echo [2/3] Starting Backend Server (http://localhost:3000)...
start "AgroMate Backend" /D "%~dp0backend" cmd /k "npm run dev"

echo [3/3] Starting Frontend Server (http://localhost:5173)...
start "AgroMate Frontend" /D "%~dp0frontend" cmd /k "npm run dev"

timeout /t 3 /nobreak >nul
start http://localhost:5173

echo.
echo AgroMate is running!
echo   Frontend: http://localhost:5173
echo   Backend:  http://localhost:3000/api/health
echo.
pause
