cd <RAIZ>
export MODELO_V3=gemma12b RUNS_V3_DIR=runs-v4-calib
w() { n=$1; shift; for c in "$@"; do node scripts/ejecutar-v3.mjs --replicas 0 --solo $c >> runs-v4-calib/$n.log 2>> runs-v4-calib/$n.err; done; }
w A T1-C1 T2-C1 T3-C1 T4-C1 &
sleep 5
w B T1-C2 T2-C2 T3-C4 T4-C4 &
wait
echo FIN > runs-v4-calib/FIN
