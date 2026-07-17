param(
    [string]$Destination = (Join-Path $PSScriptRoot "..\models\Qwen3-8B")
)

$ErrorActionPreference = "Stop"
$repoId = "Qwen/Qwen3-8B"
$revision = "master"
$apiUrl = "https://modelscope.cn/api/v1/models/$repoId/repo/files?Revision=$revision&Root="
$resolvedDestination = [System.IO.Path]::GetFullPath($Destination)

New-Item -ItemType Directory -Path $resolvedDestination -Force | Out-Null

$curl = Get-Command curl.exe -ErrorAction SilentlyContinue
if (-not $curl) {
    throw "curl.exe is required but was not found."
}

Write-Host "Fetching official ModelScope repository manifest for $repoId ..."
$manifestPath = Join-Path $resolvedDestination ".download-manifest.json"
& $curl.Source `
    --fail `
    --location `
    --silent `
    --show-error `
    --connect-timeout 30 `
    --max-time 120 `
    --output $manifestPath `
    $apiUrl
if ($LASTEXITCODE -ne 0) {
    throw "Failed to retrieve the official repository manifest (curl exit code $LASTEXITCODE)."
}

$manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
$files = @($manifest.Data.Files | Where-Object {
    $_.Type -eq "blob" -and -not $_.Path.StartsWith(".")
})

if (-not $files -or -not ($files.Path -contains "model.safetensors.index.json")) {
    throw "The official repository manifest is incomplete or unexpected."
}

foreach ($file in $files) {
    $relativePath = [string]$file.Path
    $expectedSize = [int64]$file.Size
    $expectedSha256 = [string]$file.Sha256

    $localPath = Join-Path $resolvedDestination ($relativePath -replace '/', '\')
    $localDirectory = Split-Path -Parent $localPath
    New-Item -ItemType Directory -Path $localDirectory -Force | Out-Null

    if ((Test-Path -LiteralPath $localPath) -and
        (Get-Item -LiteralPath $localPath).Length -eq $expectedSize) {
        Write-Host "Verifying existing file: $relativePath ..."
        $existingSha256 = (Get-FileHash -LiteralPath $localPath -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($existingSha256 -eq $expectedSha256.ToLowerInvariant()) {
            Write-Host "Already complete and valid: $relativePath"
            continue
        }
    }

    if (Test-Path -LiteralPath $localPath) {
        Remove-Item -LiteralPath $localPath -Force
    }

    $encodedPath = ($relativePath -split '/' | ForEach-Object { [uri]::EscapeDataString($_) }) -join '/'
    $downloadUrl = "https://modelscope.cn/models/$repoId/resolve/$revision/$encodedPath"
    $validated = $false

    foreach ($attempt in 1..3) {
        Write-Host "Downloading $relativePath ($([math]::Round($expectedSize / 1GB, 2)) GiB), attempt $attempt/3 ..."
        & $curl.Source `
            --fail `
            --location `
            --silent `
            --show-error `
            --retry 8 `
            --retry-delay 3 `
            --retry-all-errors `
            --connect-timeout 30 `
            --speed-limit 1024 `
            --speed-time 120 `
            --output $localPath `
            $downloadUrl
        $curlExitCode = $LASTEXITCODE

        if ($curlExitCode -eq 0 -and (Test-Path -LiteralPath $localPath)) {
            $actualSize = (Get-Item -LiteralPath $localPath).Length
            if ($actualSize -eq $expectedSize) {
                Write-Host "Verifying SHA256: $relativePath ..."
                $actualSha256 = (Get-FileHash -LiteralPath $localPath -Algorithm SHA256).Hash.ToLowerInvariant()
                if ($actualSha256 -eq $expectedSha256.ToLowerInvariant()) {
                    $validated = $true
                    break
                }
                Write-Warning "SHA256 validation failed for $relativePath on attempt $attempt."
            } else {
                Write-Warning "Size validation failed for $relativePath on attempt $attempt (expected $expectedSize, got $actualSize)."
            }
        } else {
            Write-Warning "Download failed for $relativePath on attempt $attempt (curl exit code $curlExitCode)."
        }

        if (Test-Path -LiteralPath $localPath) {
            Remove-Item -LiteralPath $localPath -Force
        }
    }

    if (-not $validated) {
        throw "Unable to download and validate $relativePath after 3 attempts."
    }
}

$indexPath = Join-Path $resolvedDestination "model.safetensors.index.json"
$index = Get-Content -LiteralPath $indexPath -Raw | ConvertFrom-Json
$requiredShards = @($index.weight_map.PSObject.Properties.Value | Sort-Object -Unique)
$missingShards = @($requiredShards | Where-Object {
    -not (Test-Path -LiteralPath (Join-Path $resolvedDestination $_))
})

if ($missingShards.Count -gt 0) {
    throw "Missing weight shards: $($missingShards -join ', ')"
}

$temporaryFiles = @(
    $manifestPath,
    (Join-Path $resolvedDestination "config.modelscope.test.json"),
    (Join-Path $resolvedDestination "modelscope-api-1.json"),
    (Join-Path $resolvedDestination "modelscope-api-2.json"),
    (Join-Path $resolvedDestination "modelscope-api-3.json"),
    (Join-Path $resolvedDestination "shard-range.test")
)
foreach ($temporaryFile in $temporaryFiles) {
    if (Test-Path -LiteralPath $temporaryFile) {
        Remove-Item -LiteralPath $temporaryFile -Force
    }
}

$downloadedFiles = Get-ChildItem -LiteralPath $resolvedDestination -File -Recurse
$totalBytes = ($downloadedFiles | Measure-Object -Property Length -Sum).Sum

Write-Host "Download and shard validation completed."
Write-Host "Destination: $resolvedDestination"
Write-Host ("Files: {0}" -f $downloadedFiles.Count)
Write-Host ("Total size: {0:N2} GiB" -f ($totalBytes / 1GB))
