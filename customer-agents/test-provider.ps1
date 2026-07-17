$ErrorActionPreference = 'Stop'
$projectDir = Split-Path -Parent $MyInvocation.MyCommand.Path

$npmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $npmCommand) { $npmCommand = Get-Command npm -ErrorAction SilentlyContinue }
if (-not $npmCommand) { throw 'npm was not found. Install Node.js and run npm ci first.' }
$npm = $npmCommand.Source

$env:npm_config_cache = Join-Path $projectDir '.npm-cache'

Push-Location $projectDir
try {
    & $npm run test:provider
    $testExitCode = $LASTEXITCODE
}
finally {
    Pop-Location
}

if ($testExitCode -ne 0) { throw "Provider test failed with exit code $testExitCode" }
