// Ejecuta el plan v3: 12 celdas × réplicas, en orden aleatorio con semilla registrada (por réplica).
// Reanuda: omite corridas con evaluación ya escrita. Un fallo de entorno no detiene al resto.
// Uso: node scripts/ejecutar-v3.mjs [--replicas 1,2] [--solo T1-C1]
import fs from 'node:fs';
import path from 'node:path';
import { config, RAIZ_ARNES, prng, barajar, escribirJson, argumentos, dirRunsV3 } from './lib.mjs';
import { corridaV3, idV3 } from './corrida-v3.mjs';

const a = argumentos();
const replicas = String(a.replicas ?? '1,2,3').split(',').map(Number);
const celdas = Object.entries(config.celdas).flatMap(([t, cs]) => cs.map((c) => ({ tarea: t, conf: c })));
const plan = [];
for (const r of replicas) {
  for (const c of barajar(celdas, prng(config.semilla + r))) plan.push({ ...c, replica: r, id: idV3(c.tarea, c.conf, r) });
}
escribirJson(path.join(dirRunsV3(), `plan-R${replicas.join('-')}.json`), { semilla: config.semilla, generado: new Date().toISOString(), plan });

// --trabajador k/n: este proceso ejecuta solo las corridas en posiciones ≡ k (mod n). Se lanzan n
// procesos: la evaluación (síncrona, sin GPU) de uno se solapa con el agente del otro.
const [k, n] = String(a.trabajador ?? '0/1').split('/').map(Number);
for (const [i, p] of plan.entries()) {
  if (i % n !== k) continue;
  if (a.solo && `${p.tarea}-${p.conf}` !== a.solo) continue;
  if (fs.existsSync(path.join(dirRunsV3(), p.id, 'evaluacion.json'))) {
    console.log(`[${p.id}] ya hecha`);
    continue;
  }
  try {
    await corridaV3({ ...p, force: true });
  } catch (e) {
    console.error(`[${p.id}] ERROR: ${String(e.message).split('\n')[0]}`);
  }
}
console.log('Plan terminado');
