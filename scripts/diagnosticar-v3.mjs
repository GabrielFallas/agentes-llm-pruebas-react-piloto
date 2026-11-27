// Clasifica las causas de fallo de las suites finales de componente (T1/T2) de runs-v3.
// Ejecuta cada suite en un contenedor nuevo de la imagen base y agrupa el primer mensaje de error
// de cada prueba fallida. Escribe runs-v3/diagnostico.json.
// Uso: node scripts/diagnosticar-v3.mjs
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ_ARNES, ejecutar, dirRunsV3 } from './lib.mjs';

const DIR = dirRunsV3();
const OBJ = { T1: 'frontend/src/pages/RegisterPage.test.tsx', T2: 'frontend/src/pages/ClientDashboardPage.reservationForm.test.tsx' };
const CLASES = [
  ['rol inexistente o sin nombre accesible', /Unable to find an accessible element with the role/],
  ['texto inventado o distinto al de la interfaz', /Unable to find an element with the text|Unable to find an element by|Unable to find a label with the text/],
  ['varias coincidencias del localizador', /Found multiple elements/],
  ['aserción con valor esperado distinto', /expected .* to (be|equal|have|contain)|AssertionError|toHaveBeenCalled/],
  ['simulación (mock) incorrecta o ausente', /is not a function|Cannot read properties of undefined|vi\.mock|No "\w+" export|is not defined/],
  ['falta de contexto o proveedor (router, auth)', /useNavigate\(\) may be used only|must be used within|useAuth must|outside .*Router/i],
  ['tiempo de espera', /Timed out|timeout/i],
];
const clasificar = (m) => (CLASES.find(([, re]) => re.test(m)) ?? ['otra'])[0];

const resultado = [];
for (const id of fs.readdirSync(DIR)) {
  const r = path.join(DIR, id, 'registro.json');
  if (!fs.existsSync(r)) continue;
  const reg = JSON.parse(fs.readFileSync(r, 'utf8'));
  if (reg.replica === 0 || !OBJ[reg.tarea]) continue;
  const local = path.join(DIR, id, 'artefactos', OBJ[reg.tarea]);
  if (!fs.existsSync(local)) { resultado.push({ id, suite: false }); continue; }
  const rel = OBJ[reg.tarea].replace(/^frontend\//, '');
  const v = ejecutar('docker', ['run', '--rm', '-v', `${local}:/tmp/t.tsx:ro`, 'mf-agente-v3:6cfe042', 'bash', '-c',
    `cp /tmp/t.tsx /work/frontend/${rel} && cd /work/frontend && npx vitest run ${rel} --reporter=json --outputFile=/tmp/r.json >/dev/null 2>&1; cat /tmp/r.json`], { permitirFallo: true });
  try {
    const d = JSON.parse(v.stdout);
    const pruebas = (d.testResults ?? []).flatMap((f) => f.assertionResults ?? []);
    const fallos = pruebas.filter((p) => p.status === 'failed').map((p) => ({ prueba: p.title, causa: clasificar((p.failureMessages ?? []).join('\n')), mensaje: (p.failureMessages?.[0] ?? '').split('\n')[0].slice(0, 200) }));
    const carga = (d.testResults ?? []).filter((f) => !(f.assertionResults ?? []).length).map((f) => (f.message ?? '').split('\n')[0].slice(0, 200));
    resultado.push({ id, suite: true, pruebas: pruebas.length, aprobadas: pruebas.filter((p) => p.status === 'passed').length, fallos, errorCarga: carga });
  } catch {
    resultado.push({ id, suite: true, errorLectura: true });
  }
  console.log(id, resultado.at(-1).aprobadas ?? '-', '/', resultado.at(-1).pruebas ?? '-');
}
const conteo = {};
for (const r of resultado) for (const f of r.fallos ?? []) conteo[f.causa] = (conteo[f.causa] ?? 0) + 1;
fs.writeFileSync(path.join(DIR, 'diagnostico.json'), JSON.stringify({ conteo, resultado }, null, 2) + '\n');
console.log(conteo);
