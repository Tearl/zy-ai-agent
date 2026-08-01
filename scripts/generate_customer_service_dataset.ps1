param(
    [string]$OutputDirectory = (Join-Path $PSScriptRoot "..\data\customer_service"),
    [int]$Seed = 20260731
)

$ErrorActionPreference = "Stop"
$generator = Join-Path $PSScriptRoot "generate_customer_service_dataset.py"

python $generator --output-dir $OutputDirectory --seed $Seed
if ($LASTEXITCODE -ne 0) {
    throw "Dataset generation failed with exit code $LASTEXITCODE."
}
