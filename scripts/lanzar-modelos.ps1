<#
.SYNOPSIS
  Lanza una terminal por modelo (haiku, sonnet, opus), cada una ejecutando sus 16 corridas.
.DESCRIPTION
  Corre antes scripts/verificar-entorno.mjs y aborta si falla. Las terminales heredan el entorno
  actual (incluido CLAUDE_CODE_OAUTH_TOKEN, que nunca se escribe en archivos ni en la línea de comandos).
.PARAMETER Solo
  Lanza únicamente ese modelo (haiku, sonnet u opus).
.PARAMETER EnSeco
  Prepara contenedores sin invocar al agente (no exige el token).
.PARAMETER Corrida
  Limita a una celda del plan, p. ej. T1-C1 (útil con -EnSeco para no preparar las 16).
.PARAMETER SinVerificar
  Omite la verificación previa (no recomendado).
.EXAMPLE
  .\scripts\lanzar-modelos.ps1
  .\scripts\lanzar-modelos.ps1 -Solo haiku -EnSeco -Corrida T1-C1
#>
[CmdletBinding()]
param(
  [ValidateSet('qwen14b', 'gptoss20b', 'qwen30b')][string]$Solo,
  [switch]$EnSeco,
  [string]$Corrida,
  [switch]$SinVerificar
)
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
Set-Location $raiz

if (-not $SinVerificar) {
  $verif = @('scripts/verificar-entorno.mjs')
  if ($EnSeco) { $verif += '--en-seco' }
  & node @verif
  if ($LASTEXITCODE -ne 0) {
    Write-Host "`nVerificación fallida: no se lanza nada." -ForegroundColor Red
    exit 1
  }
}

$modelos = if ($Solo) { @($Solo) } else { @('qwen14b', 'gptoss20b', 'qwen30b') }
$ventana = 'mf-experimento'
$usaWt = [bool](Get-Command wt.exe -ErrorAction SilentlyContinue)

# Una sola GPU: los modelos corren uno tras otro en una única terminal (nunca en paralelo).
$extra = ''
if ($EnSeco) { $extra += ' --en-seco' }
if ($Corrida) { $extra += " --solo $Corrida" }
$lista = $modelos -join ','
$interior = "node scripts/ejecutar-modelo.mjs --modelo $lista$extra"
if ($usaWt) {
  Start-Process wt.exe -ArgumentList @('-w', $ventana, 'new-tab', '--title', 'modelos-locales', '-d', "`"$raiz`"",
    'powershell.exe', '-NoExit', '-Command', "`"$interior`"")
} else {
  Start-Process powershell.exe -WorkingDirectory $raiz -ArgumentList @('-NoExit', '-Command', "`"$interior`"")
}
Write-Host "-> $interior"
Write-Host "`nVigila el avance con: node scripts/estado.mjs --seguir"
