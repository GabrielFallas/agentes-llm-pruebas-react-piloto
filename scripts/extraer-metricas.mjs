// Extrae costo, uso de herramientas e iteraciones de la traza `stream-json` de una corrida.
// Uso independiente: node scripts/extraer-metricas.mjs runs/<id>
import fs from 'node:fs';
import path from 'node:path';
import { escribirJson, esPrincipal } from './lib.mjs';

const RE_EJECUCION_PRUEBAS = /(vitest|playwright\s+test|npm\s+(run\s+)?test|npx\s+playwright|test:e2e)/i;

export function extraerMetricas(dirCorrida) {
  const lineas = fs
    .readFileSync(path.join(dirCorrida, 'traza.jsonl'), 'utf8')
    .split('\n')
    .filter(Boolean);
  const m = {
    eventos: 0,
    turnos: 0,
    llamadas: { total: 0, porHerramienta: {}, mcp: 0, noMcp: 0 },
    iteraciones: 0, // ejecuciones de pruebas: cada una cierra un ciclo propuesta-ejecución-análisis
    tokens: { entrada: 0, salida: 0, cacheLectura: 0, cacheCreacion: 0 },
    resultado: null,
    erroresDeHerramienta: 0,
  };
  const vistos = new Set();
  for (const l of lineas) {
    let e;
    try {
      e = JSON.parse(l);
    } catch {
      continue;
    }
    m.eventos++;
    if (e.type === 'assistant' && e.message) {
      const id = e.message.id;
      if (id && !vistos.has(id)) {
        vistos.add(id);
        m.turnos++;
        const u = e.message.usage ?? {};
        m.tokens.entrada += u.input_tokens ?? 0;
        m.tokens.salida += u.output_tokens ?? 0;
        m.tokens.cacheLectura += u.cache_read_input_tokens ?? 0;
        m.tokens.cacheCreacion += u.cache_creation_input_tokens ?? 0;
      }
      for (const b of e.message.content ?? []) {
        if (b.type !== 'tool_use') continue;
        m.llamadas.total++;
        m.llamadas.porHerramienta[b.name] = (m.llamadas.porHerramienta[b.name] ?? 0) + 1;
        if (b.name.startsWith('mcp__')) m.llamadas.mcp++;
        else m.llamadas.noMcp++;
        if (b.name === 'Bash' && RE_EJECUCION_PRUEBAS.test(b.input?.command ?? '')) m.iteraciones++;
      }
    }
    if (e.type === 'user' && Array.isArray(e.message?.content)) {
      for (const b of e.message.content) if (b.type === 'tool_result' && b.is_error) m.erroresDeHerramienta++;
    }
    if (e.type === 'result') {
      m.resultado = {
        subtipo: e.subtype,
        error: e.is_error ?? false,
        duracionMs: e.duration_ms,
        duracionApiMs: e.duration_api_ms,
        turnos: e.num_turns,
        costoUsd: e.total_cost_usd,
        textoFinal: typeof e.result === 'string' ? e.result.slice(0, 4000) : null,
      };
    }
  }
  return m;
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const dir = path.resolve(process.argv[2]);
  const m = extraerMetricas(dir);
  escribirJson(path.join(dir, 'metricas-traza.json'), m);
  console.log(JSON.stringify(m, null, 2));
}
