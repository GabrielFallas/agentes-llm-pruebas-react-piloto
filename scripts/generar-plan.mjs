// Genera el orden aleatorio (con semilla registrada) de las 48 corridas.
// Cada modelo recibe su propia lista de 16 corridas barajada; el plan completo queda en runs/plan.json.
import path from 'node:path';
import fs from 'node:fs';
import { config, RAIZ_ARNES, prng, barajar, escribirJson, idCorrida } from './lib.mjs';

const aleatorio = prng(config.semilla);
const plan = { semilla: config.semilla, generado: new Date().toISOString(), modelos: {} };

for (const modelo of config.modelos) {
  const celdas = [];
  for (const tarea of Object.keys(config.tareas)) {
    for (const conf of Object.keys(config.configuraciones)) {
      celdas.push({ id: idCorrida(modelo.id, tarea, conf), modelo: modelo.id, tarea, conf });
    }
  }
  plan.modelos[modelo.id] = barajar(celdas, aleatorio);
}

const destino = path.join(RAIZ_ARNES, 'runs', 'plan.json');
if (fs.existsSync(destino)) {
  console.error('runs/plan.json ya existe; no se sobrescribe para conservar la semilla y el orden registrados.');
  process.exit(1);
}
escribirJson(destino, plan);
const total = Object.values(plan.modelos).reduce((n, l) => n + l.length, 0);
console.log(`Plan escrito en ${destino}: ${total} corridas, semilla ${config.semilla}.`);
