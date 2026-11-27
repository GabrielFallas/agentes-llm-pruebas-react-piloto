#!/usr/bin/env bash
# Lanza la re-corrida v4. NO se ejecuta sola: se invoca a mano.
#   bash scripts/lanzar-v4.sh calib            # 8 corridas descartables (réplica 0) + compuerta
#   bash scripts/lanzar-v4.sh bloque 1,2,3     # corrida principal por bloques de réplicas (reanudable)
# Orden de trabajo: 1) rag-pertinencia --previa y etiquetado, 2) calib, 3) bloques solo si la compuerta da «SÍ».
set -u
cd "$(dirname "$0")/.."
export MODELO_V3=gemma12b
export EXPERIMENTO_CONFIG=experimento-v4.json

# Registro del servidor de Ollama: debe estar arrancado con salida a archivo, p. ej.
#   $env:OLLAMA_DEBUG=1; ollama serve *> runs-v4-gemma12b/ollama-servidor.log
w() { dir=$1; n=$2; shift 2; for c in "$@"; do node scripts/ejecutar-v3.mjs --replicas "$REPL" --solo "$c" >> "$dir/$n.log" 2>> "$dir/$n.err"; done; }

case "${1:-}" in
  calib)
    export RUNS_V3_DIR=runs-v4-calib-b REPL=0
    mkdir -p "$RUNS_V3_DIR"
    w "$RUNS_V3_DIR" A T1-C1 T2-C1 T3-C1 T4-C1 &
    sleep 5
    w "$RUNS_V3_DIR" B T1-C2 T2-C2 T3-C4 T4-C4 &
    wait
    node scripts/compuerta-v4.mjs "$RUNS_V3_DIR"
    ;;
  bloque)
    export RUNS_V3_DIR=runs-v4-gemma12b REPL="${2:?réplicas, p. ej. 1,2,3}"
    mkdir -p "$RUNS_V3_DIR"
    # dos trabajadores: la evaluación (sin GPU) de uno se solapa con el agente del otro
    node scripts/ejecutar-v3.mjs --replicas "$REPL" --trabajador 0/2 >> "$RUNS_V3_DIR/T0.log" 2>> "$RUNS_V3_DIR/T0.err" &
    sleep 5
    node scripts/ejecutar-v3.mjs --replicas "$REPL" --trabajador 1/2 >> "$RUNS_V3_DIR/T1.log" 2>> "$RUNS_V3_DIR/T1.err" &
    wait
    echo "Bloque $REPL terminado. Revisa: RUNS_V3_DIR=$RUNS_V3_DIR node scripts/resumen-v3.mjs"
    ;;
  *) echo "Uso: lanzar-v4.sh calib | bloque <réplicas>"; exit 1 ;;
esac
