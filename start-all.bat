@echo off
REM EBBApp Unified Startup Script for Windows
REM Starts all three services: Frontend, Backend API, and Satellite System

echo.
echo ========================================
echo    EBBApp Unified Startup System
echo ========================================
echo.

REM Check if we're in the right directory
if not exist "package.json" (
    echo ERROR: package.json not found. Please run this script from the project root directory.
    pause
    exit /b 1
)

REM Check if Python is available
python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python is not installed or not in PATH.
    echo Please install Python 3.7+ and add it to your PATH.
    pause
    exit /b 1
)

REM Check if Node.js/npm is available
npm --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js/npm is not installed or not in PATH.
    echo Please install Node.js and npm.
    pause
    exit /b 1
)

echo Dependencies check passed!
echo.

REM Start the unified startup script
echo Starting all services...
echo.
echo Press Ctrl+C to stop all services
echo.

node start-all.js

REM If the script exits, pause to show any error messages
if errorlevel 1 (
    echo.
    echo An error occurred. Check the output above for details.
    pause
)
