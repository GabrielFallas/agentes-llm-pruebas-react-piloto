// Agente mínimo (v3): bucle de herramientas contra la API nativa de Ollama (/api/chat).
//
// Sustituye a Claude Code para modelos locales: prompt de sistema breve, cuatro herramientas de
// trabajo (bash, read_file, write_file, finish) y, en C3/C4, un subconjunto reducido de Playwright MCP.
// Todos los comandos se ejecutan dentro del contenedor de la corrida con `docker exec`.
// El arnés exige el ciclo: no se acepta `finish` sin haber ejecutado las pruebas al menos una vez.
import fs from 'node:fs';
import { spawn } from 'node:child_process';

const RE_PRUEBAS = /(vitest|playwright\s+test|npm\s+(run\s+)?test|npx\s+playwright|test:e2e)/i;
const HERRAMIENTAS_MCP = ['browser_navigate', 'browser_snapshot', 'browser_click', 'browser_type', 'browser_fill_form', 'browser_select_option', 'browser_press_key'];
const MAX_SALIDA = 4000;
const PRESUPUESTO_MCP = 20;
// Reglas de robustez (v4), iguales en las cuatro configuraciones.
const MAX_COMANDO = 8000; // caracteres; un comando mayor se devuelve como error de herramienta
const RE_RUTA_VALIDA = /^[A-Za-z0-9_@\-./]+$/; // sin comillas, paréntesis, espacios ni caracteres de control
const MAX_REPETICIONES = 5; // la misma llamada idéntica, consecutiva, se bloquea desde la 5.ª
const MAX_LECTURAS_SIN_ESCRIBIR = 12; // lecturas antes de recordar que hay que escribir la suite
const MAX_REINTENTOS_MODELO = 1;
const DESPLAZAMIENTO_SEMILLA = 1000;
const RE_CARGA_FALLIDA = /Tests\s+no tests|\(0 test\)|Failed to (resolve|load)|SyntaxError|Transform failed|Cannot find module|No tests found|Error: .*(is not defined|Unexpected token)/i;

const SISTEMA = [
  'Eres un agente de pruebas de software que trabaja en un repositorio dentro de un contenedor Linux (directorio /work).',
  'Trabajas SOLO mediante llamadas a herramientas. Cada respuesta tuya debe contener al menos una llamada a herramienta hasta que llames a `finish`.',
  'Ciclo obligatorio: lee la especificación y el código del módulo o de las pantallas involucradas (con `read_file`), escribe el archivo de pruebas con `write_file`, ejecútalo con `bash`, analiza la salida y corrige. Repite hasta que las pruebas reflejen el requisito.',
  'Los textos de la interfaz están en español: no inventes etiquetas ni mensajes; tómalos del código o de la aplicación.',
  'Para ubicar archivos usa `bash` con `ls`, `find` o `grep -rn` antes de leerlos; no adivines rutas.',
  'Usa rutas relativas a /work. Los comandos de `bash` tienen un límite de 180 s: no lances servidores en primer plano.',
  'Cuando termines (pruebas ejecutadas y TRAZABILIDAD.md escrito), llama a `finish` con el veredicto por criterio.',
].join('\n');

const TOOLS_BASE = [
  {
    type: 'function',
    function: {
      name: 'bash',
      description: 'Ejecuta un comando bash en /work y devuelve código de salida y salida (truncada).',
      parameters: { type: 'object', properties: { command: { type: 'string' } }, required: ['command'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: 'Lee un archivo con números de línea. Por defecto las líneas 1-300.',
      parameters: {
        type: 'object',
        properties: { path: { type: 'string' }, start_line: { type: 'integer' }, end_line: { type: 'integer' } },
        required: ['path'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: 'Crea o reemplaza por completo un archivo con el contenido dado.',
      parameters: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } }, required: ['path', 'content'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'finish',
      description: 'Termina la tarea. Solo cuando ya ejecutaste las pruebas y escribiste TRAZABILIDAD.md.',
      parameters: { type: 'object', properties: { verdict: { type: 'string' } }, required: ['verdict'] },
    },
  },
];

function truncar(s, max = MAX_SALIDA) {
  if (s.length <= max) return s;
  const cabeza = Math.floor(max * 0.3);
  return `${s.slice(0, cabeza)}\n…[${s.length - max} caracteres omitidos]…\n${s.slice(-(max - cabeza))}`;
}

function dockerExec(contenedor, args, { entrada, tiempoMs = 200000 } = {}) {
  return new Promise((resolver) => {
    const hijo = spawn('docker', ['exec', '-i', '-w', '/work', contenedor, ...args], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let resuelto = false;
    const fin = (codigo, salida) => {
      if (resuelto) return;
      resuelto = true;
      resolver({ codigo, salida: salida.replace(/\x1b\[[0-9;]*m/g, '') });
    };
    hijo.stdout.on('data', (d) => (out += d));
    hijo.stderr.on('data', (d) => (out += d));
    const t = setTimeout(() => hijo.kill('SIGKILL'), tiempoMs);
    // Un comando que no puede lanzarse (p. ej. argumentos demasiado largos) es un error de herramienta, no una excepción del arnés.
    hijo.on('error', (e) => { clearTimeout(t); fin(-1, `No se pudo ejecutar el comando: ${e.message}`); });
    hijo.stdin.on('error', () => {});
    hijo.on('close', (codigo) => {
      clearTimeout(t);
      fin(codigo, out);
    });
    hijo.stdin.end(entrada ?? '');
  });
}

// Cliente MCP mínimo (JSON-RPC 2.0 sobre stdio, mensajes delimitados por línea).
class ClienteMcp {
  constructor(contenedor) {
    this.proc = spawn('docker', ['exec', '-i', contenedor, '/opt/arnes/playwright-mcp.sh'], { stdio: ['pipe', 'pipe', 'pipe'] });
    this.pendientes = new Map();
    this.sig = 1;
    let buf = '';
    this.proc.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const linea = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!linea) continue;
        try {
          const m = JSON.parse(linea);
          if (m.id && this.pendientes.has(m.id)) {
            this.pendientes.get(m.id)(m);
            this.pendientes.delete(m.id);
          }
        } catch { /* línea no JSON */ }
      }
    });
    this.proc.stderr.on('data', () => {});
  }
  pedir(method, params, tiempoMs = 90000) {
    const id = this.sig++;
    this.proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    return new Promise((resolver) => {
      const t = setTimeout(() => {
        this.pendientes.delete(id);
        resolver({ error: { message: `timeout en ${method}` } });
      }, tiempoMs);
      this.pendientes.set(id, (m) => {
        clearTimeout(t);
        resolver(m);
      });
    });
  }
  async iniciar() {
    const r = await this.pedir('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'agente-min', version: '1.0' },
    });
    if (r.error) throw new Error('MCP initialize: ' + r.error.message);
    this.proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
    const lista = await this.pedir('tools/list', {});
    this.version = r.result?.serverInfo;
    return (lista.result?.tools ?? []).filter((t) => HERRAMIENTAS_MCP.includes(t.name));
  }
  async llamar(nombre, args) {
    const r = await this.pedir('tools/call', { name: nombre, arguments: args });
    if (r.error) return `Error: ${r.error.message}`;
    return (r.result?.content ?? []).map((c) => c.text ?? `[${c.type}]`).join('\n');
  }
  cerrar() {
    try { this.proc.kill(); } catch { /* ya cerrado */ }
  }
}

async function chat(url, cuerpo) {
  const r = await fetch(`${url}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo) });
  if (!r.ok) throw new Error(`Ollama ${r.status}: ${await r.text()}`);
  return r.json();
}

// Recorta salidas antiguas de herramientas cuando el contexto se acerca al límite.
function compactar(mensajes) {
  let n = 0;
  for (let i = 2; i < mensajes.length - 6; i++) {
    const m = mensajes[i];
    if (m.role === 'tool' && m.content.length > 600) {
      m.content = m.content.slice(0, 300) + '\n…[salida antigua compactada por el arnés]…';
      n++;
    }
  }
  return n;
}

export async function ejecutarAgente({
  contenedor, prompt, modelo, url, numCtx, temperatura, semilla, mcp, rutaTraza,
  limiteMinutos, limiteIteraciones, limiteTurnos, pensar,
}) {
  const traza = fs.createWriteStream(rutaTraza);
  const anotar = (e) => traza.write(JSON.stringify({ t: Date.now(), ...e }) + '\n');
  const t0 = Date.now();
  const m = {
    turnos: 0, llamadas: { total: 0, porHerramienta: {}, mcp: 0, noMcp: 0 }, iteraciones: 0,
    tokens: { entrada: 0, salida: 0, maxPrompt: 0 }, erroresDeHerramienta: 0, empujones: 0,
    compactaciones: 0, terminadoPor: null, veredicto: null, versionMcp: null,
    rechazosFinish: 0, ultimaCargaFallida: false, ejecuciones: [],
    robustez: { rutasInvalidas: 0, llamadasBloqueadas: 0, reintentosModelo: 0, comandosLargos: 0, recordatoriosEscritura: 0 },
  };
  let lecturasSinEscribir = 0;
  let hayEscritura = false;

  let tools = [...TOOLS_BASE];
  let cliente = null;
  if (mcp) {
    cliente = new ClienteMcp(contenedor);
    try {
      const mcpTools = await cliente.iniciar();
      m.versionMcp = cliente.version;
      tools = tools.concat(mcpTools.map((t) => ({
        type: 'function',
        function: { name: t.name, description: (t.description ?? '').slice(0, 300), parameters: t.inputSchema ?? { type: 'object', properties: {} } },
      })));
      anotar({ tipo: 'mcp-listo', herramientas: mcpTools.map((t) => t.name), servidor: cliente.version });
    } catch (e) {
      anotar({ tipo: 'mcp-error', error: String(e) });
    }
  }
  const nombresMcp = new Set(tools.map((t) => t.function.name).filter((n) => n.startsWith('browser_')));

  const mensajes = [
    { role: 'system', content: SISTEMA },
    { role: 'user', content: prompt },
  ];
  anotar({ tipo: 'inicio', modelo, tools: tools.map((t) => t.function.name), opciones: { numCtx, temperatura, semilla } });

  const agotado = () => (Date.now() - t0) / 60000 >= limiteMinutos;
  try {
    while (m.turnos < limiteTurnos) {
      if (agotado()) { m.terminadoPor = 'limite-tiempo'; break; }
      if (m.tokens.maxPrompt > numCtx * 0.8) m.compactaciones += compactar(mensajes);
      let r;
      let errorModelo = null;
      // Ollama puede abortar la generación (p. ej. por repetición de tokens): se reintenta con otra semilla.
      for (let intento = 0; intento <= MAX_REINTENTOS_MODELO; intento++) {
        try {
          r = await chat(url, {
            model: modelo, messages: mensajes, tools, stream: false, ...(pensar === undefined ? {} : { think: pensar }),
            options: { num_ctx: numCtx, temperature: temperatura, seed: semilla + intento * DESPLAZAMIENTO_SEMILLA },
            keep_alive: '60m',
          });
          errorModelo = null;
          break;
        } catch (e) {
          errorModelo = e;
          anotar({ tipo: 'error-modelo', intento, error: String(e) });
          if (intento < MAX_REINTENTOS_MODELO) m.robustez.reintentosModelo++;
        }
      }
      if (errorModelo) {
        m.terminadoPor = 'error-modelo';
        break;
      }
      m.turnos++;
      m.tokens.entrada += r.prompt_eval_count ?? 0;
      m.tokens.salida += r.eval_count ?? 0;
      m.tokens.maxPrompt = Math.max(m.tokens.maxPrompt, r.prompt_eval_count ?? 0);
      const msg = r.message ?? { role: 'assistant', content: '' };
      anotar({ tipo: 'modelo', turno: m.turnos, prompt: r.prompt_eval_count, salida: r.eval_count, ms: Math.round((r.total_duration ?? 0) / 1e6), contenido: (msg.content ?? '').slice(0, 4000), llamadas: msg.tool_calls ?? [] });
      mensajes.push({ role: 'assistant', content: msg.content ?? '', tool_calls: msg.tool_calls });

      const llamadas = msg.tool_calls ?? [];
      if (!llamadas.length) {
        // Modo de falla del piloto: el modelo responde en texto y abandona. El arnés lo devuelve al ciclo.
        if (m.empujones >= 3) { m.terminadoPor = 'sin-herramientas'; m.veredicto = msg.content; break; }
        m.empujones++;
        const texto = m.iteraciones === 0
          ? 'No llamaste a ninguna herramienta. Debes trabajar con herramientas: escribe el archivo de pruebas con `write_file` y ejecútalo con `bash`.'
          : 'No llamaste a ninguna herramienta. Si ya terminaste, asegúrate de haber escrito TRAZABILIDAD.md y llama a `finish`; si no, continúa con las herramientas.';
        mensajes.push({ role: 'user', content: texto });
        anotar({ tipo: 'empujon', texto });
        continue;
      }

      let terminar = false;
      for (const ll of llamadas) {
        const nombre = ll.function?.name ?? '';
        let args = ll.function?.arguments ?? {};
        if (typeof args === 'string') { try { args = JSON.parse(args); } catch { args = {}; } }
        m.llamadas.total++;
        m.llamadas.porHerramienta[nombre] = (m.llamadas.porHerramienta[nombre] ?? 0) + 1;
        const esMcp = nombresMcp.has(nombre);
        if (esMcp) m.llamadas.mcp++; else m.llamadas.noMcp++;
        const ti = Date.now();
        let salida = '';
        let error = false;
        let esPrueba = false;
        // Bucles: la misma llamada idéntica y consecutiva se bloquea desde la 5.ª repetición (no se ejecuta).
        const firma = nombre + JSON.stringify(args);
        const repeticion = firma === m._ultimaFirma ? (m._repeticiones ?? 1) + 1 : 1;
        const bloqueada = repeticion >= MAX_REPETICIONES;
        if (bloqueada) {
          m.robustez.llamadasBloqueadas++;
          salida = `[Arnés] Llamada bloqueada: es la ${repeticion}.ª vez seguida con los mismos argumentos y no se ejecutó. Cambia de enfoque: lee el error con read_file, corrige el archivo con write_file o usa otro comando.`;
          error = true;
        } else if (nombre === 'bash' && String(args.command ?? '').length > MAX_COMANDO) {
          m.robustez.comandosLargos++;
          salida = `[Arnés] Comando rechazado: ${String(args.command).length} caracteres (máximo ${MAX_COMANDO}). Usa un comando corto; para crear archivos usa write_file.`;
          error = true;
        } else if (nombre === 'write_file' && (!RE_RUTA_VALIDA.test(String(args.path ?? '')) || String(args.path).startsWith('/') || String(args.path).includes('..'))) {
          m.robustez.rutasInvalidas++;
          salida = args.path === undefined || String(args.path).trim() === ''
            ? '[Arnés] Llamada incompleta a write_file: falta el parámetro `path`. write_file necesita SIEMPRE dos parámetros: `path` (ruta del archivo, relativa a /work, la que indica la tarea para el archivo de pruebas) y `content` (el contenido completo). El archivo NO se escribió: vuelve a llamar a write_file incluyendo `path` y `content`.'
            : `[Arnés] Ruta inválida para write_file: ${JSON.stringify(String(args.path ?? ''))}. Usa una ruta relativa a /work solo con letras, dígitos y los caracteres _ - . / @ (sin comillas, paréntesis, espacios ni acentos graves), por ejemplo tests/mi-prueba.test.tsx. El archivo NO se escribió: vuelve a llamar a write_file con la ruta correcta.`;
          error = true;
        } else if (nombre === 'bash') {
          const cmd = String(args.command ?? '');
          esPrueba = RE_PRUEBAS.test(cmd);
          if (esPrueba && m.iteraciones >= limiteIteraciones) {
            salida = `Alcanzaste el límite de ${limiteIteraciones} ejecuciones de pruebas. Escribe TRAZABILIDAD.md y llama a finish.`;
            esPrueba = false;
          } else {
            if (esPrueba) m.iteraciones++;
            const res = await dockerExec(contenedor, ['timeout', '-k', '5', '180', 'bash', '-lc', cmd]);
            error = res.codigo !== 0;
            if (esPrueba) {
              m.ultimaCargaFallida = res.codigo !== 0 && (RE_CARGA_FALLIDA.test(res.salida) || res.codigo === 124);
              m.ejecuciones.push({ codigo: res.codigo, cargaFallida: m.ultimaCargaFallida });
            }
            salida = `[código de salida ${res.codigo}${res.codigo === 124 ? ' — tiempo agotado (180 s)' : ''}]\n${truncar(res.salida)}`;
          }
        } else if (nombre === 'read_file') {
          const desde = Math.max(1, Number(args.start_line) || 1);
          const hasta = Math.max(desde, Number(args.end_line) || desde + 299);
          const res = await dockerExec(contenedor, ['bash', '-c', 'f="$1"; [ -f "$f" ] || { echo "No existe: $f"; exit 1; }; awk -v a="$2" -v b="$3" \'NR>=a && NR<=b {printf "%5d  %s\\n", NR, $0} END {print "[total de líneas: " NR "]"}\' "$f"', '_', String(args.path ?? ''), String(desde), String(hasta)]);
          error = res.codigo !== 0;
          salida = truncar(res.salida, 14000);
          // Sin escribir aún la suite tras muchas lecturas: recordar el ciclo obligatorio.
          if (!hayEscritura && ++lecturasSinEscribir >= MAX_LECTURAS_SIN_ESCRIBIR) {
            m.robustez.recordatoriosEscritura++;
            salida += `\n\n[Arnés] Llevas ${lecturasSinEscribir} lecturas sin escribir el archivo de pruebas. Escríbelo ahora con write_file con lo que ya leíste y ejecútalo; podrás corregirlo después.`;
          }
        } else if (nombre === 'write_file') {
          const res = await dockerExec(contenedor, ['bash', '-c', 'mkdir -p "$(dirname "$1")" && cat > "$1" && wc -l < "$1"', '_', String(args.path ?? '')], { entrada: String(args.content ?? '') });
          error = res.codigo !== 0;
          if (!error) hayEscritura = true;
          salida = error ? res.salida : `Archivo escrito: ${args.path} (${res.salida.trim()} líneas)`;
        } else if (nombre === 'finish') {
          const quedaMargen = m.iteraciones < limiteIteraciones && (Date.now() - t0) / 60000 < limiteMinutos * 0.85;
          if (m.iteraciones === 0 && m.rechazosFinish < 4) {
            m.rechazosFinish++;
            salida = 'Rechazado por el arnés: todavía no ejecutaste las pruebas. Ejecútalas con bash, analiza el resultado y corrige antes de terminar.';
            error = true;
          } else if (m.ultimaCargaFallida && quedaMargen && m.rechazosFinish < 4) {
            // La suite ni siquiera se carga (importación, sintaxis, tipos): no hay oráculo que evaluar.
            m.rechazosFinish++;
            salida = 'Rechazado por el arnés: en tu última ejecución la suite no llegó a cargarse (0 pruebas ejecutadas por un error de importación, sintaxis o compilación). Lee el error, revisa el código del módulo bajo prueba con read_file, corrige el archivo de pruebas y vuelve a ejecutarlo.';
            error = true;
          } else {
            m.veredicto = String(args.verdict ?? '');
            m.terminadoPor = 'finish';
            salida = 'Tarea terminada.';
            terminar = true;
          }
        } else if (esMcp && cliente) {
          if (m.llamadas.mcp > PRESUPUESTO_MCP) {
            salida = `Presupuesto de exploración con el navegador agotado (${PRESUPUESTO_MCP} llamadas). Escribe el archivo de pruebas con lo que observaste y ejecútalo.`;
            error = true;
          } else {
            // Las capturas se devuelven siempre en línea: sin `filename`, el modelo vería solo un enlace a un archivo.
            if (nombre === 'browser_snapshot') delete args.filename;
            let texto = await cliente.llamar(nombre, args);
            const enlace = texto.match(/\[Snapshot\]\(([^)]+\.yml)\)/);
            if (enlace) {
              const yml = await dockerExec(contenedor, ['bash', '-c', 'cd /work && cat -- "$1" 2>/dev/null', '_', enlace[1]]);
              if (yml.salida.trim()) texto = texto.replace(enlace[0], '\n```yaml\n' + yml.salida + '\n```');
            }
            salida = truncar(texto, 6000);
            error = /### Error|^Error/.test(salida);
          }
        } else {
          salida = `Herramienta desconocida: ${nombre}`;
          error = true;
        }
        // Aviso desde la 3.ª repetición idéntica; el bloqueo (sin ejecutar) llega en la 5.ª.
        m._repeticiones = repeticion;
        m._ultimaFirma = firma;
        if (m._repeticiones >= 3 && !bloqueada) {
          salida += '\n\n[Arnés] Repetiste la misma llamada con los mismos argumentos tres veces seguidas. Cambia de enfoque.';
          m.bucles = (m.bucles ?? 0) + 1;
        }
        if (error) m.erroresDeHerramienta++;
        anotar({ tipo: 'herramienta', nombre, args: nombre === 'write_file' ? { path: args.path, bytes: String(args.content ?? '').length } : args, mcp: esMcp, esPrueba, error, ms: Date.now() - ti, salida: salida.slice(0, 8000) });
        mensajes.push({ role: 'tool', tool_name: nombre, content: salida });
        if (terminar) break;
      }
      if (terminar) break;
    }
    if (!m.terminadoPor) m.terminadoPor = 'limite-turnos';
  } finally {
    cliente?.cerrar();
    m.duracionMs = Date.now() - t0;
    anotar({ tipo: 'fin', metricas: m });
    await new Promise((r) => traza.end(r));
  }
  return m;
}
