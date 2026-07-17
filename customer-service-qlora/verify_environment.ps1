$ErrorActionPreference = 'Stop'
$projectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$workspaceDir = Split-Path -Parent $projectDir

$pythonCommand = Get-Command python -ErrorAction SilentlyContinue
if (-not $pythonCommand) { throw 'Python was not found. Install Python 3.11 and requirements.txt first.' }
$python = $pythonCommand.Source

$cliCommand = Get-Command llamafactory-cli -ErrorAction SilentlyContinue
if (-not $cliCommand) { throw 'llamafactory-cli was not found. Install requirements.txt first.' }
$cli = $cliCommand.Source

Push-Location $workspaceDir
try {
    & $python -c "import torch, bitsandbytes, transformers, llamafactory; print('torch=' + torch.__version__); print('cuda_runtime=' + str(torch.version.cuda)); print('cuda_available=' + str(torch.cuda.is_available())); print('gpu=' + (torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'none')); print('compute_capability=' + ('.'.join(map(str, torch.cuda.get_device_capability(0))) if torch.cuda.is_available() else 'none')); print('bf16=' + str(torch.cuda.is_bf16_supported() if torch.cuda.is_available() else False)); print('bitsandbytes=' + bitsandbytes.__version__); print('transformers=' + transformers.__version__); print('llamafactory=' + llamafactory.__version__)"
    if ($LASTEXITCODE -ne 0) { throw 'Python environment verification failed.' }

    & $cli version
    if ($LASTEXITCODE -ne 0) { throw 'llamafactory-cli verification failed.' }
}
finally {
    Pop-Location
}
