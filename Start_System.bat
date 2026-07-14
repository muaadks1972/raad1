@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title Employee Complaints System

cls
echo ==================================================
echo        Employee Complaints Management System
echo ==================================================
echo.

REM Use only English text to avoid Windows CMD encoding problems.
REM This file prepares the virtual environment, installs requirements,
REM starts the server, and opens the browser automatically.

set "PY_EXE="
set "PY_ARGS="

where py >nul 2>nul
if %errorlevel%==0 (
    set "PY_EXE=py"
    set "PY_ARGS=-3"
) else (
    where python >nul 2>nul
    if %errorlevel%==0 (
        set "PY_EXE=python"
        set "PY_ARGS="
    ) else (
        echo Python was not found.
        echo Please install Python 3.11 or newer, then run this file again.
        echo.
        pause
        exit /b 1
    )
)

echo [1/4] Checking Python...
%PY_EXE% %PY_ARGS% --version
if errorlevel 1 (
    echo Python check failed.
    pause
    exit /b 1
)

echo.
echo [2/4] Preparing virtual environment...
if not exist "venv\Scripts\python.exe" (
    %PY_EXE% %PY_ARGS% -m venv venv
    if errorlevel 1 (
        echo Failed to create virtual environment.
        pause
        exit /b 1
    )
)

echo.
echo [3/4] Installing requirements...
"venv\Scripts\python.exe" -m pip install --upgrade pip
if errorlevel 1 (
    echo Failed to upgrade pip.
    pause
    exit /b 1
)
"venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 (
    echo Failed to install requirements.
    echo Make sure the device is connected to the internet for the first run.
    pause
    exit /b 1
)

echo.
echo [4/4] Starting system...
echo Local URL: http://127.0.0.1:5000
echo Network URL: http://YOUR_DEVICE_IP:5000
echo.
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:5000"
"venv\Scripts\python.exe" run.py

echo.
echo System stopped.
pause
