$ErrorActionPreference = 'Stop'
$baseUrl = if ($env:LOGISTICS_API_BASE_URL) { $env:LOGISTICS_API_BASE_URL.TrimEnd('/') } else { 'http://127.0.0.1:8010' }
$response = Invoke-RestMethod -Method Get -Uri "$baseUrl/health" -TimeoutSec 10
$response | ConvertTo-Json -Depth 5
