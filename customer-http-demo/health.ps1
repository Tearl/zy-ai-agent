$ErrorActionPreference = 'Stop'
$baseUrl = if ($env:QLORA_BASE_URL) { $env:QLORA_BASE_URL.TrimEnd('/') } else { 'http://127.0.0.1:8000/v1' }
$apiKey = if ($env:QLORA_API_KEY) { $env:QLORA_API_KEY } else { 'local' }

$response = Invoke-RestMethod -Uri "$baseUrl/models" -Headers @{ Authorization = "Bearer $apiKey" }
$response | ConvertTo-Json -Depth 10
