$ErrorActionPreference = 'Stop'
$projectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$localAppData = Join-Path $projectDir '.cache\local-app-data'

$npmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $npmCommand) { $npmCommand = Get-Command npm -ErrorAction SilentlyContinue }
if (-not $npmCommand) { throw 'npm was not found. Install Node.js and run npm ci first.' }
$npm = $npmCommand.Source

$env:npm_config_cache = Join-Path $projectDir '.npm-cache'
$env:MASTRA_TELEMETRY_DISABLED = '1'
$env:LOCALAPPDATA = $localAppData
New-Item -ItemType Directory -Force -Path $localAppData | Out-Null

Push-Location $projectDir
try {
    & $npm run typecheck
    if ($LASTEXITCODE -ne 0) { throw "TypeScript check failed with exit code $LASTEXITCODE" }

    & $npm run build
    if ($LASTEXITCODE -ne 0) { throw "Mastra build failed with exit code $LASTEXITCODE" }
}
finally {
    Pop-Location
}
