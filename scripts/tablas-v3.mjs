// Genera las tablas LaTeX de resultados v3 a partir de runs-v3/resumen.json (ejecutar antes resumen-v3.mjs).
// Uso: node scripts/tablas-v3.mjs > runs-v3/tablas.tex
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ_ARNES, config, dirRunsV3 } from './lib.mjs';

const filas = JSON.parse(fs.readFileSync(path.join(dirRunsV3(), 'resumen.json'), 'utf8'));
const num = (x, d = 1) => (x === null || x === undefined || Number.isNaN(x) ? '--' : Number(x).toFixed(d).replace('.', ','));
const med = (a) => {
  const v = a.filter((x) => x !== null && x !== undefined && !Number.isNaN(x)).sort((x, y) => x - y);
  if (!v.length) return null;
  const n = v.length;
  return n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
};
const media = (a) => {
  const v = a.filter((x) => x !== null && x !== undefined);
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
};
const celdas = Object.entries(config.celdas).flatMap(([t, cs]) => cs.map((c) => [t, c]));
const de = (t, c) => filas.filter((f) => f.tarea === t && f.conf === c).sort((a, b) => a.replica - b.replica);
const R = Math.max(...filas.map((f) => f.replica));
const out = [];
const p = (s) => out.push(s);

// Detección por réplica: número detectado si la suite tiene alguna prueba aprobada; «--» si no está definida.
const detRep = (f) => (f.defectosAplicados ? String(f.defectosDetectados) : '--');

p('% Tabla: calidad de las suites por celda');
p('\\begin{table*}[!t]\n\\centering\n\\caption{Calidad de las suites finales por tarea y configuración (' + R + ' réplicas por celda)}\n\\label{tab:calidad}\n\\footnotesize\n\\setlength{\\tabcolsep}{4pt}');
p('\\begin{tabular}{@{}llccccccc@{}}\n\\hline');
p('\\textbf{Tarea} & \\textbf{Conf.} & \\textbf{Ejecutable} & \\textbf{Sin fallos} & \\textbf{Pruebas aprob./total} & \\textbf{Defectos detectados} & \\textbf{Cobertura líneas / ramas} & \\textbf{Fragilidad} & \\textbf{Estable} \\\\');
p(' & & \\textbf{(réplicas)} & \\textbf{(réplicas)} & \\textbf{por réplica} & \\textbf{por réplica (de 3)} & \\textbf{(\\%, mediana)} & \\textbf{(mediana)} & \\textbf{(suites)} \\\\\n\\hline');
let tareaPrev = null;
for (const [t, c] of celdas) {
  const fs_ = de(t, c);
  if (!fs_.length) continue;
  if (tareaPrev && tareaPrev !== t) p('\\hline');
  const ej = fs_.filter((f) => f.ejecutable).length;
  const verde = fs_.filter((f) => f.verde).length;
  const ap = fs_.map((f) => (f.suiteExiste ? `${f.pasadas}/${f.total}` : 's/s')).join('; ');
  const det = fs_.map(detRep).join('; ');
  const cov = t === 'T1' || t === 'T2' ? `${num(med(fs_.map((f) => f.lineas)))} / ${num(med(fs_.map((f) => f.ramas)))}` : 'n/a';
  const frag = num(med(fs_.map((f) => (f.fragilidad === null ? null : f.fragilidad * 100))), 0);
  const conEst = fs_.filter((f) => f.estable !== null);
  const est = conEst.length ? `${conEst.filter((f) => f.estable).length}/${conEst.length}` : '--';
  p(`${tareaPrev === t ? '' : t} & ${c} & ${ej}/${fs_.length} & ${verde}/${fs_.length} & ${ap} & ${det} & ${cov} & ${frag === '--' ? '--' : frag + '\\,\\%'} & ${est} \\\\`);
  tareaPrev = t;
}
p('\\hline\n\\multicolumn{9}{@{}p{17cm}@{}}{\\footnotesize s/s: el agente no dejó suite. Defectos «--»: no definidos porque la suite no tiene pruebas aprobadas en el sistema original. Fragilidad: porcentaje de pruebas aprobadas que fallan tras el cambio no funcional. Estable: suites con resultados idénticos en 4 ejecuciones, sobre las suites con al menos una prueba.}\\\\');
p('\\end{tabular}\n\\end{table*}\n');

p('% Tabla: comportamiento del agente por celda');
p('\\begin{table*}[!t]\n\\centering\n\\caption{Comportamiento del agente por tarea y configuración (medianas entre réplicas)}\n\\label{tab:agente}\n\\footnotesize\n\\setlength{\\tabcolsep}{4pt}');
p('\\begin{tabular}{@{}llcccccccc@{}}\n\\hline');
p('\\textbf{Tarea} & \\textbf{Conf.} & \\textbf{Duración (s)} & \\textbf{Turnos} & \\textbf{Llamadas} & \\textbf{Llamadas MCP} & \\textbf{Ejecuciones} & \\textbf{\\textit{Tokens} entrada} & \\textbf{Terminó con} & \\textbf{Cambió código} \\\\');
p(' & & & & & & \\textbf{de pruebas} & \\textbf{(miles)} & \\textbf{\\texttt{finish}} & \\textbf{productivo} \\\\\n\\hline');
tareaPrev = null;
for (const [t, c] of celdas) {
  const fs_ = de(t, c);
  if (!fs_.length) continue;
  if (tareaPrev && tareaPrev !== t) p('\\hline');
  p(`${tareaPrev === t ? '' : t} & ${c} & ${num(med(fs_.map((f) => f.duracion_s)), 0)} & ${num(med(fs_.map((f) => f.turnos)), 0)} & ${num(med(fs_.map((f) => f.llamadas)), 0)} & ${c === 'C3' || c === 'C4' ? num(med(fs_.map((f) => f.mcpLlamadas)), 0) : 'n/a'} & ${num(med(fs_.map((f) => f.iteraciones)), 0)} & ${num(med(fs_.map((f) => (f.tokensEntrada ?? 0) / 1000)), 0)} & ${fs_.filter((f) => f.terminadoPor === 'finish').length}/${fs_.length} & ${fs_.filter((f) => f.prodModificado).length}/${fs_.length} \\\\`);
  tareaPrev = t;
}
p('\\hline\n\\end{tabular}\n\\end{table*}\n');

// Efectos: diferencia de la media de defectos detectados entre réplicas (detección no definida cuenta como 0).
const md = (t, c) => media(de(t, c).map((f) => f.defectosDetectados ?? 0));
const dif = (t, a, b) => (md(t, a) === null || md(t, b) === null ? null : md(t, a) - md(t, b));
const fmt = (x) => (x === null ? '--' : (x > 0 ? '+' : '') + num(x, 1));
p('% Tabla: efectos');
p('\\begin{table}[!t]\n\\centering\n\\caption{Efectos estimados sobre los defectos detectados (diferencia de medias entre réplicas, de 3 por tarea)}\n\\label{tab:efectos}\n\\footnotesize\n\\begin{tabular}{@{}lcccc@{}}\n\\hline');
p('\\textbf{Contraste} & \\textbf{T1} & \\textbf{T2} & \\textbf{T3} & \\textbf{T4} \\\\\n\\hline');
p(`RAG: C2$-$C1 & ${fmt(dif('T1', 'C2', 'C1'))} & ${fmt(dif('T2', 'C2', 'C1'))} & ${fmt(dif('T3', 'C2', 'C1'))} & ${fmt(dif('T4', 'C2', 'C1'))} \\\\`);
p(`RAG: C4$-$C3 & n/a & n/a & ${fmt(dif('T3', 'C4', 'C3'))} & ${fmt(dif('T4', 'C4', 'C3'))} \\\\`);
p(`MCP: C3$-$C1 & n/a & n/a & ${fmt(dif('T3', 'C3', 'C1'))} & ${fmt(dif('T4', 'C3', 'C1'))} \\\\`);
p(`MCP: C4$-$C2 & n/a & n/a & ${fmt(dif('T3', 'C4', 'C2'))} & ${fmt(dif('T4', 'C4', 'C2'))} \\\\`);
const inter = (t) => (dif(t, 'C4', 'C3') === null || dif(t, 'C2', 'C1') === null ? null : dif(t, 'C4', 'C3') - dif(t, 'C2', 'C1'));
p(`Interacción & n/a & n/a & ${fmt(inter('T3'))} & ${fmt(inter('T4'))} \\\\`);
p('\\hline\n\\multicolumn{5}{@{}p{8cm}@{}}{\\footnotesize Una suite sin pruebas aprobadas cuenta como 0 defectos detectados. Umbral de relevancia: 1 defecto.}\\\\\n\\end{tabular}\n\\end{table}\n');

// Perfil estático por nivel.
const nivel = (f) => (f.tarea === 'T1' || f.tarea === 'T2' ? 'comp' : 'e2e');
const suma = (fs_, k) => fs_.reduce((s, f) => s + (f[k] ?? 0), 0);
const conSuite = filas.filter((f) => f.p_expects !== undefined);
const C = conSuite.filter((f) => nivel(f) === 'comp');
const E = conSuite.filter((f) => nivel(f) === 'e2e');
const pct = (a, b) => (b ? num((100 * a) / b, 1) + '\\,\\%' : '--');
p('% Tabla: perfil de oráculos');
p('\\begin{table}[!t]\n\\centering\n\\caption{Perfil estático de las aserciones de las suites finales}\n\\label{tab:perfil}\n\\footnotesize\n\\begin{tabular}{@{}lcc@{}}\n\\hline');
p('\\textbf{Indicador} & \\textbf{Componente} & \\textbf{E2E} \\\\\n\\hline');
p(`Suites & ${C.length} & ${E.length} \\\\`);
p(`Casos de prueba & ${suma(C, 'p_casos')} & ${suma(E, 'p_casos')} \\\\`);
p(`Aserciones (\\texttt{expect}) & ${suma(C, 'p_expects')} & ${suma(E, 'p_expects')} \\\\`);
p(`\\quad de existencia o visibilidad & ${suma(C, 'p_existencia')} (${pct(suma(C, 'p_existencia'), suma(C, 'p_expects'))}) & ${suma(E, 'p_existencia')} (${pct(suma(E, 'p_existencia'), suma(E, 'p_expects'))}) \\\\`);
p(`\\quad sobre llamadas a \\textit{mocks} & ${suma(C, 'p_mocks')} & ${suma(E, 'p_mocks')} \\\\`);
p(`\\quad tautológicas & ${suma(C, 'p_tautologias')} & ${suma(E, 'p_tautologias')} \\\\`);
p(`Localizadores accesibles & ${suma(C, 'p_accesibles')} & ${suma(E, 'p_accesibles')} \\\\`);
p(`Localizadores CSS o \\texttt{data-testid} & ${suma(C, 'p_css')} & ${suma(E, 'p_css')} \\\\`);
p('\\hline\n\\end{tabular}\n\\end{table}\n');

// Cifras globales útiles para el texto.
const tot = filas.length;
const g = {
  corridas: tot,
  ejecutables: filas.filter((f) => f.ejecutable).length,
  verdes: filas.filter((f) => f.verde).length,
  conAprobadas: filas.filter((f) => f.defectosAplicados).length,
  defectosDetectados: suma(filas, 'defectosDetectados'),
  defectosPosibles: tot * 3,
  estables: filas.filter((f) => f.estable).length,
  conEstabilidad: filas.filter((f) => f.estable !== null).length,
  conEjecucion: filas.filter((f) => f.iteraciones > 0).length,
  finish: filas.filter((f) => f.terminadoPor === 'finish').length,
  prod: filas.filter((f) => f.prodModificado).map((f) => `${f.id}: ${f.prodModificado}`),
  duracionMed: med(filas.map((f) => f.duracion_s)),
  duracionTotalMin: Math.round(suma(filas, 'duracion_s') / 60),
  mcpUsaron: filas.filter((f) => f.mcp && f.mcpLlamadas > 0).length,
  mcpHabilitadas: filas.filter((f) => f.mcp).length,
  ragCitaron: filas.filter((f) => f.rag && f.citasRag > 0).length,
  ragCorridas: filas.filter((f) => f.rag).length,
  porDefecto: {},
};
for (const f of filas) for (const [k, v] of Object.entries(f.defectos ?? {})) {
  g.porDefecto[k] ??= { detectado: 0, definido: 0 };
  if (v !== null) { g.porDefecto[k].definido++; g.porDefecto[k].detectado += v; }
}
fs.writeFileSync(path.join(dirRunsV3(), 'globales.json'), JSON.stringify(g, null, 2) + '\n');
console.log(out.join('\n'));
