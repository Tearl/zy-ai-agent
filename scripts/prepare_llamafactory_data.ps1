param(
    [string]$SourceDirectory = (Join-Path $PSScriptRoot "..\data\customer_service"),
    [string]$OutputDirectory = (Join-Path $PSScriptRoot "..\data\llamafactory")
)

$ErrorActionPreference = "Stop"
$sourcePath = [System.IO.Path]::GetFullPath($SourceDirectory)
$outputPath = [System.IO.Path]::GetFullPath($OutputDirectory)
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Read-JsonLines {
    param([string]$Path)
    $items = New-Object System.Collections.Generic.List[object]
    foreach ($line in [System.IO.File]::ReadAllLines($Path, [System.Text.Encoding]::UTF8)) {
        if (-not [string]::IsNullOrWhiteSpace($line)) {
            $items.Add(($line | ConvertFrom-Json))
        }
    }
    return $items.ToArray()
}

function Convert-Sample {
    param([object]$Sample)

    $systemMessages = @($Sample.messages | Where-Object { $_.role -eq "system" })
    if ($systemMessages.Count -ne 1) {
        throw "Sample $($Sample.id) must have exactly one system message."
    }

    $conversations = New-Object System.Collections.Generic.List[object]
    $pendingCalls = @{}

    foreach ($message in $Sample.messages) {
        switch ([string]$message.role) {
            "system" { continue }
            "user" {
                $conversations.Add([ordered]@{ from = "human"; value = [string]$message.content })
            }
            "assistant" {
                $calls = @($message.tool_calls)
                if ($calls.Count -gt 0 -and $null -ne $calls[0]) {
                    foreach ($call in $calls) {
                        $pendingCalls[[string]$call.id] = $call
                    }
                } else {
                    $conversations.Add([ordered]@{ from = "gpt"; value = [string]$message.content })
                }
            }
            "tool" {
                $callId = [string]$message.tool_call_id
                if (-not $pendingCalls.ContainsKey($callId)) {
                    throw "Sample $($Sample.id) has an unmatched tool result: $callId"
                }

                $call = $pendingCalls[$callId]
                $arguments = $call.function.arguments | ConvertFrom-Json
                $functionCall = [ordered]@{
                    name = [string]$call.function.name
                    arguments = $arguments
                }
                $conversations.Add([ordered]@{
                    from = "function_call"
                    value = ($functionCall | ConvertTo-Json -Compress -Depth 20)
                })
                $conversations.Add([ordered]@{
                    from = "observation"
                    value = [string]$message.content
                })
                $pendingCalls.Remove($callId)
            }
            default { throw "Sample $($Sample.id) has unsupported role: $($message.role)" }
        }
    }

    if ($pendingCalls.Count -ne 0) {
        throw "Sample $($Sample.id) has tool calls without results."
    }
    if ($conversations.Count -lt 2 -or $conversations[0].from -ne "human") {
        throw "Sample $($Sample.id) has an invalid conversation sequence."
    }

    $toolDefinitions = New-Object System.Collections.Generic.List[object]
    foreach ($tool in @($Sample.tools)) {
        if ($null -ne $tool -and $null -ne $tool.function) {
            $toolDefinitions.Add($tool.function)
        }
    }
    $toolsJson = ConvertTo-Json -InputObject @($toolDefinitions.ToArray()) -Compress -Depth 20

    return [ordered]@{
        id = [string]$Sample.id
        task_type = [string]$Sample.task_type
        category = [string]$Sample.category
        system = [string]$systemMessages[0].content
        tools = $toolsJson
        conversations = $conversations.ToArray()
    }
}

function Convert-Split {
    param([string]$InputFile, [string]$OutputFile)
    $converted = New-Object System.Collections.Generic.List[object]
    foreach ($sample in (Read-JsonLines -Path $InputFile)) {
        $converted.Add((Convert-Sample -Sample $sample))
    }
    $lines = @($converted | ForEach-Object { $_ | ConvertTo-Json -Compress -Depth 30 })
    [System.IO.File]::WriteAllLines($OutputFile, $lines, $utf8NoBom)
    return $converted.ToArray()
}

New-Item -ItemType Directory -Path $outputPath -Force | Out-Null
$train = Convert-Split `
    -InputFile (Join-Path $sourcePath "train.jsonl") `
    -OutputFile (Join-Path $outputPath "customer_service_train.jsonl")
$validation = Convert-Split `
    -InputFile (Join-Path $sourcePath "validation.jsonl") `
    -OutputFile (Join-Path $outputPath "customer_service_validation.jsonl")

$datasetInfo = [ordered]@{
    customer_service_train = [ordered]@{
        file_name = "customer_service_train.jsonl"
        formatting = "sharegpt"
        columns = [ordered]@{
            messages = "conversations"
            system = "system"
            tools = "tools"
        }
    }
    customer_service_validation = [ordered]@{
        file_name = "customer_service_validation.jsonl"
        formatting = "sharegpt"
        columns = [ordered]@{
            messages = "conversations"
            system = "system"
            tools = "tools"
        }
    }
}
[System.IO.File]::WriteAllText(
    (Join-Path $outputPath "dataset_info.json"),
    ($datasetInfo | ConvertTo-Json -Depth 10),
    $utf8NoBom
)

$summary = [ordered]@{
    source_format = "openai_messages"
    target_format = "llamafactory_sharegpt"
    train_samples = $train.Count
    validation_samples = $validation.Count
    train_tool_samples = @($train | Where-Object { $_.task_type -eq "tool_calling" }).Count
    validation_tool_samples = @($validation | Where-Object { $_.task_type -eq "tool_calling" }).Count
    tool_call_role = "function_call"
    tool_result_role = "observation"
}
[System.IO.File]::WriteAllText(
    (Join-Path $outputPath "conversion_stats.json"),
    ($summary | ConvertTo-Json -Depth 10),
    $utf8NoBom
)

Write-Host "LLaMA-Factory data prepared."
Write-Host "Output: $outputPath"
Write-Host "Train: $($train.Count)"
Write-Host "Validation: $($validation.Count)"
