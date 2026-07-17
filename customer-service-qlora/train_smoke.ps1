$ErrorActionPreference = 'Stop'
$projectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$workspaceDir = Split-Path -Parent $projectDir
$config = Join-Path $projectDir 'configs\qwen3_8b_customer_service_smoke.yaml'
$logDir = Join-Path $projectDir 'logs'
$cacheDir = Join-Path $projectDir 'cache'

$cliCommand = Get-Command llamafactory-cli -ErrorAction SilentlyContinue
if (-not $cliCommand) { throw 'llamafactory-cli was not found. Install requirements.txt first.' }
$cli = $cliCommand.Source

New-Item -ItemType Directory -Force -Path $logDir,$cacheDir,(Join-Path $cacheDir 'huggingface\datasets'),(Join-Path $cacheDir 'matplotlib'),(Join-Path $cacheDir 'torch') | Out-Null
$env:PYTHONUTF8 = '1'
$env:TOKENIZERS_PARALLELISM = 'false'
$env:PYTORCH_CUDA_ALLOC_CONF = 'expandable_segments:True'
$env:HF_HUB_OFFLINE = '1'
$env:TRANSFORMERS_OFFLINE = '1'
$env:DISABLE_VERSION_CHECK = '1'
$env:HF_HOME = Join-Path $cacheDir 'huggingface'
$env:HF_DATASETS_CACHE = Join-Path $cacheDir 'huggingface\datasets'
$env:MPLCONFIGDIR = Join-Path $cacheDir 'matplotlib'
$env:TORCH_HOME = Join-Path $cacheDir 'torch'
$env:XDG_CACHE_HOME = $cacheDir

Push-Location $workspaceDir
try {
    Start-Transcript -Path (Join-Path $logDir 'smoke.log') -Force | Out-Null
    & $cli train $config
    $trainingExitCode = $LASTEXITCODE
}
finally {
    Stop-Transcript -ErrorAction SilentlyContinue | Out-Null
    Pop-Location
}

if ($trainingExitCode -ne 0) { throw "Smoke training failed with exit code $trainingExitCode" }
