// Evalúa una corrida v3 cuyo agente se interrumpió por un error del arnés (sin re-ejecutar el agente).
// Reconstruye el archivo de prueba final desde la última llamada write_file de la traza, lo coloca en un
// contenedor nuevo con la misma imagen y base, y aplica el evaluador estándar (evaluar de corrida-v3.mjs).
// La traza hasta el fallo se conserva; las métricas del agente se toman del registro «fin» de la traza.
// Uso: MODELO_V3=gemma12b node scripts/evaluar-recuperada-v3.mjs --id gemma12b-T3-C2-R3
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config, ejecutar, escribirJson, leerJson, dormir, argumentos, dirRunsV3 } from './lib.mjs';
import { evaluar } from './corrida-v3.mjs';

const docker = (args, opc = {}) => ejecutar('docker', args, opc);
const IMAGEN = 'mf-agente-v3:6cfe042';
const id = argumentos().id;
const salida = path.join(dirRunsV3(), id);
const registro = leerJson(path.join(salida, 'registro.json'));
if (!registro.errorEntorno) throw new Error('la corrida no tiene error de arnés registrado');
if (fs.existsSync(path.join(salida, 'evaluacion.json'))) throw new Error('ya evaluada');
const tarea = config.tareas[registro.tarea];

const traza = fs.readFileSync(path.join(salida, 'traza.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
let ultima = null;
for (const e of traza) if (e.tipo === 'modelo') for (const c of e.llamadas ?? []) if (c.function?.name === 'write_file') {
  const a = typeof c.function.arguments === 'string' ? JSON.parse(c.function.arguments) : c.function.arguments;
  if (a.path === tarea.archivoPrueba) ultima = { turno: e.turno, contenido: a.content };
}
if (!ultima) throw new Error('la traza no contiene escritura del archivo de prueba');
const fin = traza.find((e) => e.tipo === 'fin');
escribirJson(path.join(salida, 'metricas-traza.json'), fin.metricas);
fs.mkdirSync(path.join(salida, 'artefactos', path.dirname(tarea.archivoPrueba)), { recursive: true });
const local = path.join(salida, 'artefactos', tarea.archivoPrueba);
fs.writeFileSync(local, ultima.contenido);

const nombre = `mf3-${id.toLowerCase()}-eval`;
const cDb = `${nombre}-db`, cAg = `${nombre}-agente`, red = nombre;
const limpiar = () => {
  for (const c of [cAg, cDb]) docker(['rm', '-f', c], { permitirFallo: true });
  docker(['network', 'rm', red], { permitirFallo: true });
};
limpiar();
const bd = config.baseDatos;
try {
  docker(['network', 'create', '--internal', red]);
  docker(['run', '-d', '--name', cDb, '--network', red, '--network-alias', 'db',
    '-e', `POSTGRES_USER=${bd.usuario}`, '-e', `POSTGRES_PASSWORD=${bd.clave}`, '-e', 'POSTGRES_DB=mesafacil', config.imagenPostgres]);
  for (let i = 0; ; i++) {
    if (docker(['exec', cDb, 'pg_isready', '-U', bd.usuario], { permitirFallo: true }).status === 0) break;
    if (i > 40) throw new Error('PostgreSQL no respondió');
    await dormir(1000);
  }
  await dormir(1500);
  docker(['run', '-d', '--name', cAg, '--network', red, '--cpus', '4', '--memory', '5g', '--shm-size', '1g',
    '-e', `DATABASE_URL=postgresql://${bd.usuario}:${bd.clave}@db:5432/mesafacil?schema=public`,
    '-e', `JWT_SECRET=<redactado>'base64')}`, '-e', `JWT_REFRESH_SECRET=<redactado>'base64')}`,
    '-e', `SEED_PASSWORD=<redactado>'base64url')}`, '-e', 'TZ=America/Costa_Rica', IMAGEN]);
  const prep = docker(['exec', '-w', '/work', cAg, 'bash', '-lc', '/opt/arnes/preparar.sh'], { permitirFallo: true });
  if (!/listo/.test((prep.stdout ?? '') + (prep.stderr ?? ''))) throw new Error('preparar.sh falló');
  docker(['exec', cAg, 'mkdir', '-p', `/work/${path.posix.dirname(tarea.archivoPrueba)}`]);
  docker(['cp', local, `${cAg}:/work/${tarea.archivoPrueba}`]);

  console.log(`[${id}] evaluación de la suite recuperada (turno ${ultima.turno})`);
  const t1 = Date.now();
  const ev = await evaluar(cAg, registro.tarea, salida);
  ev.duracion_s = Math.round((Date.now() - t1) / 1000);
  ev.suiteRecuperada = { deTraza: true, turno: ultima.turno, motivo: 'el agente se interrumpió por un error del arnés (spawn ENAMETOOLONG)' };
  escribirJson(path.join(salida, 'evaluacion.json'), ev);
  escribirJson(path.join(salida, 'registro.json'), {
    ...registro,
    duracionAgente_s: Math.round(fin.metricas.duracionMs / 1000),
    terminadoPor: 'error-arnes',
    archivosCambiados: [tarea.archivoPrueba],
    codigoProductivoModificado: [],
    evaluacionRecuperada: new Date().toISOString(),
  });
  console.log(`[${id}] suite ${ev.base ? `${ev.base.pasadas}/${ev.base.total}` : 'ausente'}; ejecutable ${ev.ejecutable}; estable ${ev.estabilidad?.identicas}; eval ${ev.duracion_s}s`);
} finally {
  limpiar();
}
