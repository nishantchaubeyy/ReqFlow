@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title ReqFlow Cloudflare Tunnel

echo ============================================
echo  ReqFlow - Cloudflare quick tunnel (free)
echo ============================================
echo.

rem ---------- 1. Start the API server if port 5000 is free ----------
netstat -ano | findstr /C:":5000" | findstr /C:"LISTENING" >nul 2>nul
if errorlevel 1 (
    echo [1/3] Starting ReqFlow server on port 5000...
    start "ReqFlow Server" cmd /k "cd /d "%~dp0server" && npm run start"
    echo       Waiting 6 seconds for the server to come up...
    timeout /t 6 /nobreak >nul
) else (
    echo [1/3] Server already running on port 5000.
)

rem ---------- 2. Pick cloudflared: PATH first, otherwise npx ----------
set "CF=cloudflared"
where cloudflared >nul 2>nul
if errorlevel 1 (
    set "CF=npx --yes cloudflared"
    echo [2/3] cloudflared not on PATH - using npx ^(first run downloads it once^).
) else (
    echo [2/3] Found cloudflared on PATH.
)

rem ---------- 3. Start the quick tunnel, log to file so we can read the URL ----------
del /q "%~dp0cloudflared.log" 2>nul
start "Cloudflare Tunnel" %CF% tunnel --url http://localhost:5000 --logfile "%~dp0cloudflared.log" --loglevel info

echo [3/3] Waiting for the tunnel URL...
set "URL="

:waitloop
timeout /t 3 /nobreak >nul
for /f "usebackq delims=" %%u in (`powershell -NoProfile -Command "(Select-String -Path '%~dp0cloudflared.log' -Pattern 'https://[a-z0-9\-]+\.trycloudflare\.com' | Select-Object -First 1 -ExpandProperty Matches | Select-Object -First 1 -ExpandProperty Value)" 2^>nul`) do set "URL=%%u"
if not defined URL goto waitloop

echo.
echo ============================================
echo  YOUR PUBLIC URL:
echo    %URL%
echo ============================================
echo  API health:  %URL%/api/health
echo.
echo  Keep both windows open. Closing the tunnel
echo  window ends the URL.
echo.
echo|set /p="%URL%"|clip
echo  URL copied to clipboard. Press any key to
echo  close this window (the tunnel keeps running).
pause >nul
endlocal
