@echo off
rem Builds the website version of Cosmeander and opens it in your normal browser.
rem It measures your computer and opens in the graphics that fit it.
rem Works in Chrome, Edge, Firefox, Brave, Opera and others, also without a strong graphics card.
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Get it from https://nodejs.org and run this again. & pause & exit /b 1)
if not exist node_modules call npm install || (pause & exit /b 1)
echo Preparing the website. This takes a few seconds.
call npx vite build --logLevel warn || (echo The website could not be built. & pause & exit /b 1)
start "Cosmeander website" /min cmd /c "node_modules\.bin\vite.cmd preview --port 4173 --strictPort"
timeout /t 3 /nobreak >nul
start "" "http://localhost:4173/?web"
echo.
echo Cosmeander is open in your browser at http://localhost:4173/?web
echo To stop it, close the small window called "Cosmeander website".
echo To put it on the internet, upload everything inside the "dist" folder to any web host.
timeout /t 12 >nul
