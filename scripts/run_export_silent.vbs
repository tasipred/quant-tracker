' Quant Tracker Export - silent Task Scheduler launcher (no console window)
' Runs the exact same PowerShell pipeline hidden and propagates its exit code.
Set sh = CreateObject("WScript.Shell")
rc = sh.Run("powershell.exe -NoProfile -ExecutionPolicy Bypass -File ""C:\QUANT-CLAUDE\tracker\scripts\export_and_push.ps1""", 0, True)
WScript.Quit rc
