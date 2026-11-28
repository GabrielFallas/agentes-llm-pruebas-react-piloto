"""Diagnostico de los fallos del agente a partir de las trazas (runs-v3-gemma12b).
Uso: python -I scripts/diagnosticar-fallos-v3.py [directorio]   (por omision runs-v3-gemma12b)
Cuenta, por corrida: llamadas con ruta mal formada (write_file/read_file), llamadas identicas
consecutivas (bucle), lectura/escritura invocadas via bash y prompt maximo."""
import json, glob, os, re, sys

base = sys.argv[1] if len(sys.argv) > 1 else 'runs-v3-gemma12b'
VENT = 32768
filas = []
for d in sorted(glob.glob(os.path.join(base, 'gemma12b-T*-C*-R[123]'))):
    rows = [json.loads(l) for l in open(os.path.join(d, 'traza.jsonl'), encoding='utf-8', errors='replace')]
    her = [r for r in rows if r['tipo'] == 'herramienta']
    mod = [r for r in rows if r['tipo'] == 'modelo']
    ev = json.load(open(os.path.join(d, 'evaluacion.json'), encoding='utf-8'))
    tot = malf = 0
    for r in her:
        if r['nombre'] in ('write_file', 'read_file'):
            tot += 1
            p = str(r['args'].get('path', ''))
            if not p or re.search(r'[`()"\'\\;\n]', p):
                malf += 1
    bashrw = sum(1 for r in her if r['nombre'] == 'bash'
                 and re.match(r'\s*(read_file|write_file)\b', str(r['args'].get('command', ''))))
    # llamadas identicas consecutivas: se usa el contador del arnes (_repeticiones), la misma definicion en todo el articulo
    fin = [r for r in rows if r['tipo'] == 'fin'][-1]['metricas']
    rep = fin.get('_repeticiones') or 0
    filas.append(dict(id=os.path.basename(d), suite=bool(ev.get('ejecutable')), llam_ruta=tot, malformadas=malf,
                      rw_por_bash=bashrw, repetidas=rep, max_prompt=max([r.get('prompt', 0) for r in mod] or [0])))

for f in filas:
    print(f)
UMBRAL = 30  # llamadas identicas consecutivas que se consideran bucle
sin = [f for f in filas if not f['suite']]
bucles = [f for f in filas if f['repetidas'] >= UMBRAL]
bsin = [f for f in bucles if not f['suite']]
malf = [f for f in filas if f['malformadas'] > 0]
print('\nCorridas sin suite:', len(sin))
print('  con ruta malformada:', sum(f['malformadas'] > 0 for f in sin))
print('  de ellas, con bucle (>=%d identicas seguidas):' % UMBRAL, sum(f['malformadas'] > 0 and f['repetidas'] >= UMBRAL for f in sin))
print('Corridas con bucle (>=%d), de %d:' % (UMBRAL, len(filas)), len(bucles), ' sin suite:', len(bsin), ' con suite:', len(bucles) - len(bsin))
print('  rango de llamadas identicas seguidas (sin suite): %d-%d' % (min(f['repetidas'] for f in bsin), max(f['repetidas'] for f in bsin)))
print('  bucles sin suite sin ruta malformada:', sum(f['malformadas'] == 0 for f in bsin))
print('  bucles con prompt maximo < 80 %% de la ventana: %d de %d (max prompt %d-%d)' % (
    sum(f['max_prompt'] < 0.8 * VENT for f in bucles), len(bucles), min(f['max_prompt'] for f in bucles), max(f['max_prompt'] for f in bucles)))
print('Llamadas con ruta:', sum(f['llam_ruta'] for f in filas), ' malformadas:', sum(f['malformadas'] for f in filas),
      ' en', len(malf), 'corridas;  sin suite:', sum(not f['suite'] for f in malf), ' con suite (se recuperaron):', sum(f['suite'] for f in malf))
