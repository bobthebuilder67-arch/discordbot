@echo off
title Discord Video Ping Bot
color 0A

echo.
echo  ============================================
echo   Discord Video Ping Bot - Starting Up...
echo  ============================================
echo.

:: Check if Node.js is installed
where node >nul 2>&1
if %errorlevel% neq 0 (
    color 0C
    echo  [ERROR] Node.js is not installed or not in PATH.
    echo.
    echo  Download it from: https://nodejs.org/
    echo  Install the LTS version, then run this file again.
    echo.
    pause
    exit /b 1
)

:: Show Node version
for /f "tokens=*" %%i in ('node -v') do set NODE_VER=%%i
echo  Node.js found: %NODE_VER%

:: Check if node_modules exists, install if not
if not exist "node_modules\" (
    echo.
    echo  [INFO] node_modules not found - installing dependencies...
    echo  This only happens once, please wait...
    echo.
    call npm install
    if %errorlevel% neq 0 (
        color 0C
        echo.
        echo  [ERROR] npm install failed. Check your internet connection.
        echo.
        pause
        exit /b 1
    )
    echo.
    echo  Dependencies installed successfully!
)

:: Check if token has been set in config.json
findstr /C:"YOUR_BOT_TOKEN_HERE" config.json >nul 2>&1
if %errorlevel% equ 0 (
    color 0E
    echo.
    echo  [WARNING] You have not set your bot token yet!
    echo.
    echo  Open config.json and replace YOUR_BOT_TOKEN_HERE
    echo  with your actual Discord bot token.
    echo.
    echo  Get your token at: https://discord.com/developers/applications
    echo.
    pause
    exit /b 1
)

echo  Config OK - launching bot...
echo.
echo  ============================================
echo   Bot is running! Press Ctrl+C to stop.
echo  ============================================
echo.

:: Start the bot - will auto-restart if it crashes
:restart
node bot.js
if %errorlevel% neq 0 (
    echo.
    echo  [WARN] Bot crashed or stopped (exit code %errorlevel%)
    echo  Restarting in 5 seconds... Press Ctrl+C to stop.
    timeout /t 5 /nobreak >nul
    goto restart
)

echo.
echo  Bot stopped.
pause
