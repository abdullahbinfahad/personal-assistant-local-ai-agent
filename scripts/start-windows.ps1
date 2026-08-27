param()

$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent (Split-Path -Parent $PSCommandPath)
$Bridge = Join-Path $ProjectRoot 'app\bridge.py'
$Python = Join-Path $ProjectRoot '.venv\Scripts\python.exe'
$Ollama = Join-Path $env:LOCALAPPDATA 'Programs\Ollama\ollama.exe'
$DefaultOpenManusRoot = Join-Path (Split-Path -Parent $ProjectRoot) 'OpenManus-Hybrid-Ready'

if (-not (Test-Path $Bridge)) {
    throw "Personal Assistant bridge was not found at $Bridge. Run this script from an intact project folder."
}
if (-not (Test-Path $Ollama)) {
    throw "Ollama was not found at $Ollama. Install Ollama from https://ollama.com/download, then run this launcher again."
}

if (-not (Test-Path $Python)) {
    $PyLauncher = Get-Command py -ErrorAction SilentlyContinue
    $SystemPython = Get-Command python -ErrorAction SilentlyContinue
    if ($PyLauncher) {
        & $PyLauncher.Source -3 -m venv (Join-Path $ProjectRoot '.venv')
    } elseif ($SystemPython) {
        & $SystemPython.Source -m venv (Join-Path $ProjectRoot '.venv')
    } else {
        throw 'Python 3.11+ was not found. Install Python, then run this launcher again.'
    }
    & $Python -m pip install -r (Join-Path $ProjectRoot 'requirements.txt')
}

if (-not (Test-Path (Join-Path $ProjectRoot 'app\web\index.html'))) {
    if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
        throw 'pnpm was not found. Install Node.js 20+ and pnpm, then run this launcher again.'
    }
    Push-Location $ProjectRoot
    try {
        pnpm install --frozen-lockfile
        pnpm build
        New-Item -ItemType Directory -Force -Path (Join-Path $ProjectRoot 'app\web') | Out-Null
        Remove-Item -Recurse -Force -ErrorAction SilentlyContinue (Join-Path $ProjectRoot 'app\web\assets')
        Copy-Item -Recurse (Join-Path $ProjectRoot 'dist\public\assets') (Join-Path $ProjectRoot 'app\web\assets')
        Copy-Item (Join-Path $ProjectRoot 'dist\public\index.html') (Join-Path $ProjectRoot 'app\web\index.html')
    } finally {
        Pop-Location
    }
}

if (-not $env:PERSONAL_ASSISTANT_OPENMANUS_ROOT -and (Test-Path $DefaultOpenManusRoot)) {
    $env:PERSONAL_ASSISTANT_OPENMANUS_ROOT = $DefaultOpenManusRoot
}

$OllamaListener = Get-NetTCPConnection -LocalPort 11434 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $OllamaListener) {
    Write-Host 'Starting local Ollama service...' -ForegroundColor DarkGray
    Start-Process -FilePath $Ollama -ArgumentList 'serve' -WindowStyle Hidden
    for ($i = 0; $i -lt 15; $i++) {
        Start-Sleep -Seconds 1
        if (Get-NetTCPConnection -LocalPort 11434 -State Listen -ErrorAction SilentlyContinue) { break }
    }
}

$ExistingListener = Get-NetTCPConnection -LocalPort 8765 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($ExistingListener) {
    $ExistingProcess = Get-CimInstance Win32_Process -Filter "ProcessId = $($ExistingListener.OwningProcess)" -ErrorAction SilentlyContinue
    if ($ExistingProcess -and $ExistingProcess.CommandLine -like '*bridge.py*') {
        Write-Host 'Personal Assistant is already running at http://127.0.0.1:8765' -ForegroundColor Green
        Start-Process 'http://127.0.0.1:8765'
        exit 0
    }
    throw 'Port 8765 is used by an unrelated process. This script will not stop it automatically.'
}

Write-Host 'Starting Personal Assistant at http://127.0.0.1:8765' -ForegroundColor Green
Write-Host 'Chat uses your local Ollama model. Keep this window open while using the assistant.' -ForegroundColor DarkGray
& $Python $Bridge
