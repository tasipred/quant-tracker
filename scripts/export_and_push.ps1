# Quant Command Center - local export + test + publish to the private data repo.
# Used by the "Quant Tracker Export" scheduled task and can be run manually.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$py = Join-Path $env:LOCALAPPDATA 'Programs\Python\Python312\python.exe'
if (-not (Test-Path $py)) { $py = 'python' }
$logDir = Join-Path $root 'cache'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log = Join-Path $logDir 'export_push.log'
function Say($m) {
  $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $m"
  Add-Content -Path $log -Value $line -Encoding UTF8
  Write-Output $line
}
try {
  Set-Location $root
  $env:PYTHONIOENCODING = 'utf-8'
  # 1) refresh the forward ledger when new sessions exist (cheap, no-op otherwise)
  $lab = Join-Path (Split-Path -Parent $root) 'lab'
  if (Test-Path (Join-Path $lab 'studies\forward_tracker.py')) {
    Push-Location $lab
    try { & $py 'studies\forward_tracker.py' 2>$null | Out-Null } catch {}
    Pop-Location
  }
  # 2) export snapshot
  $out = & $py 'pipeline\export_dashboard.py' 2>&1
  Say ($out | Select-Object -Last 1)
  # 3) publish to private data repo if present
  $pub = & $py 'pipeline\publish_data.py' 2>&1
  Say ("publish: " + (($pub | Select-Object -Last 2) -join ' | '))
  exit 0
} catch {
  Say ("ERROR: " + $_.Exception.Message)
  exit 1
}
