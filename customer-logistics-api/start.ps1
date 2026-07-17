$ErrorActionPreference = 'Stop'
$projectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$python = if ($env:LOGISTICS_PYTHON) { $env:LOGISTICS_PYTHON } else { 'python' }
$hostAddress = if ($env:LOGISTICS_API_HOST) { $env:LOGISTICS_API_HOST } else { '127.0.0.1' }
$port = if ($env:LOGISTICS_API_PORT) { $env:LOGISTICS_API_PORT } else { '8010' }

if (-not (Get-Command $python -ErrorAction SilentlyContinue)) {
    throw "Python was not found: $python. Install the dependencies from requirements.txt first."
}

Write-Host "Starting customer logistics mock API at http://${hostAddress}:${port}"
Push-Location $projectDir
try {
    & $python -m uvicorn app.main:app --host $hostAddress --port $port
    $serverExitCode = $LASTEXITCODE
}
finally {
    Pop-Location
}

if ($serverExitCode -ne 0) { throw "Mock API exited with code $serverExitCode" }
