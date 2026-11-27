// Compuerta de calibración (preregistrada en PREREGISTRO-V4.md). Sin GPU: lee corridas ya evaluadas.
//   node scripts/compuerta-v4.mjs [carpeta]      (por omisión, runs-v4-calib)
// Umbrales (PLAN-RECORRIDA.md, fase 2): >= 6/8 corridas con suite ejecutable y >= 3/8 con al menos una
// prueba aprobada en el sistema original. Si no se cumplen, NO se lanza la corrida principal.
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ_ARNES, argumentos } from './lib.mjs';

const UMBRAL_EJECUTABLE = 6, UMBRAL_APROBADA = 3, N_ESPERADO = 8;
const a = argumentos();
const dir = path.join(RAIZ_ARNES, String(a._ ?? process.argv[2] ?? 'runs-v4-calib'));
const rd = (p) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null);
let n = 0, ejec = 0, aprob = 0;
for (const id of fs.readdirSync(dir)) {
  const ev = rd(path.join(dir, id, 'evaluacion.json'));
  const reg = rd(path.join(dir, id, 'registro.json'));
  if (!ev || !reg) continue;
  n++;
  const e = !!ev.ejecutable, p = (ev.aprobadasBase ?? 0) > 0;
  if (e) ejec++;
  if (p) aprob++;
  console.log(`${id} [${reg.version}/${reg.agente ?? 'agente-min.mjs'}]  ejecutable=${e}  aprobadas=${ev.aprobadasBase ?? 0}`);
}
console.log(`\nCorridas evaluadas: ${n} (esperadas ${N_ESPERADO})`);
console.log(`Suite ejecutable:   ${ejec}/${n}  (umbral ${UMBRAL_EJECUTABLE}/${N_ESPERADO})`);
console.log(`>=1 prueba aprobada: ${aprob}/${n}  (umbral ${UMBRAL_APROBADA}/${N_ESPERADO})`);
const ok = n === N_ESPERADO && ejec >= UMBRAL_EJECUTABLE && aprob >= UMBRAL_APROBADA;
console.log(ok ? '\nCOMPUERTA: SÍ (se puede lanzar la corrida principal)' : '\nCOMPUERTA: NO (no lanzar la corrida principal; ver Fase 4: modelo más capaz)');
process.exit(ok ? 0 : 2);
