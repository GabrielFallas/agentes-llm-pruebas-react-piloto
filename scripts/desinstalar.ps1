<#
.SYNOPSIS
  Quita por completo lo que el experimento instaló en este equipo.
.DESCRIPTION
  Borra: procesos de Ollama, contenedores/redes/imágenes Docker "mf-*" y "mf-run/*",
  la carpeta raizTrabajo de config\experimento.json (hoy <USUARIO>\Desktop\mfexp-local) y
  la clave que Ollama crea en %USERPROFILE%\.ollama.
  NO borra resultados (harness\runs) salvo con -Todo, que además borra harness\node_modules.
.PARAMETER Todo
  También borra harness\runs\<corridas> y harness\node_modules (el código y los .md/.json de config se conservan).
.PARAMETER Confirmar
  Obligatorio: sin él solo muestra qué haría.
#>
[CmdletBinding()]
param([switch]$Todo, [switch]$Confirmar)
$ErrorActionPreference = 'Continue'
$arnes = Split-Path -Parent $PSScriptRoot
$lab = Split-Path -Parent $arnes

function Paso($t, [scriptblock]$a) {
  if ($Confirmar) { Write-Host "-> $t"; & $a } else { Write-Host "[simulación] $t" }
}

Paso 'Detener Ollama' { Get-Process ollama* -ErrorAction SilentlyContinue | Stop-Process -Force }
Paso 'Borrar contenedores mf-*' { docker ps -aq --filter 'name=mf-' | ForEach-Object { docker rm -f $_ | Out-Null } }
Paso 'Borrar redes mf-*' { docker network ls --format '{{.Name}}' | Where-Object { $_ -like 'mf-*' } | ForEach-Object { docker network rm $_ | Out-Null } }
Paso 'Borrar imágenes mf-agente, mf-proxy y mf-run/*' {
  docker images --format '{{.Repository}}:{{.Tag}}' | Where-Object { $_ -like 'mf-agente:*' -or $_ -like 'mf-proxy:*' -or $_ -like 'mf-run/*' } | ForEach-Object { docker rmi -f $_ | Out-Null }
}
$raiz = ((Get-Content (Join-Path $arnes 'config\experimento.json') -Raw | ConvertFrom-Json).raizTrabajo) -replace '/', '\'
Paso "Borrar $raiz (Ollama portable, modelos, base, índice RAG, copias de trabajo)" { Remove-Item $raiz -Recurse -Force -ErrorAction SilentlyContinue }
Paso "Borrar $env:USERPROFILE\.ollama (clave generada por Ollama)" { Remove-Item (Join-Path $env:USERPROFILE '.ollama') -Recurse -Force -ErrorAction SilentlyContinue }
if ($Todo) {
  Paso 'Borrar corridas en harness\runs (se conservan plan.json, imagen.json y base-manifiesto.json)' {
    Get-ChildItem (Join-Path $arnes 'runs') -Directory | Remove-Item -Recurse -Force
  }
  Paso 'Borrar harness\node_modules' { Remove-Item (Join-Path $arnes 'node_modules') -Recurse -Force -ErrorAction SilentlyContinue }
}
if (-not $Confirmar) { Write-Host "`nNada se borró. Repite con -Confirmar para ejecutar." }
