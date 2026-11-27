// RAG local: fragmentación del corpus, embeddings y recuperación por similitud coseno.
// Los embeddings se calculan con un modelo local (sin llamadas a un servicio externo tras la
// primera descarga del modelo).
import fs from 'node:fs';
import path from 'node:path';
import { config, dirCorpus, dirIndice } from './lib.mjs';

let extractor;
async function cargarExtractor() {
  if (extractor) return extractor;
  const { pipeline } = await import('@huggingface/transformers');
  extractor = await pipeline('feature-extraction', config.rag.modeloEmbeddings);
  return extractor;
}

async function incrustar(textos) {
  const ext = await cargarExtractor();
  const salida = await ext(textos, { pooling: 'mean', normalize: true });
  const dim = salida.dims[1];
  const datos = salida.data; // Float32Array aplanado
  return textos.map((_, i) => datos.slice(i * dim, (i + 1) * dim));
}

function fragmentar(texto) {
  const { tamanoFragmento: tam, solape } = config.rag;
  const lineas = texto.split('\n');
  const fragmentos = [];
  let actual = [];
  let largo = 0;
  let inicio = 1;
  lineas.forEach((linea, idx) => {
    actual.push(linea);
    largo += linea.length + 1;
    if (largo >= tam) {
      fragmentos.push({ texto: actual.join('\n'), desde: inicio, hasta: idx + 1 });
      // Conserva las últimas líneas que sumen aproximadamente el solape.
      let acum = 0;
      const resto = [];
      for (let k = actual.length - 1; k >= 0 && acum < solape; k--) {
        resto.unshift(actual[k]);
        acum += actual[k].length + 1;
      }
      actual = resto;
      largo = acum;
      inicio = idx + 2 - resto.length;
    }
  });
  if (actual.join('\n').trim()) fragmentos.push({ texto: actual.join('\n'), desde: inicio, hasta: lineas.length });
  return fragmentos;
}

function listarCorpus(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listarCorpus(p, acc);
    else acc.push(p);
  }
  return acc;
}

export async function indexar() {
  const raiz = dirCorpus();
  const meta = [];
  for (const archivo of listarCorpus(raiz)) {
    const fuente = path.relative(raiz, archivo).split(path.sep).join('/');
    for (const f of fragmentar(fs.readFileSync(archivo, 'utf8'))) {
      if (f.texto.trim().length < 40) continue;
      meta.push({ fuente, desde: f.desde, hasta: f.hasta, texto: f.texto });
    }
  }
  console.log(`Fragmentos a indexar: ${meta.length}`);
  const lote = 32;
  const vectores = [];
  for (let i = 0; i < meta.length; i += lote) {
    const parte = await incrustar(meta.slice(i, i + lote).map((m) => m.texto.slice(0, 2000)));
    vectores.push(...parte);
    if ((i / lote) % 20 === 0) console.log(`  ${Math.min(i + lote, meta.length)}/${meta.length}`);
  }
  const dim = vectores[0].length;
  const plano = new Float32Array(vectores.length * dim);
  vectores.forEach((v, i) => plano.set(v, i * dim));
  fs.mkdirSync(dirIndice(), { recursive: true });
  fs.writeFileSync(path.join(dirIndice(), 'vectores.bin'), Buffer.from(plano.buffer));
  fs.writeFileSync(
    path.join(dirIndice(), 'meta.json'),
    JSON.stringify({ modelo: config.rag.modeloEmbeddings, dim, n: meta.length, fragmentos: meta }),
  );
  console.log(`Índice escrito en ${dirIndice()} (${meta.length} fragmentos, dim ${dim}).`);
}

let cache;
function cargarIndice() {
  if (cache) return cache;
  const meta = JSON.parse(fs.readFileSync(path.join(dirIndice(), 'meta.json'), 'utf8'));
  const buf = fs.readFileSync(path.join(dirIndice(), 'vectores.bin'));
  const vectores = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  cache = { meta, vectores };
  return cache;
}

// Devuelve los k fragmentos más similares a la consulta, con su puntuación.
export async function recuperar(consulta, k = config.rag.fragmentos) {
  const { meta, vectores } = cargarIndice();
  const [q] = await incrustar([consulta]);
  const { dim, n, fragmentos } = meta;
  const puntajes = new Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    const base = i * dim;
    for (let d = 0; d < dim; d++) s += q[d] * vectores[base + d];
    puntajes[i] = { i, puntaje: s };
  }
  puntajes.sort((a, b) => b.puntaje - a.puntaje);
  return puntajes.slice(0, k).map(({ i, puntaje }, rango) => ({
    rango: rango + 1,
    idFragmento: `F${i}`,
    puntaje: Number(puntaje.toFixed(4)),
    fuente: fragmentos[i].fuente,
    lineas: `${fragmentos[i].desde}-${fragmentos[i].hasta}`,
    texto: fragmentos[i].texto,
  }));
}

// Recuperación estratificada (v4): cupo por tipo de fuente (carpeta de primer nivel del corpus) y un solo
// fragmento por archivo, para que el contexto no quede dominado por un único tipo (en v3 los 90 fragmentos
// recuperados fueron requisitos de otros módulos). `cupos` p. ej. { codigo: 2, pruebas: 2, docs: 1 }.
// Con la misma suma de cupos que `fragmentos` el costo de contexto es comparable al de v3.
export async function recuperarEstratificado(consulta, cupos = config.rag.cupos) {
  const { meta, vectores } = cargarIndice();
  const [q] = await incrustar([consulta]);
  const { dim, n, fragmentos } = meta;
  const todos = new Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    const base = i * dim;
    for (let d = 0; d < dim; d++) s += q[d] * vectores[base + d];
    todos[i] = { i, puntaje: s };
  }
  todos.sort((a, b) => b.puntaje - a.puntaje);
  const elegidos = [];
  for (const [tipo, cupo] of Object.entries(cupos)) {
    const vistos = new Set();
    for (const { i, puntaje } of todos) {
      if (vistos.size >= cupo) break;
      const f = fragmentos[i];
      if (f.fuente.split('/')[0] !== tipo || vistos.has(f.fuente)) continue;
      vistos.add(f.fuente);
      elegidos.push({ i, puntaje, tipo });
    }
  }
  elegidos.sort((a, b) => b.puntaje - a.puntaje);
  return elegidos.map(({ i, puntaje, tipo }, rango) => ({
    rango: rango + 1,
    idFragmento: `F${i}`,
    tipo,
    puntaje: Number(puntaje.toFixed(4)),
    fuente: fragmentos[i].fuente,
    lineas: `${fragmentos[i].desde}-${fragmentos[i].hasta}`,
    texto: fragmentos[i].texto,
  }));
}

// --- Recuperación híbrida (v4): similitud semántica + BM25 léxico, fusionadas con RRF por tipo de fuente. ---
// Motivo: all-MiniLM-L6-v2 es un modelo en inglés; con una consulta en español y código con identificadores
// en inglés la similitud semántica sola devolvió fragmentos irrelevantes (p. ej. password.ts para toda tarea).
// Los textos de la interfaz (en español) aparecen literalmente en código, pruebas y documentación de QA,
// de modo que la coincidencia léxica aporta la señal que falta. No requiere descargar ningún modelo.
const PARADAS = new Set('para como los las del que con por una uno unos unas sus esta este esto son sin entre sobre desde hasta pero cada tras cuando donde debe deben puede pueden tiene tienen ser hay muy mas the and for with from that this are not nbsp'.split(' '));
const normalizar = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function tokenizar(s) {
  return normalizar(s).split(/[^a-z0-9]+/).filter((t) => t.length >= 3 && !PARADAS.has(t));
}
let bm25cache;
function indiceBm25() {
  if (bm25cache) return bm25cache;
  const { meta } = cargarIndice();
  const docs = meta.fragmentos.map((f) => tokenizar(f.texto));
  const df = new Map();
  let total = 0;
  for (const d of docs) { total += d.length; for (const t of new Set(d)) df.set(t, (df.get(t) ?? 0) + 1); }
  bm25cache = { docs, df, prom: total / docs.length, tf: docs.map((d) => { const m = new Map(); for (const t of d) m.set(t, (m.get(t) ?? 0) + 1); return m; }) };
  return bm25cache;
}
function puntuarBm25(consulta) {
  const { docs, df, prom, tf } = indiceBm25();
  const N = docs.length, k1 = 1.2, b = 0.75;
  const qs = [...new Set(tokenizar(consulta))].filter((t) => df.has(t));
  return docs.map((d, i) => {
    let s = 0;
    for (const t of qs) {
      const f = tf[i].get(t); if (!f) continue;
      const idf = Math.log(1 + (N - df.get(t) + 0.5) / (df.get(t) + 0.5));
      s += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.length / prom));
    }
    return s;
  });
}
export async function recuperarHibrido(consulta, cupos = config.rag.cupos) {
  const { meta, vectores } = cargarIndice();
  const [q] = await incrustar([consulta]);
  const { dim, n, fragmentos } = meta;
  const sem = new Array(n);
  for (let i = 0; i < n; i++) { let s = 0; const base = i * dim; for (let d = 0; d < dim; d++) s += q[d] * vectores[base + d]; sem[i] = s; }
  const lex = puntuarBm25(consulta);
  const rango = (vals) => { const o = vals.map((v, i) => [v, i]).sort((x, y) => y[0] - x[0]); const r = new Array(n); o.forEach(([, i], k) => (r[i] = k + 1)); return r; };
  const rs = rango(sem), rl = rango(lex);
  const rrf = (i) => 1 / (60 + rs[i]) + 1 / (60 + rl[i]);
  const orden = [...Array(n).keys()].sort((x, y) => rrf(y) - rrf(x));
  const elegidos = [];
  for (const [tipo, cupo] of Object.entries(cupos)) {
    const vistos = new Set();
    for (const i of orden) {
      if (vistos.size >= cupo) break;
      const f = fragmentos[i];
      if (f.fuente.split('/')[0] !== tipo || vistos.has(f.fuente)) continue;
      vistos.add(f.fuente);
      elegidos.push({ i, tipo, rrf: rrf(i) });
    }
  }
  elegidos.sort((a, b) => b.rrf - a.rrf);
  return elegidos.map(({ i, tipo, rrf: p }, k) => ({
    rango: k + 1, idFragmento: `F${i}`, tipo, puntaje: Number(p.toFixed(5)),
    semantico: Number(sem[i].toFixed(4)), bm25: Number(lex[i].toFixed(3)),
    fuente: fragmentos[i].fuente, lineas: `${fragmentos[i].desde}-${fragmentos[i].hasta}`, texto: fragmentos[i].texto,
  }));
}
