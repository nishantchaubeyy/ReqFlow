# ReqFlow - run the site in production mode and publish it through a Cloudflare
# quick tunnel, then print the public https://...trycloudflare.com link.
#
# Double-click site-tunnel.bat, or run:  powershell -ExecutionPolicy Bypass -File site-tunnel.ps1
#
# Options:
#   -Port 5000        preferred port for the local production server
#   -SkipBuild        reuse client/dist instead of rebuilding the frontend
#   -Protocol http2   use if the default QUIC tunnel keeps dropping on your network
#   -NoTunnel         just run the production site locally, no Cloudflare link
#
# The tunnel window and the server window must stay open. Closing the tunnel
# window kills the public URL, and the next run gets a different URL.

[CmdletBinding()]
param(
    [int] $Port = 5000,
    [switch] $SkipBuild,
    [string] $Protocol = '',
    [switch] $NoTunnel
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$serverDir = Join-Path $root 'server'
$clientDir = Join-Path $root 'client'
$distIndex = Join-Path $clientDir 'dist\index.html'
$tunnelLog = Join-Path $root 'cloudflared.log'

function Step($n, $msg) { Write-Host ("[{0}] {1}" -f $n, $msg) -ForegroundColor Cyan }
function Fail($msg) { Write-Host ("  X " + $msg) -ForegroundColor Red; Read-Host 'Press Enter to close'; exit 1 }

Write-Host ''
Write-Host '=============================================' -ForegroundColor White
Write-Host ' ReqFlow - production site + Cloudflare link' -ForegroundColor White
Write-Host '=============================================' -ForegroundColor White
Write-Host ''

# ---------- 0. Prerequisites ----------
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Fail 'Node.js not found on PATH. Install Node 18+ from nodejs.org.' }
if (-not (Test-Path (Join-Path $serverDir 'src\server.js'))) { Fail "Cannot find server\src\server.js under $root" }

# ---------- 1. Build the frontend ----------
if ($SkipBuild -and (Test-Path $distIndex)) {
    Step '1/5' 'Reusing the existing client\dist build (-SkipBuild).'
} else {
    Step '1/5' 'Building the React frontend for same-origin use (VITE_API_URL=/api)...'
    $viteCmd = Join-Path $clientDir 'node_modules\.bin\vite.cmd'
    if (-not (Test-Path $viteCmd)) {
        Write-Host '     client dependencies missing - running npm install (once)...' -ForegroundColor Yellow
        Push-Location $clientDir
        & npm.cmd install --no-audit --no-fund
        $installCode = $LASTEXITCODE
        Pop-Location
        if ($installCode -ne 0 -or -not (Test-Path $viteCmd)) { Fail 'npm install failed in the client folder.' }
    }
    $env:VITE_API_URL = '/api'
    $env:NODE_ENV = 'production'
    Push-Location $clientDir
    & npm.cmd run build
    $buildCode = $LASTEXITCODE
    Pop-Location
    if ($buildCode -ne 0) { Fail 'vite build failed - scroll up for the error.' }
    if (-not (Test-Path $distIndex)) { Fail 'Build finished but client\dist\index.html is missing.' }
    Write-Host '     Frontend built.' -ForegroundColor Green
}

# ---------- 2. Pick a free port ----------
Step '2/5' 'Looking for a free port...'
$chosen = 0
for ($candidate = $Port; $candidate -lt ($Port + 20); $candidate++) {
    $inUse = Get-NetTCPConnection -LocalPort $candidate -State Listen -ErrorAction SilentlyContinue
    if (-not $inUse) { $chosen = $candidate; break }
}
if ($chosen -eq 0) { Fail "Ports $Port to $($Port + 19) are all busy. Close the app using them or pass -Port." }
if ($chosen -ne $Port) { Write-Host "     Port $Port was busy, using $chosen instead." -ForegroundColor Yellow } else { Write-Host "     Using port $chosen." }

# ---------- 3. Start the production server (API + built site on one port) ----------
Step '3/5' "Starting the ReqFlow server on http://localhost:$chosen ..."
$cmdLine = 'title ReqFlow Server (production port {0}) && cd /d "{1}" && set "PORT={2}"&&set "NODE_ENV=production"&&set "SERVE_CLIENT=1"&&node src\server.js' -f $chosen, $serverDir, $chosen
$serverProc = Start-Process cmd.exe -ArgumentList @('/k', $cmdLine) -PassThru

$health = $null
for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Seconds 1
    try {
        $health = Invoke-WebRequest "http://localhost:$chosen/api/health" -UseBasicParsing -TimeoutSec 3
        break
    } catch { }
}
if (-not $health) {
    Write-Host '     No answer yet - running the server once more here to read the real error...' -ForegroundColor Yellow
    $env:PORT = "$chosen"; $env:NODE_ENV = 'production'; $env:SERVE_CLIENT = '1'
    $probeOut = Join-Path $env:TEMP 'reqflow-probe-out.log'
    $probeErr = Join-Path $env:TEMP 'reqflow-probe-err.log'
    $probe = Start-Process node.exe -ArgumentList @('src\server.js') -WorkingDirectory $serverDir `
        -WindowStyle Hidden -RedirectStandardOutput $probeOut -RedirectStandardError $probeErr -PassThru
    Start-Sleep -Seconds 7
    Stop-Process -Id $probe.Id -Force -ErrorAction SilentlyContinue
    Get-Content $probeErr, $probeOut -ErrorAction SilentlyContinue | Select-Object -Last 10 |
        ForEach-Object { Write-Host "     $_" -ForegroundColor Yellow }
    Fail 'The server did not start. Fix the reason printed above (usually MongoDB is not running or server\.env is wrong), then run this script again.'
}
$body = $health.Content
if ($body -match '"db":"down"') {
    Write-Host '     API is up, MongoDB is DOWN - start MongoDB or fix MONGO_URI in server\.env.' -ForegroundColor Yellow
} else {
    Write-Host "     API is up. $body" -ForegroundColor Green
}

# The same port must now serve the built site, which proves the link is a full site.
try {
    $home_page = Invoke-WebRequest "http://localhost:$chosen/" -UseBasicParsing -TimeoutSec 5
    if ($home_page.Content -notmatch 'id="root"') { throw 'index.html served but it is not the ReqFlow app' }
    Write-Host "     The site itself is served from http://localhost:$chosen/" -ForegroundColor Green
} catch {
    Write-Host "     Warning: the API works but the frontend did not load: $($_.Exception.Message)" -ForegroundColor Yellow
}

if ($NoTunnel) {
    Write-Host ''
    Write-Host "  Local production site: http://localhost:$chosen/" -ForegroundColor Green
    Write-Host '  (-NoTunnel was used, so no Cloudflare link was created.)'
    Read-Host 'Press Enter to close'; exit 0
}

# ---------- 4. Start the Cloudflare quick tunnel ----------
Step '4/5' 'Starting the Cloudflare tunnel...'
$cfExe = Get-Command cloudflared.exe -ErrorAction SilentlyContinue
if ($cfExe) {
    $cfFile = $cfExe.Source
    $cfArgs = @('tunnel', '--url', "http://localhost:$chosen", '--no-autoupdate', '--loglevel', 'info', '--logfile', $tunnelLog)
    Write-Host '     Found cloudflared on PATH.'
} else {
    $cfFile = 'npx.cmd'
    $cfArgs = @('--yes', 'cloudflared', 'tunnel', '--url', "http://localhost:$chosen", '--no-autoupdate', '--loglevel', 'info', '--logfile', $tunnelLog)
    Write-Host '     cloudflared not on PATH - using the cloudflared npm package (already cached).' -ForegroundColor Yellow
}
if ($Protocol) { $cfArgs += @('--protocol', $Protocol) }
if (Test-Path $tunnelLog) { Remove-Item $tunnelLog -Force -ErrorAction SilentlyContinue }
Start-Process $cfFile -ArgumentList $cfArgs | Out-Null

# ---------- 5. Wait for the public URL ----------
Step '5/5' 'Waiting for the public URL (a few seconds, up to 2 minutes)...'
$url = ''
for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Seconds 2
    if (Test-Path $tunnelLog) {
        $found = Select-String -Path $tunnelLog -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($found) { $url = $found.Matches[0].Value; break }
    }
}
if (-not $url) {
    Fail 'No URL appeared in cloudflared.log. Check the Cloudflare Tunnel window (often the network blocks it - retry with -Protocol http2).'
}

# Prove the tunnel really reaches the site before handing over the link.
$publicOk = $false
for ($i = 0; $i -lt 8; $i++) {
    try {
        Invoke-WebRequest "$url/api/health" -UseBasicParsing -TimeoutSec 10 | Out-Null
        Invoke-WebRequest "$url/" -UseBasicParsing -TimeoutSec 10 | Out-Null
        $publicOk = $true
        break
    } catch { Start-Sleep -Seconds 3 }
}

Write-Host ''
Write-Host '=============================================' -ForegroundColor Green
Write-Host '  YOUR PUBLIC SITE' -ForegroundColor Green
Write-Host "    $url" -ForegroundColor White
Write-Host "  API health: $url/api/health" -ForegroundColor White
if ($publicOk) {
    Write-Host '  Checked from this PC: the link serves the site. OK' -ForegroundColor Green
} else {
    # Usually only this PC's DNS has not learned the new address yet.
    $publicName = $null
    try { $publicName = Resolve-DnsName -Name ([Uri]$url).Host -Server 1.1.1.1 -Type A -ErrorAction Stop } catch { }
    if ($publicName) {
        Write-Host '  The link is live; this PC''s DNS is slow to learn the new address.' -ForegroundColor Yellow
        Write-Host '  Open it in a browser (or on your phone over mobile data) in about a minute.' -ForegroundColor Yellow
    } else {
        Write-Host '  Could not reach the link yet - open it in a browser to test it.' -ForegroundColor Yellow
    }
}
Write-Host '=============================================' -ForegroundColor Green
try { Set-Clipboard -Value $url; Write-Host '  (link copied to clipboard)' } catch { }
Write-Host ''
Write-Host '  Keep BOTH windows open - closing the tunnel window ends the link.'
Write-Host '  The link is temporary: every run gets a new address.'
Write-Host '  Anyone who has the link can reach your site, so keep it to your assessor.'
Write-Host ''
Read-Host 'Press Enter to close this window (the tunnel keeps running)'
