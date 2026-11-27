<#
.SYNOPSIS
  Capability check for a model (-Modelo, an id from config.modelos; default gemma12b): runs the two
  calibration runs (T1-C1 and T3-C3, replica 0) in parallel on the Ollama server that is already running.
  The agent lock lets only one agent use the model at a time.
  Results: runs-v3-<model>\<model>-T1-C1-R0 and <model>-T3-C3-R0.
#>
param([string]$Modelo = 'gemma12b')
$ErrorActionPreference = 'Stop'
$arnes = Split-Path -Parent $PSScriptRoot
Add-Type -Namespace Win32 -Name Energia -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);'
[Win32.Energia]::SetThreadExecutionState([uint32]'0x80000001') | Out-Null
# Uses the Ollama server that is already running (desktop app), the same one as the qwen3:14b runs.
Invoke-RestMethod http://127.0.0.1:11434/api/version | Out-Null
$env:MODELO_V3 = $Modelo
$dir = Join-Path $arnes "runs-v3-$Modelo"
New-Item -ItemType Directory -Force $dir | Out-Null
$p1 = Start-Process node -ArgumentList 'scripts/ejecutar-v3.mjs', '--replicas', '0', '--solo', 'T1-C1' -WorkingDirectory $arnes -NoNewWindow -PassThru -RedirectStandardOutput (Join-Path $dir 'calibracion-T1.log') -RedirectStandardError (Join-Path $dir 'calibracion-T1.err')
Start-Sleep 5
$p2 = Start-Process node -ArgumentList 'scripts/ejecutar-v3.mjs', '--replicas', '0', '--solo', 'T3-C3' -WorkingDirectory $arnes -NoNewWindow -PassThru -RedirectStandardOutput (Join-Path $dir 'calibracion-T3.log') -RedirectStandardError (Join-Path $dir 'calibracion-T3.err')
$p1.WaitForExit(); $p2.WaitForExit()
Get-Content (Join-Path $dir 'calibracion-T1.log'), (Join-Path $dir 'calibracion-T3.log')
