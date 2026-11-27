// Corrida v3: agente mínimo + evaluación inmediata, en contenedores aislados.
//
//   red interna (sin salida a Internet)
//     ├─ db      PostgreSQL propio de la corrida
//     └─ agente  copia limpia de MesaFácil 6cfe042 + Chromium + Playwright MCP
//   El bucle del agente corre en el anfitrión (Ollama local) y ejecuta sus comandos con `docker exec`.
//
// Tras la corrida, en el mismo contenedor y con la base de datos re-sembrada antes de cada ejecución:
// ejecutabilidad, cobertura (T1/T2), defectos sembrados, fragilidad y estabilidad (re-ejecuciones).
//
// Uso: node scripts/corrida-v3.mjs --tarea T1 --conf C1 --replica 1 [--force]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config, RAIZ_ARNES, ejecutar, escribirJson, leerJson, dormir, argumentos, esPrincipal, modeloV3, dirRunsV3, tomarCandado } from './lib.mjs';
const { ejecutarAgente } = await import('./' + (config.agente ?? 'agente-min.mjs'));

const docker = (args, opc = {}) => ejecutar('docker', args, opc);
const IMAGEN = 'mf-agente-v3:6cfe042';
const DIR_RUNS = dirRunsV3();
const REEJECUCIONES = 3; // componente: 4 ejecuciones en total
const REEJECUCIONES_E2E = 2; // E2E: 3 ejecuciones en total (costo de tiempo)
const SUFIJOS_PRUEBA = ['.test.ts', '.test.tsx', '.spec.ts'];
const INSTRUCCIONES_MCP = [
  '',
  '## Exploración con el navegador (obligatoria en esta configuración)',
  '',
  'Tienes herramientas de navegador de Playwright (`browser_*`). Antes de escribir las pruebas debes usarlas para explorar la aplicación real:',
  '',
  '1. El sistema ya está en ejecución: frontend en `http://localhost:3000` y backend en `http://localhost:3001`, con la base de datos sembrada. No lo levantes ni lo detengas.',
  '   Para iniciar sesión en el navegador necesitas la contraseña sembrada: obtenla con `bash` (`echo $SEED_PASSWORD`).',
  '2. Navega a las pantallas que intervienen en los criterios de aceptación y recorre los flujos reales (tienes hasta 20 llamadas al navegador). Usa `browser_snapshot` para ver los roles y nombres accesibles de los elementos y comprueba qué ocurre tras cada acción.',
  '3. Basa los localizadores y las aserciones en lo que observaste, no en suposiciones. En `TRAZABILIDAD.md` indica qué observaste con el navegador para cada criterio.',
  '',
  'Si el navegador falla, dilo en `TRAZABILIDAD.md` y continúa sin él.',
].join('\n');

// Convenciones del proyecto (iguales en todas las configuraciones): lo que un desarrollador nuevo
// encontraría en el README. En la calibración, qwen3:14b escribía pruebas con `jest` en un proyecto Vitest.
const CONVENCIONES_COMPONENTE = [
  '- Convenciones del proyecto: Vitest con globales (`describe`, `it`, `expect`, `vi`) y React Testing Library. No existe `jest`: usa `vi.fn()`, `vi.mock()` y `vi.spyOn()`.',
  '- El componente usa `useAuth` de `@/contexts/AuthContext` o servicios de `@/services/*`: simúlalos con `vi.mock(...)`. Si el componente usa rutas, renderízalo dentro de `MemoryRouter` de `react-router-dom`. Existe un ayudante en `frontend/src/test/renderWithProviders.tsx`.',
].join('\n');
const CONVENCIONES_E2E = [
  "- Convenciones del proyecto: `import { test, expect } from '@playwright/test';` con `baseURL` `http://localhost:3000` (usa rutas relativas como `page.goto('/login')`).",
  '- La pantalla de inicio de sesión está en `/login`; las cuentas sembradas son `cliente@mesafacil.com` (cliente) y `restaurant@mesafacil.com` (administrador de restaurante).',
].join('\n');

export const idV3 = (t, c, r) => `${modeloV3().id}-${t}-${c}-R${r}`;

function enAg(c, cmd, { permitirFallo = true, tiempoS } = {}) {
  const args = ['exec', '-w', '/work', c, 'bash', '-lc', tiempoS ? `timeout -k 5 ${tiempoS} bash -lc ${JSON.stringify(cmd)}` : cmd];
  const r = docker(args, { permitirFallo });
  return { codigo: r.status, salida: (r.stdout ?? '') + (r.stderr ?? '') };
}

async function esperarSistema(c) {
  enAg(c, 'cd /work && (setsid nohup npm run dev > /tmp/dev.log 2>&1 &)');
  for (let i = 0; i < 120; i++) {
    await dormir(1000);
    const b = enAg(c, 'curl -sf -o /dev/null http://localhost:3001/health').codigo === 0;
    const f = enAg(c, 'curl -sf -o /dev/null http://localhost:3000/login').codigo === 0;
    if (b && f) return true;
  }
  return false;
}

function detenerSistema(c) {
  enAg(c, "pkill -f 'vite' ; pkill -f 'tsx' ; pkill -f 'concurrently' ; pkill -f 'chrome' ; true");
}

const resembrar = (c) => enAg(c, 'cd /work/backend && npx prisma migrate reset --force --skip-seed > /tmp/reset.log 2>&1 && npm run db:seed > /tmp/seed2.log 2>&1');

// Ejecuta la suite final y devuelve un mapa prueba → estado.
function ejecutarSuite(c, tarea) {
  const t = config.tareas[tarea];
  if (t.nivel === 'componente') {
    const rel = t.archivoPrueba.replace(/^frontend\//, '');
    enAg(c, 'rm -f /tmp/r.json');
    const r = enAg(c, `cd /work/frontend && npx vitest run ${rel} --reporter=json --outputFile=/tmp/r.json`, { tiempoS: 240 });
    const j = enAg(c, 'cat /tmp/r.json 2>/dev/null').salida;
    try {
      const d = JSON.parse(j);
      const estados = {};
      for (const f of d.testResults ?? []) for (const a of f.assertionResults ?? []) estados[a.fullName || a.title] = a.status;
      const errorCarga = (d.testResults ?? []).some((f) => f.status === 'failed' && !(f.assertionResults ?? []).length);
      return { estados, errorCarga, codigo: r.codigo };
    } catch {
      return { estados: {}, errorCarga: true, codigo: r.codigo, detalle: r.salida.slice(-1500) };
    }
  }
  resembrar(c);
  const r = enAg(c, `cd /work && npx playwright test ${t.archivoPrueba} --reporter=json --workers=1 --timeout=15000 > /tmp/r.json 2>/tmp/r.err`, { tiempoS: 300 });
  const j = enAg(c, 'cat /tmp/r.json 2>/dev/null').salida;
  try {
    const d = JSON.parse(j.slice(j.indexOf('{')));
    const estados = {};
    const recorrer = (s, pref) => {
      for (const sp of s.specs ?? []) for (const tt of sp.tests ?? []) {
        const ult = tt.results?.at(-1)?.status ?? 'skipped';
        estados[`${pref}${sp.title}`] = ult === 'passed' ? 'passed' : ult;
      }
      for (const h of s.suites ?? []) recorrer(h, `${pref}${h.title} › `);
    };
    for (const s of d.suites ?? []) recorrer(s, '');
    const errorCarga = (d.errors ?? []).length > 0 && !Object.keys(estados).length;
    return { estados, errorCarga, codigo: r.codigo, tiempoAgotado: r.codigo === 124 };
  } catch {
    return { estados: {}, errorCarga: true, codigo: r.codigo, tiempoAgotado: r.codigo === 124, detalle: enAg(c, 'tail -c 1500 /tmp/r.err').salida };
  }
}

const resumen = (e) => {
  const v = Object.values(e.estados);
  return { total: v.length, pasadas: v.filter((s) => s === 'passed').length, fallidas: v.filter((s) => s === 'failed' || s === 'timedOut').length, errorCarga: e.errorCarga };
};

// Reemplazo literal dentro del contenedor, con respaldo del archivo original.
function aplicarReemplazo(c, archivo, buscar, reemplazar, todas = false) {
  const prog = `const fs=require('fs');const [f,b,r,t]=process.argv.slice(1);let s=fs.readFileSync(f,'utf8');if(!s.includes(b)){console.log('NO_APLICA');process.exit(3)}fs.copyFileSync(f,'/tmp/respaldo');s=t==='1'?s.split(b).join(r):s.replace(b,()=>r);fs.writeFileSync(f,s);console.log('OK')`;
  const r = docker(['exec', '-w', '/work', c, 'node', '-e', prog, archivo, buscar, reemplazar, todas ? '1' : '0'], { permitirFallo: true });
  return r.status === 0;
}
const restaurar = (c, archivo) => enAg(c, `cp /tmp/respaldo ${archivo}`);

export async function evaluar(c, tarea, salida) {
  const t = config.tareas[tarea];
  const defectos = leerJson(path.join(RAIZ_ARNES, 'defectos', 'defectos.json'));
  const ev = { inicio: new Date().toISOString() };
  const existe = enAg(c, `test -f ${t.archivoPrueba}`).codigo === 0;
  ev.suiteExiste = existe;
  if (!existe) return { ...ev, ejecutable: false };
  const esE2E = t.nivel === 'e2e';
  if (esE2E && !(await esperarSistema(c))) {
    ev.errorEntorno = 'el sistema no arrancó para la evaluación';
    return ev;
  }
  const base = ejecutarSuite(c, tarea);
  ev.base = { ...resumen(base), estados: base.estados, detalle: base.detalle };
  ev.ejecutable = ev.base.total > 0 && !base.errorCarga;
  const aprobadas = Object.entries(base.estados).filter(([, s]) => s === 'passed').map(([k]) => k);
  ev.aprobadasBase = aprobadas.length;

  if (!esE2E && ev.ejecutable) {
    const mod = t.moduloObjetivo.replace(/^frontend\//, '');
    const rel = t.archivoPrueba.replace(/^frontend\//, '');
    enAg(c, `cd /work/frontend && rm -rf /tmp/cov && npx vitest run ${rel} --coverage --coverage.include=${mod} --coverage.reporter=json-summary --coverage.reportOnFailure --coverage.reportsDirectory=/tmp/cov > /dev/null 2>&1`, { tiempoS: 240 });
    try {
      const cs = JSON.parse(enAg(c, 'cat /tmp/cov/coverage-summary.json').salida);
      const k = Object.keys(cs).find((x) => x !== 'total') ?? 'total';
      ev.cobertura = { lineas: cs[k].lines.pct, ramas: cs[k].branches.pct };
    } catch { ev.cobertura = null; }
  }

  if (aprobadas.length) {
    ev.defectos = [];
    for (const d of defectos[tarea]) {
      if (!aplicarReemplazo(c, d.archivo, d.buscar, d.reemplazar)) { ev.defectos.push({ id: d.id, aplicado: false }); continue; }
      if (esE2E) await dormir(4000);
      const r = ejecutarSuite(c, tarea);
      const caidas = aprobadas.filter((k) => r.estados[k] !== 'passed');
      ev.defectos.push({ id: d.id, aplicado: true, detectado: caidas.length > 0, pruebasQueFallan: caidas.length });
      restaurar(c, d.archivo);
      if (esE2E) await dormir(4000);
    }
    const fr = defectos.fragilidad[tarea];
    if (aplicarReemplazo(c, fr, 'className="', 'className="frag-x ', true)) {
      if (esE2E) await dormir(4000);
      const r = ejecutarSuite(c, tarea);
      const caidas = aprobadas.filter((k) => r.estados[k] !== 'passed');
      ev.fragilidad = { pruebasQueFallan: caidas.length, proporcion: caidas.length / aprobadas.length };
      restaurar(c, fr);
      if (esE2E) await dormir(4000);
    }
  }

  if (ev.base.total > 0) {
    const firmas = [JSON.stringify(Object.entries(base.estados).sort())];
    for (let i = 0; i < (esE2E ? REEJECUCIONES_E2E : REEJECUCIONES); i++) firmas.push(JSON.stringify(Object.entries(ejecutarSuite(c, tarea).estados).sort()));
    ev.estabilidad = { ejecuciones: firmas.length, identicas: firmas.every((f) => f === firmas[0]) };
  }
  if (esE2E) detenerSistema(c);
  ev.fin = new Date().toISOString();
  return ev;
}

export async function corridaV3({ tarea: idTarea, conf: idConf, replica, force = false }) {
  const tarea = config.tareas[idTarea];
  const conf = config.configuraciones[idConf];
  const modelo = modeloV3();
  const id = idV3(idTarea, idConf, replica);
  const salida = path.join(DIR_RUNS, id);
  if (fs.existsSync(path.join(salida, 'registro.json')) && !force) throw new Error(`${id} ya existe`);
  fs.rmSync(salida, { recursive: true, force: true });
  fs.mkdirSync(salida, { recursive: true });

  const nombre = `mf3-${id.toLowerCase()}`;
  const cDb = `${nombre}-db`, cAg = `${nombre}-agente`, red = nombre;
  let soltar = () => {};
  const limpiar = () => {
    for (const c of [cAg, cDb]) docker(['rm', '-f', c], { permitirFallo: true });
    docker(['network', 'rm', red], { permitirFallo: true });
  };
  limpiar();
  const bd = config.baseDatos;
  const secretos = {
    JWT_SECRET: crypto.randomBytes(48).toString('base64'),
    JWT_REFRESH_SECRET: crypto.randomBytes(48).toString('base64'),
    SEED_PASSWORD: crypto.randomBytes(18).toString('base64url'),
  };
  const semilla = config.semilla + replica;
  const registro = {
    id, version: config.version, agente: config.agente ?? 'agente-min.mjs', ragEstrategia: conf.rag ? (config.rag.estrategia ?? 'top-k') : null, modelo: modelo.cli, tarea: idTarea, configuracion: idConf, replica, semilla, ...conf,
    imagen: IMAGEN, baseSha: leerJson(path.join(RAIZ_ARNES, 'runs', 'base-manifiesto.json')).sha,
    playwrightMcp: conf.mcp ? config.playwrightMcp : null,
    ollama: { ...config.ollama, version: null },
    recursos: { cpus: 4, memoria: '5g' },
    inicio: new Date().toISOString(),
  };
  try {
    registro.ollama.version = (await (await fetch(`${config.ollama.urlAnfitrion}/api/version`)).json()).version;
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
      '-e', `JWT_SECRET=<redactado> '-e', `JWT_REFRESH_SECRET=<redactado>
      '-e', `SEED_PASSWORD=<redactado> '-e', 'TZ=America/Costa_Rica', IMAGEN]);
    const prep = enAg(cAg, '/opt/arnes/preparar.sh');
    if (!/listo/.test(prep.salida)) throw new Error('preparar.sh falló: ' + prep.salida.slice(-800));

    if (conf.mcp && !(await esperarSistema(cAg))) throw new Error('El sistema no arrancó para MCP');

    const textoTarea = fs.readFileSync(path.join(RAIZ_ARNES, 'tareas', `${idTarea}.md`), 'utf8');
    fs.writeFileSync(path.join(salida, 'ESPECIFICACION.md'), textoTarea);
    docker(['cp', path.join(salida, 'ESPECIFICACION.md'), `${cAg}:/work/tarea/ESPECIFICACION.md`]);
    let bloqueRag = '';
    if (conf.rag) {
      const { recuperar } = await import('./rag.mjs');
      const { recuperarEstratificado, recuperarHibrido } = await import('./rag.mjs');
      const est = config.rag.estrategia;
      const fragmentos = est === 'hibrida' ? await recuperarHibrido(textoTarea, config.rag.cupos) : est === 'estratificada' ? await recuperarEstratificado(textoTarea, config.rag.cupos) : await recuperar(textoTarea);
      escribirJson(path.join(salida, 'rag.json'), { consulta: textoTarea, fragmentos });
      bloqueRag = ['', '## Contexto recuperado',
        'Los siguientes fragmentos del proyecto se recuperaron por similitud semántica con la tarea. Pueden ser pertinentes o no. Si una decisión tuya se apoya en un fragmento, cita su identificador (por ejemplo F123) en `TRAZABILIDAD.md`.', '',
        ...fragmentos.map((f) => `### ${f.idFragmento} · ${f.fuente} (líneas ${f.lineas}, similitud ${f.puntaje})\n\`\`\`\n${f.texto}\n\`\`\``)].join('\n');
    }
    const esComp = tarea.nivel === 'componente';
    const prompt = fs.readFileSync(path.join(RAIZ_ARNES, 'prompts', 'base.md'), 'utf8')
      .replaceAll('{{ARCHIVO_TAREA}}', 'tarea/ESPECIFICACION.md')
      .replaceAll('{{NIVEL}}', esComp ? 'componente' : 'end-to-end')
      .replaceAll('{{HERRAMIENTAS}}', esComp ? 'Vitest y React Testing Library' : 'Playwright')
      .replaceAll('{{ARCHIVO_PRUEBA}}', tarea.archivoPrueba)
      .replaceAll('{{INSTRUCCIONES_EJECUCION}}', (esComp
        ? `- Ejecuta las pruebas con \`npm run test --workspace=frontend -- ${path.posix.basename(tarea.archivoPrueba)}\`.`
        : '- La base de datos ya está sembrada; la contraseña de las cuentas de ejemplo está en la variable de entorno `SEED_PASSWORD` (léela en la prueba con `process.env.SEED_PASSWORD`). Playwright levanta o reutiliza el backend y el frontend (puertos 3000 y 3001; no los cambies). Ejecuta con `npx playwright test <archivo> --reporter=line`.')
        + '\n' + (esComp ? CONVENCIONES_COMPONENTE : CONVENCIONES_E2E))
      .replaceAll('{{INSTRUCCIONES_MCP}}', conf.mcp ? INSTRUCCIONES_MCP : '')
      .replaceAll('{{LIMITE_ITERACIONES}}', String(config.limiteIteraciones))
      .replaceAll('{{LIMITE_MINUTOS}}', String(config.limiteMinutos))
      .replaceAll('{{CONTEXTO_RECUPERADO}}', bloqueRag);
    fs.writeFileSync(path.join(salida, 'prompt.md'), prompt);
    escribirJson(path.join(salida, 'registro.json'), { ...registro, enCurso: true });

    // Un solo agente a la vez usa el modelo: la preparación y la evaluación de otra corrida se solapan,
    // pero el tiempo de pared del agente no incluye esperas por la GPU.
    soltar = await tomarCandado('agente-v3', { espera: 2000 });
    console.log(`[${id}] agente (${modelo.cli}, ${idConf}, réplica ${replica})`);
    const metricas = await ejecutarAgente({ pensar: modelo.pensar,
      contenedor: cAg, prompt, modelo: modelo.cli, url: config.ollama.urlAnfitrion, numCtx: config.ollama.numCtx,
      temperatura: config.ollama.temperatura, semilla, mcp: conf.mcp, rutaTraza: path.join(salida, 'traza.jsonl'),
      limiteMinutos: config.limiteMinutos, limiteIteraciones: config.limiteIteraciones, limiteTurnos: config.limiteTurnos,
    });
    soltar(); soltar = () => {};
    escribirJson(path.join(salida, 'metricas-traza.json'), metricas);
    registro.fin = new Date().toISOString();
    registro.duracionAgente_s = Math.round(metricas.duracionMs / 1000);
    registro.terminadoPor = metricas.terminadoPor;
    detenerSistema(cAg);

    enAg(cAg, 'git add -A');
    fs.writeFileSync(path.join(salida, 'cambios.patch'), enAg(cAg, 'git diff --cached HEAD').salida);
    registro.archivosCambiados = enAg(cAg, 'git diff --cached --name-only HEAD').salida.split('\n').filter(Boolean);
    registro.codigoProductivoModificado = registro.archivosCambiados.filter(
      (f) => !SUFIJOS_PRUEBA.some((s) => f.endsWith(s)) && !/\.md$/i.test(f) && !f.startsWith('tarea/') && !f.startsWith('.playwright-mcp/') && !f.startsWith('test-results/') && !f.startsWith('playwright-report/'),
    );
    for (const f of [tarea.archivoPrueba, 'TRAZABILIDAD.md']) {
      fs.mkdirSync(path.join(salida, 'artefactos', path.dirname(f)), { recursive: true });
      docker(['cp', `${cAg}:/work/${f}`, path.join(salida, 'artefactos', f)], { permitirFallo: true });
    }

    console.log(`[${id}] evaluación`);
    const t1 = Date.now();
    const ev = await evaluar(cAg, idTarea, salida);
    ev.duracion_s = Math.round((Date.now() - t1) / 1000);
    escribirJson(path.join(salida, 'evaluacion.json'), ev);
    escribirJson(path.join(salida, 'registro.json'), registro);
    console.log(`[${id}] listo: agente ${registro.duracionAgente_s}s (${metricas.terminadoPor}, ${metricas.iteraciones} ejec., ${metricas.llamadas.total} llamadas, mcp ${metricas.llamadas.mcp}); ` +
      `suite ${ev.base ? `${ev.base.pasadas}/${ev.base.total}` : 'ausente'}; defectos ${ev.defectos ? ev.defectos.filter((d) => d.detectado).length + '/' + ev.defectos.length : '-'}; eval ${ev.duracion_s}s`);
    return { registro, metricas, ev };
  } catch (e) {
    registro.errorEntorno = String(e.stack ?? e);
    escribirJson(path.join(salida, 'registro.json'), registro);
    throw e;
  } finally {
    soltar();
    limpiar();
  }
}

if (esPrincipal(import.meta.url)) {
  const a = argumentos();
  corridaV3({ tarea: a.tarea, conf: a.conf, replica: Number(a.replica ?? 1), force: !!a.force }).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
