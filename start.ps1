
$ErrorActionPreference = "Stop"

$Root = $PSScriptRoot
$Backend = Join-Path $Root "bodyzero-app\backend"
$Frontend = Join-Path $Root "bodyzero-app\frontend"
$Python = Join-Path $Backend ".venv\Scripts\python.exe"

if (-not (Test-Path $Python)) {
    throw "Backend environment missing. Run setup.ps1 first."
}

Write-Host "`nChecking database migrations..."
Push-Location $Backend
try {
    & $Python -m alembic upgrade head
    if ($LASTEXITCODE -ne 0) {
        throw "Database migration failed. Check PostgreSQL and backend\.env."
    }
}
finally {
    Pop-Location
}

Write-Host "`nStarting BodyZero backend..."
Start-Process -FilePath $Python `
    -ArgumentList @("-m", "uvicorn", "main:app", "--reload", "--host", "127.0.0.1", "--port", "8000") `
    -WorkingDirectory $Backend

Write-Host "Starting BodyZero frontend..."
Start-Process -FilePath "npm.cmd" `
    -ArgumentList @("run", "dev", "--", "--host", "localhost") `
    -WorkingDirectory $Frontend

Start-Sleep -Seconds 3

Write-Host "`n===================================="
Write-Host "BODYZERO IS STARTING"
Write-Host "===================================="
Write-Host "Frontend: http://localhost:5173"
Write-Host "Backend:  http://localhost:8000"
Write-Host "API docs: http://localhost:8000/docs"
