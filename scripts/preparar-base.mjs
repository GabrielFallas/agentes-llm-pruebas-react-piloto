// Prepara la copia base aislada del sistema bajo prueba y el corpus de RAG.
//
//  1. Actualiza `origin/dev` (solo fetch: no toca el árbol de trabajo del repositorio original).
//  2. Exporta esa versión a <raizTrabajo>/base/repo con `git archive` (queda registrado el SHA).
//  3. Construye el corpus de RAG (documentación, código, pruebas de módulos no objetivo y
//     requisitos MF del resto del sistema) ANTES de retirar nada.
//  4. Retira del directorio de trabajo: archivos de instrucciones para agentes, `docs/`,
//     las pruebas de los módulos objetivo (no existen en ningún lado) y todas las demás pruebas
//     (solo disponibles vía RAG).
//
// Uso: node scripts/preparar-base.mjs [--force] [--instalar]
import fs from 'node:fs';
import path from 'node:path';
import {
  config, RAIZ_ARNES, dirBase, dirRepoBase, dirCorpus, git, ejecutar, ejecutarCmd,
  escribirJson, argumentos,
} from './lib.mjs';

const args = argumentos();
const repoBase = dirRepoBase();
const corpus = dirCorpus();

if (fs.existsSync(dirBase())) {
  if (!args.force) {
    console.error(`${dirBase()} ya existe. Usa --force para reconstruirlo (borra la base y los índices).`);
    process.exit(1);
  }
  fs.rmSync(dirBase(), { recursive: true, force: true });
}
fs.mkdirSync(repoBase, { recursive: true });
fs.mkdirSync(corpus, { recursive: true });

// 1 y 2. Última versión de la rama de desarrollo.
// Si ya existe un manifiesto (o se pasa --sha) se reconstruye exactamente ese commit: la base debe
// coincidir con las imágenes ya construidas aunque `origin/dev` haya avanzado.
const rutaManifiesto = path.join(RAIZ_ARNES, 'runs', 'base-manifiesto.json');
const shaFijo = typeof args.sha === 'string'
  ? args.sha
  : fs.existsSync(rutaManifiesto) ? JSON.parse(fs.readFileSync(rutaManifiesto, 'utf8')).sha : null;
ejecutar('git', ['-C', config.repositorio, 'fetch', config.remoto, config.ramaBase]);
const ref = shaFijo ?? `${config.remoto}/${config.ramaBase}`;
const sha = git('rev-parse', ref);
const fechaCommit = git('log', '-1', '--format=%cI', ref);
console.log(`Versión base: ${ref} @ ${sha} (${fechaCommit})`);

const tar = path.join(dirBase(), 'base.tar');
ejecutar('git', ['-C', config.repositorio, 'archive', '--format=tar', '-o', tar, ref]);
// Rutas relativas: el `tar` de GNU interpreta «C:» como un host remoto.
ejecutar('tar', ['-xf', '../base.tar'], { cwd: repoBase });
fs.rmSync(tar);

// Utilidades de recorrido.
function recorrer(dir, filtro = () => true, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) recorrer(p, filtro, acc);
    else if (filtro(p)) acc.push(p);
  }
  return acc;
}
const rel = (p) => path.relative(repoBase, p).split(path.sep).join('/');
const aRegex = (glob) =>
  new RegExp('^' + glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*') + '$');
const patronesObjetivo = config.exclusiones.pruebasObjetivo.map(aRegex);
const esPrueba = (r) => /\.(test|spec)\.(ts|tsx)$/.test(r);
const e2eObjetivo = new Set(config.exclusiones.pruebasE2EObjetivo);

// Clasificación de pruebas.
const todasPruebas = recorrer(repoBase, (p) => esPrueba(rel(p)));
const pruebasObjetivo = [];
const pruebasOtras = [];
for (const p of todasPruebas) {
  const r = rel(p);
  const esObjetivoPatron = patronesObjetivo.some((re) => re.test(r));
  const esObjetivoE2E = e2eObjetivo.has(r);
  (esObjetivoPatron || esObjetivoE2E ? pruebasObjetivo : pruebasOtras).push(r);
}

// 3. Corpus.
function aCorpus(relDestino, contenido) {
  const destino = path.join(corpus, relDestino);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, contenido);
}
let nDocs = 0, nCodigo = 0, nPruebas = 0, nIssues = 0;

for (const p of recorrer(path.join(repoBase, 'docs'), (f) => f.endsWith('.md'))) {
  aCorpus(`docs/${rel(p)}`, fs.readFileSync(p, 'utf8'));
  nDocs++;
}
const rutasCodigo = recorrer(repoBase, (p) => {
  const r = rel(p);
  return /^(frontend|backend)\/src\//.test(r) && /\.(ts|tsx)$/.test(r) && !esPrueba(r);
});
for (const p of rutasCodigo) {
  aCorpus(`codigo/${rel(p)}`, fs.readFileSync(p, 'utf8'));
  nCodigo++;
}
for (const r of pruebasOtras) {
  aCorpus(`pruebas/${r}`, fs.readFileSync(path.join(repoBase, r), 'utf8'));
  nPruebas++;
}

// Requisitos del resto del sistema: issues MF de tipo bug o funcionalidad, sin las fuentes de las
// tareas y sin los casos de prueba ni las ejecuciones (contienen oráculos de los módulos objetivo).
const fuentes = new Set(Object.values(config.exclusiones.fuentesDeRequisitos).flat());
const gh = ejecutar('gh', [
  'issue', 'list', '--repo', 'los4gatos/mesafacil2026', '--state', 'all', '--limit', '2000',
  '--json', 'number,title,body,labels',
]);
for (const i of JSON.parse(gh.stdout)) {
  const m = /^(MF-\d+)\b/.exec(i.title);
  if (!m || fuentes.has(m[1])) continue;
  const etiquetas = i.labels.map((l) => l.name);
  if (!etiquetas.some((l) => l === 'tipo: bug' || l === 'tipo: funcionalidad')) continue;
  aCorpus(`requisitos/${m[1]}.md`, `# ${i.title}\n\n${i.body ?? ''}\n`);
  nIssues++;
}

// 4. Retiros del directorio de trabajo.
for (const nombre of [...config.exclusiones.archivosDelAgente, ...config.exclusiones.directoriosRetirados]) {
  fs.rmSync(path.join(repoBase, nombre), { recursive: true, force: true });
}
for (const r of [...pruebasObjetivo, ...pruebasOtras]) fs.rmSync(path.join(repoBase, r), { force: true });

const manifiesto = {
  generado: new Date().toISOString(),
  ref, sha, fechaCommit,
  corpus: { docs: nDocs, codigo: nCodigo, pruebas: nPruebas, requisitos: nIssues },
  retiradas: {
    agente: config.exclusiones.archivosDelAgente,
    directorios: config.exclusiones.directoriosRetirados,
    pruebasObjetivo,
    pruebasRestantes: pruebasOtras.length,
  },
};
escribirJson(path.join(RAIZ_ARNES, 'runs', 'base-manifiesto.json'), manifiesto);
console.log(JSON.stringify(manifiesto.corpus), `| pruebas objetivo retiradas: ${pruebasObjetivo.length}`);

if (args.instalar) {
  console.log('Instalando dependencias (npm ci) y generando el cliente de Prisma...');
  ejecutarCmd('npm ci', { cwd: repoBase, stdio: 'inherit' });
  ejecutarCmd('npm run db:generate', { cwd: repoBase, stdio: 'inherit' });
}
console.log('Base lista en', repoBase);
