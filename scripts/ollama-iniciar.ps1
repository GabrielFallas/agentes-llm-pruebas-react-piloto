<#
.SYNOPSIS
  Inicia el servidor Ollama portable (Lab\local\ollama) con los modelos en Lab\local\modelos.
.DESCRIPTION
  No instala nada ni toca variables de entorno del sistema: las variables solo existen en este proceso.
  Escucha solo en 127.0.0.1 (Docker Desktop lo alcanza como host.docker.internal).
  Un modelo cargado a la vez porque hay una sola GPU.
#>
$ErrorActionPreference = 'Stop'
$arnes = Split-Path -Parent $PSScriptRoot
$raiz = ((Get-Content (Join-Path $arnes 'config\experimento.json') -Raw | ConvertFrom-Json).raizTrabajo) -replace '/', '\'
$exe = Join-Path $raiz 'ollama\bin\ollama.exe'
if (-not (Test-Path $exe)) { throw "No existe $exe" }

$env:OLLAMA_MODELS = Join-Path $raiz 'modelos'
$env:OLLAMA_HOST = '127.0.0.1:11434'
$env:OLLAMA_CONTEXT_LENGTH = '32768'
$env:OLLAMA_MAX_LOADED_MODELS = '1'
$env:OLLAMA_NUM_PARALLEL = '1'
$env:OLLAMA_KEEP_ALIVE = '30m'
$env:OLLAMA_FLASH_ATTENTION = '1'
$env:OLLAMA_KV_CACHE_TYPE = 'q8_0'

Get-Process ollama -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep 2
Start-Process -FilePath $exe -ArgumentList 'serve' -WindowStyle Hidden -RedirectStandardError (Join-Path $raiz 'ollama\serve.log')
for ($i = 0; $i -lt 30; $i++) {
  try { Invoke-RestMethod http://127.0.0.1:11434/api/version | Out-Null; Write-Host 'Ollama listo en 127.0.0.1:11434'; exit 0 } catch { Start-Sleep 1 }
}
throw 'Ollama no respondió'
