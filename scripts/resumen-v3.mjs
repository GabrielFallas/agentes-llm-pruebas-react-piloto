// Resume las corridas v3 (runs-v3/) en runs-v3/resumen.json y imprime las tablas por celda.
// Uso: node scripts/resumen-v3.mjs
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ_ARNES, dirRunsV3 } from './lib.mjs';

const DIR = dirRunsV3();
const leer = (p) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null);
const ANSI = /\x1b\[[0-9;]*m/g;

function perfil(ruta) {
  if (!fs.existsSync(ruta)) return null;
  const s = fs.readFileSync(ruta, 'utf8');
  const cuenta = (re) => (s.match(re) || []).length;
  return {
    casos: cuenta(/\b(it|test)(\.only|\.skip)?\s*\(/g) - cuenta(/test\.(describe|beforeEach|afterEach|beforeAll|afterAll|use|step)\s*\(/g),
    expects: cuenta(/\bexpect\s*\(/g),
    existencia: cuenta(/\.(toBeInTheDocument|toBeVisible|toBeTruthy|toBeDefined)\s*\(/g),
    tautologias: cuenta(/expect\(\s*(true|false|\d+|'[^']*'|"[^"]*")\s*\)\.(toBe|toEqual)\(\s*\1\s*\)/g),
    mocks: cuenta(/toHaveBeenCalled(With|Times)?/g),
    accesibles: cuenta(/getByRole|getByLabel(Text)?|getByText|getByPlaceholder/g),
    css: cuenta(/querySelector|locator\(\s*['"`][.#\[]|\.className|getByTestId|data-testid/g),
  };
}

const filas = [];
for (const id of fs.existsSync(DIR) ? fs.readdirSync(DIR) : []) {
  const d = path.join(DIR, id);
  const r = leer(path.join(d, 'registro.json'));
  const ev = leer(path.join(d, 'evaluacion.json'));
  if (!r || !ev || r.replica === 0) continue;
  const m = leer(path.join(d, 'metricas-traza.json')) ?? {};
  const t = { T1: 'frontend/src/pages/RegisterPage.test.tsx', T2: 'frontend/src/pages/ClientDashboardPage.reservationForm.test.tsx', T3: 'e2e/client-reservation-lifecycle.spec.ts', T4: 'e2e/restaurant-admin-tables-stats.spec.ts' }[r.tarea];
  const traz = path.join(d, 'artefactos', 'TRAZABILIDAD.md');
  const citas = fs.existsSync(traz) && r.rag
    ? (() => {
        const rag = leer(path.join(d, 'rag.json'));
        const ids = new Set((rag?.fragmentos ?? []).map((f) => f.idFragmento));
        const c = new Set((fs.readFileSync(traz, 'utf8').match(/\bF\d+\b/g) || []).filter((x) => ids.has(x)));
        return c.size;
      })()
    : null;
  const defs = ev.defectos ?? [];
  filas.push({
    id, tarea: r.tarea, conf: r.configuracion, replica: r.replica, rag: r.rag, mcp: r.mcp,
    duracion_s: r.duracionAgente_s, terminadoPor: r.terminadoPor, turnos: m.turnos, llamadas: m.llamadas?.total, mcpLlamadas: m.llamadas?.mcp,
    iteraciones: m.iteraciones, empujones: m.empujones, erroresHerramienta: m.erroresDeHerramienta,
    tokensEntrada: m.tokens?.entrada, tokensSalida: m.tokens?.salida, maxPrompt: m.tokens?.maxPrompt,
    suiteExiste: ev.suiteExiste, ejecutable: !!ev.ejecutable, total: ev.base?.total ?? 0, pasadas: ev.base?.pasadas ?? 0, fallidas: ev.base?.fallidas ?? 0,
    verde: !!(ev.ejecutable && ev.base?.total > 0 && ev.base?.fallidas === 0),
    lineas: ev.cobertura?.lineas ?? null, ramas: ev.cobertura?.ramas ?? null,
    defectosDetectados: defs.filter((x) => x.detectado).length, defectosAplicados: defs.filter((x) => x.aplicado).length,
    defectos: Object.fromEntries(defs.map((x) => [x.id, x.aplicado ? (x.detectado ? 1 : 0) : null])),
    fragilidad: ev.fragilidad?.proporcion ?? null, estable: ev.estabilidad?.identicas ?? null,
    prodModificado: (r.codigoProductivoModificado ?? []).join(' '), trazabilidad: fs.existsSync(traz), citasRag: citas,
    ...Object.fromEntries(Object.entries(perfil(path.join(d, 'artefactos', t)) ?? {}).map(([k, v]) => [`p_${k}`, v])),
  });
}
filas.sort((a, b) => a.id.localeCompare(b.id));
fs.writeFileSync(path.join(DIR, 'resumen.json'), JSON.stringify(filas, null, 2) + '\n');
for (const f of filas)
  console.log([f.id.padEnd(22), `${f.duracion_s}s`, f.terminadoPor, `it=${f.iteraciones}`, `ll=${f.llamadas}`, `mcp=${f.mcpLlamadas}`, `suite=${f.pasadas}/${f.total}`, `ejec=${f.ejecutable}`,
    `cov=${f.lineas ?? '-'}/${f.ramas ?? '-'}`, `def=${f.defectosDetectados}/${f.defectosAplicados}`, `frag=${f.fragilidad ?? '-'}`, `est=${f.estable ?? '-'}`, `prod=${f.prodModificado || '-'}`,
    `taut=${f.p_tautologias ?? '-'}`, `exist=${f.p_existencia ?? '-'}/${f.p_expects ?? '-'}`].join(' '));
console.log(`${filas.length} corridas`);
