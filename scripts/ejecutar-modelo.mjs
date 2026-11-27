// Ejecuta en secuencia las 16 corridas de un modelo, en el orden aleatorio de runs/plan.json.
// Se lanza una instancia por modelo (tres terminales o sesiones). Reanuda: omite corridas ya hechas.
// Las corridas sin registro real (interrumpidas o con error de entorno) se repiten con force.
//
// Uso: node scripts/ejecutar-modelo.mjs --modelo haiku [--en-seco] [--solo T1-C2]
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ_ARNES, leerJson, dirCorrida, argumentos } from './lib.mjs';
import { ejecutarCorrida } from './ejecutar-corrida.mjs';

const a = argumentos();
const plan = leerJson(path.join(RAIZ_ARNES, 'runs', 'plan.json'));
// --modelo acepta una lista separada por comas: se ejecutan en secuencia (una sola GPU).
const ids = String(a.modelo).split(',');
const desconocido = ids.find((m) => !plan.modelos[m]);
if (desconocido) {
  console.error(`Modelo desconocido: ${desconocido}. Opciones: ${Object.keys(plan.modelos).join(', ')}`);
  process.exit(1);
}
const lista = ids.flatMap((m) => plan.modelos[m]);

for (const celda of lista) {
  if (a.solo && `${celda.tarea}-${celda.conf}` !== a.solo) continue;
  const registroPrevio = path.join(dirCorrida(celda.id), 'registro.json');
  const hecha = fs.existsSync(registroPrevio) && !leerJson(registroPrevio).enSeco;
  if (hecha && !a['en-seco']) {
    console.log(`[${celda.id}] ya ejecutada, se omite`);
    continue;
  }
  try {
    await ejecutarCorrida({ modelo: celda.modelo, tarea: celda.tarea, conf: celda.conf, force: true, enSeco: !!a['en-seco'] });
  } catch (e) {
    // Un fallo de entorno no detiene al resto; queda registrado para revisión y repetición.
    console.error(`[${celda.id}] ERROR: ${e.message}`);
    fs.mkdirSync(dirCorrida(celda.id), { recursive: true });
    fs.writeFileSync(path.join(dirCorrida(celda.id), 'error-entorno.txt'), String(e.stack ?? e));
  }
}
