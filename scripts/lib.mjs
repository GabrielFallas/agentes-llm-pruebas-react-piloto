// Utilidades comunes del arnés.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const RAIZ_ARNES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const config = JSON.parse(
  fs.readFileSync(path.join(RAIZ_ARNES, 'config', process.env.EXPERIMENTO_CONFIG ?? 'experimento.json'), 'utf8'),
);

export const dirBase = () => path.join(config.raizTrabajo, 'base');
export const dirRepoBase = () => path.join(dirBase(), 'repo');
export const dirCorpus = () => path.join(dirBase(), 'corpus');
export const dirIndice = () => path.join(dirBase(), 'indice');
export const dirTrabajo = (id) => path.join(config.raizTrabajo, 'work', id);
export const dirCorrida = (id) => path.join(RAIZ_ARNES, 'runs', id);

export const idCorrida = (modelo, tarea, conf) => `${modelo}-${tarea}-${conf}`;

// Diseño v3: el modelo se elige con la variable MODELO_V3 (id de config.modelos; por omisión, el primero).
// qwen14b conserva runs-v3/; cualquier otro modelo usa runs-v3-<id>/.
export function modeloV3() {
  const id = process.env.MODELO_V3 ?? config.modelos[0].id;
  const m = config.modelos.find((x) => x.id === id);
  if (!m) throw new Error(`MODELO_V3=${id} no está en config.modelos`);
  return m;
}
// RUNS_V3_DIR (nombre de carpeta dentro del arnés) permite escribir en otra carpeta, p. ej. runs-v4-humo, sin tocar las corridas v3.
export const dirRunsV3 = () => path.join(RAIZ_ARNES, process.env.RUNS_V3_DIR ?? (modeloV3().id === 'qwen14b' ? 'runs-v3' : `runs-v3-${modeloV3().id}`));

export function leerJson(ruta) {
  return JSON.parse(fs.readFileSync(ruta, 'utf8'));
}
export function escribirJson(ruta, datos) {
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  fs.writeFileSync(ruta, JSON.stringify(datos, null, 2) + '\n');
}

// PRNG determinista (mulberry32) para el orden aleatorio con semilla registrada.
export function prng(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function barajar(lista, aleatorio) {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

// Ejecuta un comando sin shell y devuelve su resultado; lanza si falla y `permitirFallo` es falso.
export function ejecutar(cmd, args, opciones = {}) {
  const { permitirFallo = false, ...resto } = opciones;
  const r = spawnSync(cmd, args, { encoding: 'utf8', shell: false, maxBuffer: 512 * 1024 * 1024, ...resto });
  if (r.error) throw r.error;
  if (r.status !== 0 && !permitirFallo) {
    throw new Error(`${cmd} ${args.join(' ')} terminó con ${r.status}\n${r.stderr || r.stdout}`);
  }
  return r;
}

// En Windows `npm`, `npx` y `claude` son .cmd: se invocan mediante cmd.exe.
export function ejecutarCmd(cmdline, opciones = {}) {
  const { permitirFallo = false, ...resto } = opciones;
  const r = spawnSync(cmdline, { encoding: 'utf8', shell: true, maxBuffer: 512 * 1024 * 1024, ...resto });
  if (r.error) throw r.error;
  if (r.status !== 0 && !permitirFallo) {
    throw new Error(`${cmdline} terminó con ${r.status}\n${r.stderr || r.stdout}`);
  }
  return r;
}

export function git(...args) {
  return ejecutar('git', ['-C', config.repositorio, ...args]).stdout.trim();
}

export function dormir(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// Exclusión mutua entre procesos mediante un directorio (mkdir es atómico).
// Los E2E comparten los puertos fijos 3000 y 3001, por lo que solo uno puede correr a la vez.
export async function tomarCandado(nombre, { espera = 15000, tiempoMax = 6 * 3600 * 1000 } = {}) {
  const dir = path.join(config.raizTrabajo, `candado-${nombre}`);
  fs.mkdirSync(config.raizTrabajo, { recursive: true });
  const inicio = Date.now();
  for (;;) {
    try {
      fs.mkdirSync(dir);
      fs.writeFileSync(path.join(dir, 'dueno.txt'), `${process.pid} ${new Date().toISOString()}\n`);
      return () => fs.rmSync(dir, { recursive: true, force: true });
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      try {
        const pid = Number(fs.readFileSync(path.join(dir, 'dueno.txt'), 'utf8').split(' ')[0]);
        if (pid && pid !== process.pid) { try { process.kill(pid, 0); } catch { fs.rmSync(dir, { recursive: true, force: true }); continue; } }
      } catch { /* aún sin dueno.txt */ }
      if (Date.now() - inicio > tiempoMax) throw new Error(`Candado ${nombre} ocupado demasiado tiempo`);
      await dormir(espera);
    }
  }
}

export function argumentos(argv = process.argv.slice(2)) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2);
      const sig = argv[i + 1];
      if (sig === undefined || sig.startsWith('--')) out[k] = true;
      else {
        out[k] = sig;
        i++;
      }
    }
  }
  return out;
}

// Verdadero cuando el módulo se ejecuta directamente (no al importarlo); tolera rutas con espacios.
export const esPrincipal = (url) => url === pathToFileURL(process.argv[1]).href;
