@echo off
rem Quant Tracker Export - quiet wrapper used by Task Scheduler
if not exist D:\ (subst D: C:\QUANT-CLAUDE)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "C:\QUANT-CLAUDE\tracker\scripts\export_and_push.ps1"
