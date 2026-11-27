// Verifica que el equipo esté listo para lanzar las 48 corridas.
// Sale con código 1 si falla algo obligatorio. Nunca imprime el valor del token.
//
// Uso: node scripts/verificar-entorno.mjs [--en-seco]
//   --en-seco  el token deja de ser obligatorio (las corridas en seco no invocan al agente)
import fs from 'node:fs';
import path from 'node:path';
import {
  config, RAIZ_ARNES, dirBase, dirIndice, ejecutar, ejecutarCmd, leerJson, argumentos, esPrincipal,
} from './lib.mjs';

const GB = 1024 ** 3;
const AGENTES_PARALELOS = 1; // una sola GPU: un agente a la vez
const MEM_POR_AGENTE_GB = 4;
const CPU_POR_AGENTE = 2;
const MIN_DOCKER_GB = 12;
const MIN_DISCO_GB = 20;

export function verificarEntorno({ enSeco = false } = {}) {
  const filas = []; // { ok: true|false|'aviso', texto, obligatorio }
  const marca = (ok, texto, obligatorio = true) => filas.push({ ok, texto, obligatorio });
  const intentar = (fn, texto) => {
    try {
      fn();
    } catch (e) {
      marca(false, `${texto}: ${String(e.message).split('\n')[0]}`);
    }
  };

  // Docker: motor Linux, memoria y CPU para 3 agentes en paralelo.
  let info = null;
  intentar(() => {
    const r = ejecutar('docker', ['info', '--format', '{{json .}}'], { permitirFallo: true });
    if (r.status !== 0) throw new Error('Docker no responde (¿Docker Desktop está iniciado?)');
    info = JSON.parse(r.stdout);
    marca(info.OSType === 'linux', `Motor de Docker: ${info.OSType} (${info.ServerVersion})${info.OSType === 'linux' ? '' : ' — cambia a contenedores Linux'}`);
    const memGb = info.MemTotal / GB;
    marca(memGb >= MIN_DOCKER_GB, `Memoria disponible para Docker/WSL: ${memGb.toFixed(1)} GB (mínimo ${MIN_DOCKER_GB} GB)`);
    const necesaria = AGENTES_PARALELOS * MEM_POR_AGENTE_GB;
    marca(
      memGb >= necesaria + 2 ? true : memGb >= necesaria ? 'aviso' : false,
      `Paralelismo: ${AGENTES_PARALELOS} agentes × ${MEM_POR_AGENTE_GB} GB = ${necesaria} GB` +
        (memGb >= necesaria + 2 ? ' (con holgura para db/proxy)' : memGb >= necesaria ? ' (justo: poca holgura para db/proxy; sube `memory` en .wslconfig)' : ' (insuficiente: sube `memory` en %USERPROFILE%\.wslconfig y reinicia WSL)'),
      memGb < necesaria,
    );
    const cpuNec = AGENTES_PARALELOS * CPU_POR_AGENTE;
    marca(info.NCPU >= cpuNec, `CPU para Docker/WSL: ${info.NCPU} (necesarias ${cpuNec} para ${AGENTES_PARALELOS} agentes × ${CPU_POR_AGENTE})`);
  }, 'Docker');

  // Imágenes y coincidencia con runs/imagen.json.
  intentar(() => {
    const reg = leerJson(path.join(RAIZ_ARNES, 'runs', 'imagen.json'));
    for (const clave of ['agente', 'proxy']) {
      const { tag, id } = reg[clave];
      const r = ejecutar('docker', ['image', 'inspect', tag, '--format', '{{.Id}}'], { permitirFallo: true });
      if (r.status !== 0) marca(false, `Imagen ${tag} no existe (ejecuta construir-imagen.mjs)`);
      else if (r.stdout.trim() !== id) marca(false, `Imagen ${tag} no coincide con runs/imagen.json (local ${r.stdout.trim().slice(0, 19)}…, registrada ${id.slice(0, 19)}…)`);
      else marca(true, `Imagen ${tag} presente y coincide con runs/imagen.json`);
    }
    const r = ejecutar('docker', ['image', 'inspect', reg.postgres, '--format', '{{.Id}}'], { permitirFallo: true });
    marca(r.status === 0, `Imagen ${reg.postgres} ${r.status === 0 ? 'presente' : 'no está descargada (docker pull)'}`);
  }, 'runs/imagen.json');

  // Plan: 48 corridas, 16 por modelo, sin duplicados.
  intentar(() => {
    const plan = leerJson(path.join(RAIZ_ARNES, 'runs', 'plan.json'));
    const modelos = Object.keys(plan.modelos);
    const total = modelos.reduce((s, m) => s + plan.modelos[m].length, 0);
    const ids = modelos.flatMap((m) => plan.modelos[m].map((c) => c.id));
    const detalle = modelos.map((m) => `${m}=${plan.modelos[m].length}`).join(', ');
    const ok = total === 48 && modelos.length === 3 && modelos.every((m) => plan.modelos[m].length === 16) && new Set(ids).size === 48;
    marca(ok, `runs/plan.json: ${total} corridas (${detalle}), semilla ${plan.semilla}`);
  }, 'runs/plan.json');

  intentar(() => {
    const m = leerJson(path.join(RAIZ_ARNES, 'runs', 'base-manifiesto.json'));
    marca(true, `runs/base-manifiesto.json presente (base ${m.sha.slice(0, 7)})`);
    const img = leerJson(path.join(RAIZ_ARNES, 'runs', 'imagen.json'));
    marca(img.baseSha === m.sha, `Imagen construida sobre la misma base que el manifiesto (${img.baseSha.slice(0, 7)})`);
  }, 'runs/base-manifiesto.json');

  // Índice de RAG (lo usan C2 y C4).
  const indice = dirIndice();
  const hayIndice = fs.existsSync(indice) && fs.readdirSync(indice).length > 0;
  marca(hayIndice, `Índice de RAG en ${indice}${hayIndice ? '' : ' — falta (node scripts/preparar-base.mjs --force y node scripts/rag-indexar.mjs)'}`);

  // Claude Code en el anfitrión.
  intentar(() => {
    const r = ejecutarCmd('claude --version', { permitirFallo: true });
    marca(r.status === 0, `claude: ${r.status === 0 ? r.stdout.trim() : 'no se encuentra en el PATH'}`);
  }, 'claude');

  // Espacio en disco (trabajo, imágenes de estado final y trazas).
  intentar(() => {
    const raiz = fs.existsSync(config.raizTrabajo) ? config.raizTrabajo : RAIZ_ARNES;
    const st = fs.statfsSync(raiz);
    const libre = (st.bavail * st.bsize) / GB;
    marca(libre >= MIN_DISCO_GB, `Espacio libre en ${path.parse(path.resolve(raiz)).root}: ${libre.toFixed(0)} GB (mínimo ${MIN_DISCO_GB} GB)`);
  }, 'Disco');

  // Modelos locales: Ollama debe responder y tener los tres modelos (sin token ni costo).
  const hayOllama = ejecutarCmd(`curl -s -m 5 ${config.ollama.urlAnfitrion}/api/tags`, { permitirFallo: true });
  let tenidos = null;
  try { tenidos = JSON.parse(hayOllama.stdout).models.map((m) => m.name); } catch { /* sin respuesta */ }
  marca(
    tenidos ? true : enSeco ? 'aviso' : false,
    `Ollama en ${config.ollama.urlAnfitrion}: ${tenidos ? 'responde' : 'NO responde (scripts/ollama-iniciar.ps1)'}`,
    !enSeco,
  );
  if (tenidos) {
    for (const m of config.modelos) {
      marca(tenidos.includes(m.cli), `Modelo ${m.cli}: ${tenidos.includes(m.cli) ? 'descargado' : 'falta (ollama pull)'}`, !enSeco);
    }
  }

  return filas;
}

if (esPrincipal(import.meta.url)) {
  const a = argumentos();
  const filas = verificarEntorno({ enSeco: !!a['en-seco'] });
  for (const f of filas) console.log(`${f.ok === true ? '✓' : f.ok === 'aviso' ? '!' : '✗'} ${f.texto}`);
  const fallos = filas.filter((f) => f.ok === false && f.obligatorio);
  console.log(fallos.length ? `\n✗ ${fallos.length} comprobación(es) obligatoria(s) fallida(s).` : '\n✓ Entorno listo.');
  process.exit(fallos.length ? 1 : 0);
}
