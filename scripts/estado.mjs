// Tabla de avance de las 48 corridas, leyendo runs/ y `docker ps`.
// Estados: pendiente, en curso, terminada, límite de tiempo, error de entorno.
//
// Uso: node scripts/estado.mjs [--modelo haiku] [--seguir]   (--seguir refresca cada 15 s)
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ_ARNES, dirCorrida, leerJson, ejecutar, dormir, argumentos, esPrincipal } from './lib.mjs';

function contenedoresActivos() {
  const r = ejecutar('docker', ['ps', '--format', '{{.Names}}'], { permitirFallo: true });
  return r.status === 0 ? new Set(r.stdout.split('\n').map((s) => s.trim()).filter(Boolean)) : null;
}

const leerOpc = (ruta) => {
  try {
    return leerJson(ruta);
  } catch {
    return null;
  }
};

export function estadoCorrida(id, activos) {
  const dir = dirCorrida(id);
  const reg = leerOpc(path.join(dir, 'registro.json'));
  const met = leerOpc(path.join(dir, 'metricas-traza.json'));
  const hayError = fs.existsSync(path.join(dir, 'error-entorno.txt'));
  const real = reg && !reg.enSeco; // un registro en seco no cuenta como corrida hecha
  let estado;
  if (real) estado = reg.limiteDeTiempoAlcanzado ? 'límite de tiempo' : 'terminada';
  else if (activos?.has(`mf-${id}-agente`)) estado = 'en curso';
  else if (hayError) estado = 'error de entorno';
  else estado = 'pendiente';
  const t = met?.tokens;
  return {
    id, estado,
    duracion_s: real ? reg.duracionPared_s ?? null : null,
    tokens: t ? t.entrada + t.salida + t.cacheLectura + t.cacheCreacion : null,
    tokensSalida: t?.salida ?? null,
    costo: met?.resultado?.costoUsd ?? null,
    iteraciones: met?.iteraciones ?? null,
  };
}

const fmtDur = (s) => (s == null ? '—' : `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s`);
const fmtTok = (n) => (n == null ? '—' : n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n));
const fmtUsd = (x) => (x == null ? '—' : `$${x.toFixed(2)}`);

function imprimir(filtroModelo) {
  const plan = leerJson(path.join(RAIZ_ARNES, 'runs', 'plan.json'));
  const activos = contenedoresActivos();
  const conteo = {};
  let costoTotal = 0;
  const filas = [];
  for (const [modelo, lista] of Object.entries(plan.modelos)) {
    if (filtroModelo && modelo !== filtroModelo) continue;
    lista.forEach((c, i) => {
      const e = estadoCorrida(c.id, activos);
      conteo[e.estado] = (conteo[e.estado] ?? 0) + 1;
      costoTotal += e.costo ?? 0;
      filas.push([modelo, String(i + 1), c.tarea, c.conf, e.estado, fmtDur(e.duracion_s), fmtTok(e.tokens), fmtTok(e.tokensSalida), e.iteraciones ?? '—', fmtUsd(e.costo)]);
    });
  }
  const cab = ['modelo', 'orden', 'tarea', 'conf', 'estado', 'duración', 'tokens', 'salida', 'iter.', 'costo'];
  const anchos = cab.map((h, j) => Math.max(h.length, ...filas.map((f) => String(f[j]).length)));
  const linea = (f) => f.map((x, j) => String(x).padEnd(anchos[j])).join('  ');
  console.log(linea(cab));
  console.log(anchos.map((n) => '-'.repeat(n)).join('  '));
  let previo = null;
  for (const f of filas) {
    if (previo && previo !== f[0]) console.log('');
    previo = f[0];
    console.log(linea(f));
  }
  console.log(`\nTotal ${filas.length}: ` + (Object.entries(conteo).map(([k, v]) => `${v} ${k}`).join(', ') || '—') + `  ·  costo acumulado ${fmtUsd(costoTotal)}`);
  if (!activos) console.log('(Docker no responde: no se pudo detectar corridas en curso.)');
}

if (esPrincipal(import.meta.url)) {
  const a = argumentos();
  for (;;) {
    if (a.seguir) console.clear();
    imprimir(a.modelo);
    if (!a.seguir) break;
    await dormir(15000);
  }
}
