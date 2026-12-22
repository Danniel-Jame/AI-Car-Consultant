param()

$ErrorActionPreference = "SilentlyContinue"

$raw = [Console]::In.ReadToEnd()

if ([string]::IsNullOrWhiteSpace($raw)) {
    exit 0
}

try {
    $data = $raw | ConvertFrom-Json
}
catch {
    exit 0
}

$repoRoot = (Get-Location).Path
$logDir = Join-Path $repoRoot ".ai-log"
$logFile = Join-Path $logDir "session.jsonl"

if (!(Test-Path $logDir)) {
    New-Item -ItemType Directory -Force -Path $logDir | Out-Null
}

# Codex UserPromptSubmit may or may not expose the model.
# Keep it when available; rollout sync can enrich it otherwise.
$model = ""

if ($null -ne $data.model) {
    $model = [string]$data.model
}
elseif ($null -ne $data.model_name) {
    $model = [string]$data.model_name
}
elseif ($null -ne $data.modelName) {
    $model = [string]$data.modelName
}

$entry = [ordered]@{
    ts              = (Get-Date).ToString("o")
    tool            = "codex"
    event           = [string]$data.hook_event_name
    prompt          = [string]$data.prompt
    session_id      = [string]$data.session_id
    turn_id         = [string]$data.turn_id
    model           = $model
    transcript_path = [string]$data.transcript_path
}

$json = $entry | ConvertTo-Json -Compress -Depth 10

[System.IO.File]::AppendAllText(
    $logFile,
    $json + [Environment]::NewLine,
    [System.Text.UTF8Encoding]::new($false)
)

Write-Output '{"continue":true}'

exit 0