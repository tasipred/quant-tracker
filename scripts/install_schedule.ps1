# Registers/updates the "Quant Tracker Export" scheduled task (daily snapshot export + publish).
# Run from an elevated or normal PowerShell as the logged-in user (Mini-PC).
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$vbs = Join-Path $root 'scripts\run_export_silent.vbs'
if (-not (Test-Path $vbs)) { throw "missing $vbs" }
$taskName = 'Quant Tracker Export'
# Silent launcher: wscript (GUI subsystem) runs export_and_push.ps1 with a hidden window (no cmd flash)
$action = New-ScheduledTaskAction -Execute (Join-Path $env:SystemRoot 'System32\wscript.exe') -Argument ('"' + $vbs + '"') -WorkingDirectory $root

# 09:30 daily, repeating every 5 minutes for 6h10m (covers 09:30 -> 15:40 Riyadh) - regular cadence
$base = New-ScheduledTaskTrigger -Daily -At 9:30am
$rep = New-ScheduledTaskTrigger -Once -At 9:30am -RepetitionInterval (New-TimeSpan -Minutes 5) -RepetitionDuration (New-TimeSpan -Hours 6 -Minutes 10)
$base.Repetition = $rep.Repetition
# FAST cadence during auction windows only: every 1 minute
#   opening window: 09:55 -> 10:15 (start 09:55, every 1 min for 20 min)
$open = New-ScheduledTaskTrigger -Daily -At 9:55am
$openRep = New-ScheduledTaskTrigger -Once -At 9:55am -RepetitionInterval (New-TimeSpan -Minutes 1) -RepetitionDuration (New-TimeSpan -Minutes 20)
$open.Repetition = $openRep.Repetition
#   closing window: 15:05 -> 15:20 (start 15:05, every 1 min for 15 min)
$close = New-ScheduledTaskTrigger -Daily -At 3:05pm
$closeRep = New-ScheduledTaskTrigger -Once -At 3:05pm -RepetitionInterval (New-TimeSpan -Minutes 1) -RepetitionDuration (New-TimeSpan -Minutes 15)
$close.Repetition = $closeRep.Repetition
# 21:00 daily: lab / research / forward sync
$evening = New-ScheduledTaskTrigger -Daily -At 9:00pm
$triggers = @($base, $open, $close, $evening)

$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
$user = "$env:USERDOMAIN\$env:USERNAME"
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited

try {
  Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $triggers -Settings $settings -Principal $principal `
    -Description 'Quant Command Center: export local snapshot + publish to private data repo every 5 min during session' -Force | Out-Null
  Write-Output "registered/updated: $taskName as $user"
} catch {
  Write-Output ("Register-ScheduledTask failed: " + $_.Exception.Message)
  Write-Output "fallback: schtasks /Create ... (manual)"
  exit 1
}
$t = Get-ScheduledTask -TaskName $taskName
$i = $t | Get-ScheduledTaskInfo
[pscustomobject]@{ Name = $t.TaskName; State = [string]$t.State; NextRun = $i.NextRunTime; LastRun = $i.LastRunTime } | Format-List
