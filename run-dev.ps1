# Starts the DB Studio backend (Spring Boot) and frontend (Vite) together.
# Usage: right-click > Run with PowerShell, or from a terminal: .\run-dev.ps1

# Process-scope only (doesn't touch your permanent CurrentUser/LocalMachine policy, doesn't need admin,
# and reverts the moment this window closes) - just in case this window's own effective policy is
# Restricted and would otherwise block everything below with no visible error.
try { Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force } catch {}

# $PSScriptRoot is sometimes blank depending on how a .ps1 gets launched (e.g. certain "Run with
# PowerShell" registrations) - MyInvocation.MyCommand.Path is the more reliable fallback.
$root = $PSScriptRoot
if ([string]::IsNullOrWhiteSpace($root)) {
    $root = Split-Path -Parent $MyInvocation.MyCommand.Path
}

function Fail($message) {
    Write-Host ""
    Write-Host "ERROR: $message" -ForegroundColor Red
    Write-Host ""
    Read-Host "Press Enter to close"
    exit 1
}

if ([string]::IsNullOrWhiteSpace($root)) {
    Fail "Could not determine this script's own folder. Try running it from a terminal instead: cd to the project folder, then .\run-dev.ps1"
}

$backendPath = Join-Path $root "backend"
$frontendPath = Join-Path $root "frontend"
$mvnw = Join-Path $backendPath "mvnw.cmd"

if (-not (Test-Path $backendPath)) { Fail "Backend folder not found: $backendPath" }
if (-not (Test-Path $frontendPath)) { Fail "Frontend folder not found: $frontendPath" }
if (-not (Test-Path $mvnw)) { Fail "mvnw.cmd not found: $mvnw" }

try {
    Write-Host "Starting backend (Spring Boot, port 8097)..." -ForegroundColor Cyan
    Start-Process powershell -ArgumentList @(
        '-NoExit', '-Command',
        "Set-Location -LiteralPath '$backendPath'; .\mvnw.cmd spring-boot:run"
    ) -ErrorAction Stop

    Write-Host "Starting frontend (Vite dev server)..." -ForegroundColor Cyan
    Start-Process powershell -ArgumentList @(
        '-NoExit', '-Command',
        "Set-Location -LiteralPath '$frontendPath'; npm run dev"
    ) -ErrorAction Stop
} catch {
    Fail "Failed to launch a process: $($_.Exception.Message)"
}

Write-Host ""
Write-Host "Both processes launched in separate windows. Close those windows to stop them." -ForegroundColor Green
Write-Host "(Backend takes ~15-20s to fully start; frontend is near-instant.)" -ForegroundColor DarkGray
Write-Host ""
Read-Host "Press Enter to close this window"
