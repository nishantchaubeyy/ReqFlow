@echo off
rem Double-click this file. It runs site-tunnel.ps1, which builds the site,
rem starts it in production mode and prints the Cloudflare (trycloudflare.com) link.
rem Extra options are passed through, e.g.  site-tunnel.bat -Protocol http2
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0site-tunnel.ps1" %*
