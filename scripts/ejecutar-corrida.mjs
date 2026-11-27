// Ejecuta UNA corrida dentro de contenedores aislados.
//
//   red interna (sin salida a Internet)
//     ├─ db       PostgreSQL propio de la corrida
//     ├─ proxy    único camino de salida: solo permite api.anthropic.com
//     └─ agente   copia limpia de MesaFácil + Claude Code (+ Chromium y Playwright MCP)
//
// Al terminar se guardan trazas y artefactos, se conserva el estado final del agente como imagen
// `mf-run/<id>:final` (para evaluarlo en contenedores nuevos) y se destruye todo lo demás.
//
// Requiere la variable de entorno CLAUDE_CODE_OAUTH_TOKEN (de `claude setup-token`); nunca se
// escribe en archivos ni en la línea de comandos.
//
// Uso: node scripts/ejecutar-corrida.mjs --modelo haiku --tarea T1 --conf C2 [--force] [--en-seco]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import {
  config, RAIZ_ARNES, dirCorrida, idCorrida, ejecutar, escribirJson, leerJson, dormir,
  argumentos, esPrincipal,
} from './lib.mjs';
import { extraerMetricas } from './extraer-metricas.mjs';

const docker = (args, opc = {}) => ejecutar('docker', args, opc);
// Manipulación del factor MCP (solo C3 y C4): sin esta instrucción los modelos locales no tocaban el navegador.
const INSTRUCCIONES_MCP = [
  '',
  '## Exploración con el navegador (obligatoria en esta configuración)',
  '',
  'Tienes herramientas de navegador de Playwright (`mcp__playwright__*`). Antes de escribir las pruebas debes usarlas para explorar la aplicación real:',
  '',
  '1. El sistema ya está en ejecución: frontend en `http://localhost:3000` y backend en `http://localhost:3001`, con la base de datos sembrada. No lo levantes ni lo detengas (no ejecutes `npm run dev`: bloquearía tu terminal).',
  '2. Navega con el navegador a las pantallas que intervienen en los criterios de aceptación y recorre los flujos reales. Usa `browser_snapshot` para ver los roles y nombres accesibles de los elementos y comprueba qué ocurre tras cada acción.',
  '3. Basa los localizadores y las aserciones en lo que observaste, no en suposiciones. En `TRAZABILIDAD.md` indica qué observaste con el navegador para cada criterio.',
  '',
  'Si el sistema no arranca o el navegador falla, dilo en `TRAZABILIDAD.md` y continúa sin él.',
].join('\n');
const SUFIJOS_PRUEBA =['.test.ts', '.test.tsx', '.spec.ts'];

export async function ejecutarCorrida({ modelo: idModelo, tarea: idTarea, conf: idConf, force = false, enSeco = false }) {
  const modelo = config.modelos.find((m) => m.id === idModelo);
  const tarea = config.tareas[idTarea];
  const conf = config.configuraciones[idConf];
  if (!modelo || !tarea || !conf) throw new Error(`Corrida inválida: ${idModelo} ${idTarea} ${idConf}`);
  if (!enSeco) {
    // Modelos locales: no hay token ni costo. Se exige que Ollama responda y tenga el modelo.
    const r = await fetch(`${config.ollama.urlAnfitrion}/api/tags`).catch(() => null);
    if (!r?.ok) throw new Error('Ollama no responde en el anfitrión (inicia scripts/ollama-iniciar.ps1).');
    const { models } = await r.json();
    if (!models.some((m) => m.name === modelo.cli)) throw new Error(`Ollama no tiene el modelo ${modelo.cli} (ollama pull).`);
  }
  // Variables que apuntan a Claude Code al servidor local (todas las rutas del modelo, incluido el "rápido").
  const envLocal = [
    ['ANTHROPIC_BASE_URL', config.ollama.urlContenedor],
    ['ANTHROPIC_AUTH_TOKEN', 'ollama'],
    ['ANTHROPIC_API_KEY', ''],
    ['ANTHROPIC_MODEL', modelo.cli],
    ['ANTHROPIC_SMALL_FAST_MODEL', modelo.cli],
    ['ANTHROPIC_DEFAULT_HAIKU_MODEL', modelo.cli],
    ['ANTHROPIC_DEFAULT_SONNET_MODEL', modelo.cli],
    ['ANTHROPIC_DEFAULT_OPUS_MODEL', modelo.cli],
    ['CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC', '1'],
    ['DISABLE_AUTOUPDATER', '1'],
  ].flatMap(([k, v]) => ['-e', `${k}=${v}`]);

  const id = idCorrida(idModelo, idTarea, idConf);
  const salida = dirCorrida(id);
  const imagenFinal = `mf-run/${id.toLowerCase()}:final`; // Docker exige minúsculas en el nombre del repositorio
  const existe = fs.existsSync(salida) || docker(['image', 'inspect', imagenFinal], { permitirFallo: true }).status === 0;
  if (existe && !force) throw new Error(`La corrida ${id} ya existe; usa --force para repetirla.`);
  fs.rmSync(salida, { recursive: true, force: true });
  fs.mkdirSync(salida, { recursive: true });
  docker(['image', 'rm', '-f', imagenFinal], { permitirFallo: true });

  const imagenes = leerJson(path.join(RAIZ_ARNES, 'runs', 'imagen.json'));
  const nombre = `mf-${id}`;
  const red = nombre;
  const cDb = `${nombre}-db`;
  const cProxy = `${nombre}-proxy`;
  const cAg = `${nombre}-agente`;
  const limpiar = () => {
    for (const c of [cAg, cProxy, cDb]) docker(['rm', '-f', c], { permitirFallo: true });
    docker(['network', 'rm', red], { permitirFallo: true });
  };
  limpiar();

  const secretos = {
    JWT_SECRET: crypto.randomBytes(48).toString('base64'),
    JWT_REFRESH_SECRET: crypto.randomBytes(48).toString('base64'),
    SEED_PASSWORD: crypto.randomBytes(24).toString('base64url'),
  };
  const bd = config.baseDatos;
  const databaseUrl = `postgresql://${bd.usuario}:${bd.clave}@db:5432/mesafacil?schema=public`;

  try {
    // 1. Red interna, base de datos y proxy de salida.
    docker(['network', 'create', '--internal', red]);
    docker([
      'run', '-d', '--name', cDb, '--network', red, '--network-alias', 'db',
      '-e', `POSTGRES_USER=${bd.usuario}`, '-e', `POSTGRES_PASSWORD=${bd.clave}`, '-e', 'POSTGRES_DB=mesafacil',
      imagenes.postgres,
    ]);
    docker(['run', '-d', '--name', cProxy, '--network', red, '--network-alias', 'proxy', imagenes.proxy.tag]);
    docker(['network', 'connect', 'bridge', cProxy]); // única puerta hacia el exterior
    for (let i = 0; ; i++) {
      if (docker(['exec', cDb, 'pg_isready', '-U', bd.usuario], { permitirFallo: true }).status === 0) break;
      if (i > 30) throw new Error('PostgreSQL no respondió');
      await dormir(1000);
    }

    // 2. Contenedor del agente, con recursos iguales para todas las corridas.
    const proxyUrl = 'http://proxy:8888';
    docker([
      'run', '-d', '--name', cAg, '--network', red,
      '--cpus', '2', '--memory', '4g', '--shm-size', '1g', '--pids-limit', '4096',
      '--security-opt', 'no-new-privileges',
      '-e', `DATABASE_URL=${databaseUrl}`,
      '-e', `JWT_SECRET=<redactado>
      '-e', `JWT_REFRESH_SECRET=<redactado>
      '-e', `SEED_PASSWORD=<redactado>
      '-e', `HTTPS_PROXY=${proxyUrl}`, '-e', `HTTP_PROXY=${proxyUrl}`,
      '-e', 'NO_PROXY=localhost,127.0.0.1,::1,db',
      ...envLocal,
      imagenes.agente.tag,
    ], { env: process.env });
    docker(['exec', cAg, '/opt/arnes/preparar.sh']);

    // En C3/C4 el arnés deja el sistema en ejecución: el factor MCP mide la exploración con el navegador,
    // no la destreza del modelo para gestionar procesos en segundo plano.
    if (conf.mcp && !enSeco) {
      docker(['exec', '-d', '-w', '/work', cAg, 'bash', '-c', 'npm run dev > /tmp/dev.log 2>&1']);
      let listo = false;
      for (let i = 0; i < 90 && !listo; i++) {
        await dormir(1000);
        const b = docker(['exec', cAg, 'curl', '-sf', '-o', '/dev/null', 'http://localhost:3001/health'], { permitirFallo: true }).status === 0;
        const f = docker(['exec', cAg, 'curl', '-sf', '-o', '/dev/null', 'http://localhost:3000/login'], { permitirFallo: true }).status === 0;
        listo = b && f;
      }
      if (!listo) throw new Error('El sistema no arrancó a tiempo para la exploración con MCP (ver /tmp/dev.log en el contenedor)');
    }

    // 3. Especificación, RAG, prompt y MCP.
    const textoTarea = fs.readFileSync(path.join(RAIZ_ARNES, 'tareas', `${idTarea}.md`), 'utf8');
    const espec = path.join(salida, 'ESPECIFICACION.md');
    fs.writeFileSync(espec, textoTarea);
    docker(['cp', espec, `${cAg}:/work/tarea/ESPECIFICACION.md`]);

    let bloqueRag = '';
    if (conf.rag) {
      const { recuperar } = await import('./rag.mjs');
      const fragmentos = await recuperar(textoTarea);
      escribirJson(path.join(salida, 'rag.json'), { consulta: textoTarea, fragmentos });
      bloqueRag = [
        '',
        '## Contexto recuperado',
        'Los siguientes fragmentos del proyecto se recuperaron por similitud semántica con la tarea. Pueden ser pertinentes o no. Si una decisión tuya se apoya en un fragmento, cita su identificador (por ejemplo F123) en `TRAZABILIDAD.md`.',
        '',
        ...fragmentos.map(
          (f) => `### ${f.idFragmento} · ${f.fuente} (líneas ${f.lineas}, similitud ${f.puntaje})\n\`\`\`\n${f.texto}\n\`\`\``,
        ),
      ].join('\n');
    }

    const esComponente = tarea.nivel === 'componente';
    const prompt = fs
      .readFileSync(path.join(RAIZ_ARNES, 'prompts', 'base.md'), 'utf8')
      .replaceAll('{{ARCHIVO_TAREA}}', 'tarea/ESPECIFICACION.md')
      .replaceAll('{{NIVEL}}', esComponente ? 'componente' : 'end-to-end')
      .replaceAll('{{HERRAMIENTAS}}', esComponente ? 'Vitest y React Testing Library' : 'Playwright')
      .replaceAll('{{ARCHIVO_PRUEBA}}', tarea.archivoPrueba)
      .replaceAll(
        '{{INSTRUCCIONES_EJECUCION}}',
        esComponente
          ? `- Ejecuta las pruebas con \`npm run test --workspace=frontend -- ${path.posix.basename(tarea.archivoPrueba)}\`.`
          : '- El sistema usa una base de datos ya sembrada; la contraseña de las cuentas de ejemplo está en la variable de entorno `SEED_PASSWORD`. Playwright levanta el backend y el frontend (puertos 3000 y 3001; no los cambies). Ejecuta con `npx playwright test <archivo>`.',
      )
      .replaceAll('{{INSTRUCCIONES_MCP}}', conf.mcp ? INSTRUCCIONES_MCP : '')
      .replaceAll('{{LIMITE_ITERACIONES}}', String(config.limiteIteraciones))
      .replaceAll('{{LIMITE_MINUTOS}}', String(config.limiteMinutos))
      .replaceAll('{{CONTEXTO_RECUPERADO}}', bloqueRag);
    fs.writeFileSync(path.join(salida, 'prompt.md'), prompt);

    const mcp = conf.mcp
      ? { mcpServers: { playwright: { command: '/opt/arnes/playwright-mcp.sh', args: [] } } }
      : { mcpServers: {} };
    escribirJson(path.join(salida, 'mcp.json'), mcp);
    docker(['cp', path.join(salida, 'mcp.json'), `${cAg}:/tmp/mcp.json`]);

    const herramientas = ['Bash', 'Read', 'Edit', 'Write', 'Glob', 'Grep'];
    const argsClaude = [
      '-p', '--model', modelo.cli, '--effort', config.esfuerzo,
      '--output-format', 'stream-json', '--verbose',
      '--tools', herramientas.join(','),
      '--allowedTools', ...(conf.mcp ? [...herramientas, 'mcp__playwright'] : herramientas),
      '--permission-mode', 'acceptEdits',
      '--setting-sources', 'project',
      '--strict-mcp-config', '--mcp-config', '/tmp/mcp.json',
      '--no-session-persistence',
    ];
    const registro = {
      id, modelo: modelo.cli, tarea: idTarea, configuracion: idConf, ...conf,
      claude: docker(['exec', cAg, 'claude', '--version']).stdout.trim(),
      imagen: imagenes.agente, baseSha: imagenes.baseSha,
      playwrightMcp: conf.mcp ? config.playwrightMcp : null,
      promptMcpReforzado: !!conf.mcp, // v2: C3/C4 piden explorar la aplicación con el navegador (v1 no lo pedía)
      recursos: { cpus: 2, memoria: '4g' },
      inicio: new Date().toISOString(),
      argumentos: argsClaude,
      enSeco,
    };
    if (enSeco) {
      escribirJson(path.join(salida, 'registro.json'), registro);
      console.log(`[${id}] preparada en seco (contenedor ${cAg})`);
      return registro;
    }

    // 4. Agente, con límite de tiempo.
    console.log(`[${id}] iniciando agente (${modelo.cli}, ${idConf})`);
    const t0 = Date.now();
    const traza = fs.createWriteStream(path.join(salida, 'traza.jsonl'));
    const err = fs.createWriteStream(path.join(salida, 'stderr.log'));
    const hijo = spawn('docker', ['exec', '-i', '-w', '/work', ...envLocal, cAg, 'claude', ...argsClaude], {
      env: process.env,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    hijo.stdout.pipe(traza);
    hijo.stderr.pipe(err);
    hijo.stdin.end(prompt);
    let agotado = false;
    const temporizador = setTimeout(() => {
      agotado = true;
      docker(['exec', cAg, 'pkill', '-TERM', '-f', 'claude'], { permitirFallo: true });
      setTimeout(() => docker(['exec', cAg, 'pkill', '-KILL', '-f', 'claude'], { permitirFallo: true }), 10000);
    }, config.limiteMinutos * 60 * 1000);
    const codigo = await new Promise((resolver) => hijo.on('close', resolver));
    clearTimeout(temporizador);
    await Promise.all([new Promise((r) => traza.end(r)), new Promise((r) => err.end(r))]);
    registro.fin = new Date().toISOString();
    registro.duracionPared_s = Math.round((Date.now() - t0) / 1000);
    registro.codigoSalida = codigo;
    registro.limiteDeTiempoAlcanzado = agotado;

    // 5. Artefactos, parche y estado final.
    const enAg = (cmd) => docker(['exec', '-w', '/work', cAg, 'bash', '-c', cmd], { permitirFallo: true }).stdout;
    enAg('git add -A');
    fs.writeFileSync(path.join(salida, 'cambios.patch'), enAg('git diff --cached HEAD'));
    registro.archivosCambiados = enAg('git diff --cached --name-only HEAD').split('\n').filter(Boolean);
    registro.codigoProductivoModificado = registro.archivosCambiados.filter(
      (f) => !SUFIJOS_PRUEBA.some((s) => f.endsWith(s)) && f !== 'TRAZABILIDAD.md' && !f.startsWith('tarea/'),
    );
    for (const f of [tarea.archivoPrueba, 'TRAZABILIDAD.md']) {
      fs.mkdirSync(path.join(salida, 'artefactos', path.dirname(f)), { recursive: true });
      docker(['cp', `${cAg}:/work/${f}`, path.join(salida, 'artefactos', f)], { permitirFallo: true });
    }
    try {
      escribirJson(path.join(salida, 'metricas-traza.json'), extraerMetricas(salida));
    } catch (e) {
      registro.errorMetricas = String(e);
    }
    docker(['commit', '-m', `estado final ${id}`, cAg, imagenFinal]);
    escribirJson(path.join(salida, 'registro.json'), registro);
    console.log(`[${id}] terminada en ${registro.duracionPared_s}s (salida ${codigo}${agotado ? ', límite de tiempo' : ''})`);
    return registro;
  } finally {
    limpiar();
  }
}

if (esPrincipal(import.meta.url)) {
  const a = argumentos();
  ejecutarCorrida({ modelo: a.modelo, tarea: a.tarea, conf: a.conf, force: !!a.force, enSeco: !!a['en-seco'] }).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
