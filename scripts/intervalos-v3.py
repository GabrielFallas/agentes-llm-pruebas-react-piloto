"""Indicador definido en todas las corridas (>=1 prueba aprobada) con IC de Wilson al 95 % y prueba exacta de
Fisher (bilateral). Calculo a posteriori y descriptivo; las corridas no son independientes (comparten tarea y replica).
Uso: python -I scripts/intervalos-v3.py [runs-v3-gemma12b/resumen.json]"""
import json, math, sys
from math import comb

ruta = sys.argv[1] if len(sys.argv) > 1 else 'runs-v3-gemma12b/resumen.json'
R = [r for r in json.load(open(ruta, encoding='utf-8')) if r['replica'] in (1, 2, 3)]


def wilson(k, n, z=1.96):
    p = k / n
    d = 1 + z * z / n
    c = p + z * z / (2 * n)
    a = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return (c - a) / d, (c + a) / d


def fisher(a, b, c, d):
    n = a + b + c + d
    r1 = a + b
    c1 = a + c
    pr = lambda x: comb(r1, x) * comb(n - r1, c1 - x) / comb(n, c1)
    p0 = pr(a)
    return sum(pr(x) for x in range(max(0, c1 - (n - r1)), min(r1, c1) + 1) if pr(x) <= p0 + 1e-12)


ver = lambda r: r['pasadas'] > 0
eje = lambda r: bool(r['ejecutable'])
comp = [r for r in R if r['tarea'] in ('T1', 'T2')]
e2e = [r for r in R if r['tarea'] in ('T3', 'T4')]


def fila(nombre, rs):
    n = len(rs)
    e = sum(map(eje, rs))
    k = sum(map(ver, rs))
    le, lk = wilson(e, n), wilson(k, n)
    print(f'{nombre:22s} n={n:2d}  ejecutable {e:2d}/{n} [{le[0]:.2f},{le[1]:.2f}]  >=1 aprobada {k:2d}/{n} [{lk[0]:.2f},{lk[1]:.2f}]')


for c in ('C1', 'C2'):
    fila('componente ' + c, [r for r in comp if r['conf'] == c])
for c in ('C1', 'C2', 'C3', 'C4'):
    fila('E2E ' + c, [r for r in e2e if r['conf'] == c])
fila('E2E con MCP', [r for r in e2e if r['mcp']])
fila('E2E sin MCP', [r for r in e2e if not r['mcp']])
fila('E2E con RAG', [r for r in e2e if r['rag']])
fila('E2E sin RAG', [r for r in e2e if not r['rag']])
fila('componente con RAG', [r for r in comp if r['rag']])
fila('componente sin RAG', [r for r in comp if not r['rag']])
fila('TODAS', R)


def fi(nombre, A, B, f):
    a = sum(map(f, A))
    c = sum(map(f, B))
    print(f'{nombre:42s} {a}/{len(A)} vs {c}/{len(B)}  p(Fisher)={fisher(a, len(A) - a, c, len(B) - c):.3f}')


def estratificado(rs, f):
    """Prueba exacta condicional estratificada por tarea (T3, T4): MCP frente a no MCP, dos colas por probabilidad."""
    st = {}
    for t in ('T3', 'T4'):
        A = [r for r in rs if r['tarea'] == t and r['mcp']]
        B = [r for r in rs if r['tarea'] == t and not r['mcp']]
        st[t] = (len(A), sum(map(f, A)), len(B), sum(map(f, B)))
    dist = {}
    for t, (nA, a, nB, b) in st.items():
        k = a + b
        dist[t] = {x: comb(nA, x) * comb(nB, k - x) / comb(nA + nB, k) for x in range(max(0, k - nB), min(nA, k) + 1)}
    tot = {}
    for x, p in dist['T3'].items():
        for y, q in dist['T4'].items():
            tot[x + y] = tot.get(x + y, 0) + p * q
    obs = st['T3'][1] + st['T4'][1]
    return st, sum(p for p in tot.values() if p <= tot[obs] + 1e-12)


st, p = estratificado(e2e, ver)
print(f'E2E >=1 aprobada, MCP vs sin MCP, estratificado por tarea {st}: p exacto = {p:.3f}')
M = [r for r in e2e if r['mcp']]
N = [r for r in e2e if not r['mcp']]
fi('E2E >=1 aprobada, MCP vs sin MCP', M, N, ver)
fi('E2E ejecutable, MCP vs sin MCP', M, N, eje)
cf = lambda k: [r for r in e2e if r['conf'] == k]
fi('E2E ejecutable, C2 vs C1 (RAG sin MCP)', cf('C2'), cf('C1'), eje)
fi('E2E ejecutable, C3 vs C1 (MCP sin RAG)', cf('C3'), cf('C1'), eje)
fi('E2E ejecutable, con RAG vs sin RAG', [r for r in e2e if r['rag']], [r for r in e2e if not r['rag']], eje)
fi('E2E >=1 aprobada, con RAG vs sin RAG', [r for r in e2e if r['rag']], [r for r in e2e if not r['rag']], ver)
