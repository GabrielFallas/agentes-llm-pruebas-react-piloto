// Analiza las corridas existentes (runs/ y runs-archivo/) como estudio piloto de factibilidad.
// Solo lee registros, trazas y artefactos ya generados: no ejecuta nada en Docker ni en Ollama.
// Uso: node scripts/analizar-piloto.mjs  → escribe runs/analisis-piloto.json y runs/analisis-piloto.csv
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RE_PRUEBAS = /(vitest|playwright\s+test|npm\s+(run\s+)?test|npx\s+playwright|test:e2e)/i;
const ANSI = /\x1b\[[0-9;]*m/g;

function directorios() {
  const out = [];
  const add = (base, version) => {
    if (!fs.existsSync(base)) return;
    for (const d of fs.readdirSync(base)) {
      const p = path.join(base, d);
      if (fs.existsSync(path.join(p, 'registro.json'))) out.push({ dir: p, version });
    }
  };
  add(path.join(RAIZ, 'runs'), 'v2');
  for (const sub of fs.existsSync(path.join(RAIZ, 'runs-archivo')) ? fs.readdirSync(path.join(RAIZ, 'runs-archivo')) : []) {
    add(path.join(RAIZ, 'runs-archivo', sub), sub.startsWith('prompt-v1') ? 'v1' : 'v2a');
  }
  return out;
}

// Interpreta la salida de Vitest o Playwright: {pasadas, fallidas, total, errorCarga}.
function resultadoPruebas(texto) {
  const t = texto.replace(ANSI, '');
  let m = t.match(/Tests\s+(?:(\d+)\s+failed\s*\|\s*)?(?:(\d+)\s+passed)?(?:\s*\|\s*\d+\s+\w+)*\s*\((\d+)\)/);
  if (m) return { herramienta: 'vitest', fallidas: +(m[1] || 0), pasadas: +(m[2] || 0), total: +m[3], errorCarga: false };
  if (/Test Files\s+\d+\s+failed/.test(t) && /no tests|Failed to (load|resolve)|SyntaxError|Transform failed|Error:/i.test(t))
    return { herramienta: 'vitest', fallidas: 0, pasadas: 0, total: 0, errorCarga: true };
  const pf = t.match(/(\d+)\s+failed/);
  const pp = t.match(/(\d+)\s+passed\s*\(/);
  if (pf || pp) return { herramienta: 'playwright', fallidas: +(pf?.[1] || 0), pasadas: +(pp?.[1] || 0), total: +(pf?.[1] || 0) + +(pp?.[1] || 0), errorCarga: false };
  if (/No tests found|Error: |SyntaxError|Cannot find module|failed to load/i.test(t))
    return { herramienta: 'desconocida', fallidas: 0, pasadas: 0, total: 0, errorCarga: true };
  return null;
}

function analizarPrueba(ruta) {
  if (!ruta || !fs.existsSync(ruta)) return null;
  const s = fs.readFileSync(ruta, 'utf8');
  const casos = (s.match(/\b(it|test)(\.only|\.skip)?\s*\(/g) || []).filter((x) => !/test\.describe/.test(x)).length;
  const expects = (s.match(/\bexpect\s*\(/g) || []).length;
  const existencia = (s.match(/\.(toBeInTheDocument|toBeVisible|toBeTruthy|toBeDefined)\s*\(/g) || []).length;
  const porRol = (s.match(/getByRole|getByLabel(Text)?|getByText|getByPlaceholder/g) || []).length;
  const css = (s.match(/querySelector|locator\(\s*['"`][.#\[]|\.className|getByTestId|data-testid/g) || []).length;
  const llamadasApi = (s.match(/toHaveBeenCalled(With|Times)?/g) || []).length;
  // Oráculos tautológicos: expect(true).toBe(true), expect(1).toBe(1), etc.
  const tautologias = (s.match(/expect\(\s*(true|false|\d+|'[^']*'|"[^"]*")\s*\)\.(toBe|toEqual)\(\s*\1\s*\)/g) || []).length;
  const imports = (s.match(/^\s*import\s/gm) || []).length;
  return { lineas: s.split('\n').length, casos, expects, existencia, porRol, css, llamadasApi, tautologias, imports };
}

const filas = [];
for (const { dir, version } of directorios()) {
  const r = JSON.parse(fs.readFileSync(path.join(dir, 'registro.json'), 'utf8'));
  const met = fs.existsSync(path.join(dir, 'metricas-traza.json'))
    ? JSON.parse(fs.readFileSync(path.join(dir, 'metricas-traza.json'), 'utf8'))
    : {};
  // Recorre la traza para vincular cada ejecución de pruebas con su resultado.
  const usos = new Map();
  const ejecuciones = [];
  let tokensEntrada = 0, tokensSalida = 0;
  const lineas = fs.existsSync(path.join(dir, 'traza.jsonl'))
    ? fs.readFileSync(path.join(dir, 'traza.jsonl'), 'utf8').split('\n').filter(Boolean)
    : [];
  const vistos = new Set();
  for (const l of lineas) {
    let e;
    try { e = JSON.parse(l); } catch { continue; }
    if (e.type === 'assistant' && e.message) {
      if (e.message.id && !vistos.has(e.message.id)) {
        vistos.add(e.message.id);
        tokensEntrada += e.message.usage?.input_tokens ?? 0;
        tokensSalida += e.message.usage?.output_tokens ?? 0;
      }
      for (const b of e.message.content ?? [])
        if (b.type === 'tool_use' && b.name === 'Bash' && RE_PRUEBAS.test(b.input?.command ?? '')) usos.set(b.id, b.input.command);
    }
    if (e.type === 'user' && Array.isArray(e.message?.content)) {
      for (const b of e.message.content) {
        if (b.type !== 'tool_result' || !usos.has(b.tool_use_id)) continue;
        const txt = typeof b.content === 'string' ? b.content : (b.content || []).map((c) => c.text || '').join('\n');
        ejecuciones.push({ comando: usos.get(b.tool_use_id), resultado: resultadoPruebas(txt), timeout: /timed out|did not complete within/i.test(txt) });
      }
    }
  }
  const conResultado = ejecuciones.filter((x) => x.resultado);
  const ultima = conResultado.at(-1)?.resultado ?? null;
  const prodReal = (r.codigoProductivoModificado || []).filter((f) => !f.startsWith('.playwright-mcp/') && !/\.md$/i.test(f));
  // El arnés solo conserva el archivo de prueba objetivo de la tarea en artefactos/.
  const OBJETIVO = {
    T1: 'frontend/src/pages/RegisterPage.test.tsx',
    T2: 'frontend/src/pages/ClientDashboardPage.reservationForm.test.tsx',
    T3: 'e2e/client-reservation-lifecycle.spec.ts',
    T4: 'e2e/restaurant-admin-tables-stats.spec.ts',
  };
  const archivoPrueba = (r.archivosCambiados || []).includes(OBJETIVO[r.tarea]) ? OBJETIVO[r.tarea] : null;
  const prueba = analizarPrueba(archivoPrueba ? path.join(dir, 'artefactos', archivoPrueba) : null);
  const esE2E = r.tarea === 'T3' || r.tarea === 'T4';
  filas.push({
    id: path.basename(dir),
    version,
    modelo: r.modelo,
    tarea: r.tarea,
    nivel: esE2E ? 'e2e' : 'componente',
    conf: r.configuracion,
    rag: r.rag,
    mcp: r.mcp,
    duracion_s: r.duracionPared_s,
    timeout: r.limiteDeTiempoAlcanzado,
    codigoSalida: r.codigoSalida,
    turnos: met.turnos ?? null,
    llamadas: met.llamadas?.total ?? 0,
    llamadasMcp: met.llamadas?.mcp ?? 0,
    erroresHerramienta: met.erroresDeHerramienta ?? 0,
    ejecucionesPruebas: ejecuciones.length,
    tokensEntrada,
    tokensSalida,
    pruebaEscrita: !!prueba,
    trazabilidadEscrita: fs.existsSync(path.join(dir, 'artefactos', 'TRAZABILIDAD.md')),
    codigoProductivo: prodReal.length,
    archivosProductivos: prodReal.join(' '),
    ejecucionesConTimeout: ejecuciones.filter((x) => x.timeout).length,
    primeraEjecucion: conResultado[0]?.resultado ?? null,
    ultimaEjecucion: ultima,
    suiteVerde: !!(ultima && !ultima.errorCarga && ultima.total > 0 && ultima.fallidas === 0),
    ...(prueba ? Object.fromEntries(Object.entries(prueba).map(([k, v]) => [`p_${k}`, v])) : {}),
  });
}

filas.sort((a, b) => a.id.localeCompare(b.id));
fs.writeFileSync(path.join(RAIZ, 'runs', 'analisis-piloto.json'), JSON.stringify(filas, null, 2) + '\n');
const cols = Object.keys(filas.reduce((acc, f) => Object.assign(acc, f), {})).filter((c) => c !== 'ultimaEjecucion' && c !== 'primeraEjecucion');
const csv = [cols.join(','), ...filas.map((f) => cols.map((c) => JSON.stringify(f[c] ?? '')).join(','))].join('\n');
fs.writeFileSync(path.join(RAIZ, 'runs', 'analisis-piloto.csv'), csv + '\n');
console.log(`${filas.length} corridas analizadas`);
for (const f of filas)
  console.log(
    [f.id.padEnd(22), f.version, f.duracion_s + 's', 'llam=' + f.llamadas, 'mcp=' + f.llamadasMcp, 'ejec=' + f.ejecucionesPruebas,
      'ult=' + (f.ultimaEjecucion ? `${f.ultimaEjecucion.pasadas}/${f.ultimaEjecucion.total}${f.ultimaEjecucion.errorCarga ? ' ERR' : ''}` : '-'),
      'verde=' + f.suiteVerde, 'prueba=' + f.pruebaEscrita, 'casos=' + (f.p_casos ?? '-'), 'exp=' + (f.p_expects ?? '-'),
      'exist=' + (f.p_existencia ?? '-'), 'rol=' + (f.p_porRol ?? '-'), 'css=' + (f.p_css ?? '-'), 'prod=' + f.codigoProductivo, 'tokIn=' + f.tokensEntrada].join(' '),
  );
