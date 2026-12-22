$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
if (-not (Test-Path -LiteralPath $chrome)) { throw "Chrome not found: $chrome" }
$screens = Join-Path $root 'screenshots'
$flows = Join-Path $root 'ui-flow'
New-Item -ItemType Directory -Force -Path $screens | Out-Null

$pages = [ordered]@{
  'C01-home' = 'home'
  'C02-catalog' = 'catalog'
  'C03-vehicle-detail' = 'detail'
  'C04-ai-copilot' = 'catalog&ai=open'
  'C05-requirement-confirmation' = 'profile'
  'C06-recommendation' = 'recommendation'
  'C07-saved-shortlist' = 'saved'
  'C08-interactive-compare' = 'compare'
  'C09-handoff-consent' = 'recommendation&modal=handoff'
  'P1-tco' = 'tco'
  'S01-consultant-login' = 'login'
  'S02-consultant-dashboard' = 'dashboard'
  'S02-consultation-queue' = 'queue'
  'S03-customer-workspace' = 'workspace'
  'S04-hitl-review' = 'workspace&modal=reject'
  'DOC-flow-inventory' = 'flow'
  'E01-agent-processing' = 'state-processing'
  'E02-missing-requirement' = 'state-missing'
  'E03-no-matching-vehicle' = 'state-nomatch'
  'E04-source-conflict' = 'state-conflict'
  'E05-tool-error' = 'state-toolerror'
  'E06-agent-unavailable' = 'state-unavailable'
  'E07-empty-shortlist' = 'state-empty'
  'E08-permission-error' = 'state-permission'
  'E09-recommendation-stale' = 'state-stale'
  'E10-handoff-success' = 'state-success'
}

$indexUri = ([Uri](Join-Path $root 'index.html')).AbsoluteUri
foreach ($entry in $pages.GetEnumerator()) {
  $output = Join-Path $screens ($entry.Key + '.png')
  $url = "$indexUri`?screen=$($entry.Value)"
  & $chrome --headless --disable-gpu --hide-scrollbars --window-size=1440,1100 --screenshot=$output $url | Out-Null
  if (-not (Test-Path -LiteralPath $output)) { throw "Screenshot failed: $($entry.Key)" }
}

$flowUri = ([Uri](Join-Path $flows 'index.html')).AbsoluteUri
$flowOutput = Join-Path $flows 'complete-ui-flow.png'
& $chrome --headless --disable-gpu --hide-scrollbars --window-size=1600,2350 --screenshot=$flowOutput $flowUri | Out-Null
if (-not (Test-Path -LiteralPath $flowOutput)) { throw 'UI flow screenshot failed' }

Write-Output "Captured $($pages.Count) screens and 1 complete UI flow board."
