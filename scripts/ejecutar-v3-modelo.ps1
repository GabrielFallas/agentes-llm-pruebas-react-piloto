<#
.SYNOPSIS
  Main experiment for a model (-Modelo, default gemma12b): the 12 cells x the replicas in -Replicas
  (default '1'; e.g. '2,3'), with 2 workers. Replica r uses seed config.semilla + r. The agent lock
  serializes use of the model; preparation and evaluation overlap. It resumes: runs that already have an
  evaluation are skipped. Logs: runs-v3-<model>/trabajador<k>[-R<replicas>].log
#>
param([string]$Modelo = 'gemma12b', [string]$Replicas = '1')
$ErrorActionPreference = 'Stop'
$arnes = Split-Path -Parent $PSScriptRoot
# Prevents idle sleep only while this script runs (it changes no power settings).
Add-Type -Namespace Win32 -Name Energia -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);'
[Win32.Energia]::SetThreadExecutionState([uint32]'0x80000001') | Out-Null
$env:MODELO_V3 = $Modelo
$dir = Join-Path $arnes "runs-v3-$Modelo"
New-Item -ItemType Directory -Force $dir | Out-Null
$sufijo = if ($Replicas -eq '1') { '' } else { '-R' + ($Replicas -replace ',', '-') }
$w = @()
foreach ($k in 0, 1) {
  $log = Join-Path $dir "trabajador$k$sufijo"
  $w += Start-Process node -ArgumentList 'scripts/ejecutar-v3.mjs', '--replicas', $Replicas, '--trabajador', "$k/2" -WorkingDirectory $arnes -NoNewWindow -PassThru -RedirectStandardOutput "$log.log" -RedirectStandardError "$log.err"
  if ($k -eq 0) { Start-Sleep 5 }
}
$w | ForEach-Object { $_.WaitForExit() }
Get-Content (Join-Path $dir "trabajador0$sufijo.log"), (Join-Path $dir "trabajador1$sufijo.log")
