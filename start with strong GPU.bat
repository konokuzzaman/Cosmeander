@echo off
rem Opens Cosmeander in a separate browser window that asks Windows for the strong graphics card.
rem It uses its own small browser profile, so your normal browser and its settings stay as they are.
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Get it from https://nodejs.org and run this again. & pause & exit /b 1)
if not exist node_modules call npm install || (pause & exit /b 1)
set "B="
for %%P in (
  "%ProgramFiles%\Google\Chrome\Application\chrome.exe"
  "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
  "%LocalAppData%\Google\Chrome\Application\chrome.exe"
  "%ProgramFiles%\BraveSoftware\Brave-Browser\Application\brave.exe"
  "%LocalAppData%\BraveSoftware\Brave-Browser\Application\brave.exe"
  "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
  "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
) do if not defined B if exist "%%~P" set "B=%%~P"
if not defined B (echo Chrome, Brave or Edge was not found. Starting the normal way. & call npm run dev & pause & exit /b 0)
start "Cosmeander server" /min cmd /c "node_modules\.bin\vite.cmd --port 5173 --strictPort"
echo Starting. The window opens in a few seconds.
timeout /t 5 /nobreak >nul
start "" "%B%" --user-data-dir="%LocalAppData%\Footfall\browser" --no-first-run --no-default-browser-check --force_high_performance_gpu --ignore-gpu-blocklist --enable-gpu-rasterization --app="http://localhost:5173/?gpu"
