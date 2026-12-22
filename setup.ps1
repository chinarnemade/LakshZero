$ErrorActionPreference = "Stop"

$Root = $PSScriptRoot
$Backend = Join-Path $Root "bodyzero-app\backend"
$Frontend = Join-Path $Root "bodyzero-app\frontend"
$Model = Join-Path $Root "bodyzero\models\pose_landmarker_full.task"

Write-Host "`n===================================="
Write-Host "       BODYZERO ANALYTICS SETUP"
Write-Host "====================================`n"

# Check prerequisites
if (-not (Get-Command py -ErrorAction SilentlyContinue)) {
    throw "Python launcher not found. Install Python 3.11 first."
}
py -3.11 --version
if ($LASTEXITCODE -ne 0) {
    throw "Python 3.11 is required."
}

if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    throw "Node.js and npm are required. Install the Node.js LTS version."
}

# Backend environment
$VenvPython = Join-Path $Backend ".venv\Scripts\python.exe"

if (-not (Test-Path $VenvPython)) {
    Write-Host "`nCreating Python environment..."
    py -3.11 -m venv (Join-Path $Backend ".venv")
    if ($LASTEXITCODE -ne 0) { throw "Could not create Python environment." }

    & $VenvPython -m pip install --upgrade pip
    if ($LASTEXITCODE -ne 0) { throw "Could not upgrade pip." }

    & $VenvPython -m pip install -r (Join-Path $Backend "requirements.txt")
    if ($LASTEXITCODE -ne 0) { throw "Python dependency installation failed." }
} else {
    Write-Host "Existing backend environment found; leaving it untouched."
}

# Frontend dependencies
if (-not (Test-Path (Join-Path $Frontend "node_modules"))) {
    Write-Host "`nInstalling frontend dependencies..."
    Push-Location $Frontend
    npm ci
    $InstallExitCode = $LASTEXITCODE
    Pop-Location
    if ($InstallExitCode -ne 0) { throw "Frontend dependency installation failed." }
} else {
    Write-Host "Frontend dependencies already exist."
}

# MediaPipe model
if (-not (Test-Path $Model)) {
    Write-Host "`nDownloading MediaPipe pose model..."
    New-Item -ItemType Directory -Force -Path (Split-Path $Model) | Out-Null
    Invoke-WebRequest `
        -Uri "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task" `
        -OutFile $Model
} else {
    Write-Host "MediaPipe pose model already exists."
}

# Local environment file
$EnvFile = Join-Path $Backend ".env"
$EnvExample = Join-Path $Backend ".env.example"

if (-not (Test-Path $EnvFile)) {
    Copy-Item $EnvExample $EnvFile

    $Secret = & $VenvPython -c "import secrets; print(secrets.token_urlsafe(48))"
    $Content = Get-Content $EnvFile -Raw
    $Content = $Content.Replace(
        "REPLACE_WITH_A_RANDOM_SECRET_KEY_AT_LEAST_32_CHARACTERS",
        $Secret.Trim()
    )
    Set-Content -Path $EnvFile -Value $Content -Encoding utf8

    Write-Host "`nCreated backend\.env. Edit DATABASE_URL with your local PostgreSQL credentials."
} else {
    Write-Host "Existing backend\.env found; leaving it untouched."
}

Write-Host "`n===================================="
Write-Host "SETUP FINISHED"
Write-Host "===================================="
Write-Host "Before starting, ensure PostgreSQL is running and the bodyzero database exists."
Write-Host "Check backend\.env DATABASE_URL."
