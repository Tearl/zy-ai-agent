$ErrorActionPreference = 'Stop'
$projectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$workspaceDir = Split-Path -Parent $projectDir
$config = Join-Path $projectDir 'inference.yaml'
$cacheDir = Join-Path $projectDir 'cache'
$logDir = Join-Path $projectDir 'logs'

$cliCommand = Get-Command llamafactory-cli -ErrorAction SilentlyContinue
if (-not $cliCommand) { throw 'llamafactory-cli was not found. Install customer-service-qlora/requirements.txt first.' }
$cli = $cliCommand.Source

New-Item -ItemType Directory -Force -Path $cacheDir,$logDir,(Join-Path $cacheDir 'huggingface'),(Join-Path $cacheDir 'torch') | Out-Null

$env:API_HOST = if ($env:API_HOST) { $env:API_HOST } else { '127.0.0.1' }
$env:API_PORT = if ($env:API_PORT) { $env:API_PORT } else { '8000' }
$env:API_MODEL_NAME = if ($env:API_MODEL_NAME) { $env:API_MODEL_NAME } else { 'customer-service-qwen3-32b-qlora' }
$env:API_KEY = if ($env:API_KEY) { $env:API_KEY } else { 'local' }
$env:PYTHONUTF8 = '1'
$env:HF_HUB_OFFLINE = '1'
$env:TRANSFORMERS_OFFLINE = '1'
$env:DISABLE_VERSION_CHECK = '1'
$env:HF_HOME = Join-Path $cacheDir 'huggingface'
$env:TORCH_HOME = Join-Path $cacheDir 'torch'
$env:XDG_CACHE_HOME = $cacheDir

Push-Location $workspaceDir
try {
    Start-Transcript -Path (Join-Path $logDir 'server.log') -Force | Out-Null
    Write-Host "Starting QLoRA API at http://$($env:API_HOST):$($env:API_PORT)/v1"
    & $cli api $config
    $serverExitCode = $LASTEXITCODE
}
finally {
    Stop-Transcript -ErrorAction SilentlyContinue | Out-Null
    Pop-Location
}

if ($serverExitCode -ne 0) { throw "QLoRA API exited with code $serverExitCode" }
