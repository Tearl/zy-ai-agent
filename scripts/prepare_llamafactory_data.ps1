param(
    [string]$OutputDirectory = (Join-Path $PSScriptRoot "..\data\customer_service"),
    [int]$Seed = 20260731
)

$ErrorActionPreference = "Stop"
Write-Warning "数据集现在直接生成 LLaMA-Factory ShareGPT 格式；本入口仅为兼容旧命令。"
& (Join-Path $PSScriptRoot "generate_customer_service_dataset.ps1") `
    -OutputDirectory $OutputDirectory `
    -Seed $Seed
