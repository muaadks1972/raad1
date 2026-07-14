@echo off
title Stop Employee Complaints System
echo Stopping system on port 5000...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr :5000') do taskkill /F /PID %%a >nul 2>nul
echo Done.
pause
