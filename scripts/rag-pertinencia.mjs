// Pertinencia y uso del contexto recuperado por RAG.
//
//   node scripts/rag-pertinencia.mjs --previa
//       Sin GPU. Para T1-T4 recupera con la estrategia configurada (y, a modo de comparación, con el top-k de v3),
//       imprime las fuentes y escribe config/rag-etiquetado-v4.csv para etiquetar a mano la pertinencia
//       (0 = no pertinente, 1 = parcial, 2 = pertinente) ANTES de lanzar la corrida principal.
//   node scripts/rag-pertinencia.mjs --corridas runs-v4-gemma12b
//       Sobre corridas ya hechas: para cada corrida con RAG, qué fragmentos recuperados el agente leyó o escribió
//       (coincidencia del nombre del archivo en las llamadas a herramientas). No depende de que el agente cite.
import fs from 'node:fs';
import path from 'node:path';
import { config, RAIZ_ARNES, argumentos } from './lib.mjs';

const a = argumentos();

if (a.previa) {
  const { recuperar, recuperarEstratificado, recuperarHibrido } = await import('./rag.mjs');
  const filas = ['tarea,estrategia,rango,tipo,fuente,lineas,puntaje,pertinencia'];
  for (const t of Object.keys(config.tareas)) {
    const texto = fs.readFileSync(path.join(RAIZ_ARNES, 'tareas', `${t}.md`), 'utf8');
    const v3 = await recuperar(texto);
    const v4 = await recuperarEstratificado(texto, config.rag.cupos);
    const hib = await recuperarHibrido(texto, config.rag.cupos);
    for (const [nombre, lista] of [['top-k', v3], ['estratificada', v4], ['hibrida', hib]]) {
      console.log(`\n${t} · ${nombre}`);
      for (const f of lista) {
        const tipo = f.fuente.split('/')[0];
        console.log(`  ${f.rango}. [${tipo}] ${f.fuente} (${f.lineas}) ${f.puntaje}`);
        filas.push([t, nombre, f.rango, tipo, f.fuente, f.lineas, f.puntaje, ''].join(','));
      }
    }
  }
  const destino = path.join(RAIZ_ARNES, 'config', 'rag-etiquetado-v4.csv');
  fs.writeFileSync(destino, filas.join('\n') + '\n');
  console.log(`\nPlantilla de etiquetado escrita en ${destino}`);
} else if (a.corridas) {
  const dir = path.join(RAIZ_ARNES, String(a.corridas));
  const rd = (p) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null);
  let total = 0, usados = 0;
  const porTipo = {};
  for (const id of fs.readdirSync(dir)) {
    const rag = rd(path.join(dir, id, 'rag.json'));
    const reg = rd(path.join(dir, id, 'registro.json'));
    if (!rag || !reg || reg.replica === 0) continue;
    const trazaP = path.join(dir, id, 'traza.jsonl');
    const llamadas = fs.existsSync(trazaP)
      ? fs.readFileSync(trazaP, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((t) => t.tipo === 'herramienta').map((t) => JSON.stringify(t.args)).join(' ')
      : '';
    const fr = rag.fragmentos ?? [];
    const u = fr.filter((f) => llamadas.includes(path.basename(f.fuente)));
    total += fr.length; usados += u.length;
    for (const f of fr) {
      const k = f.fuente.split('/')[0];
      porTipo[k] ??= { recuperados: 0, usados: 0 };
      porTipo[k].recuperados++;
      if (u.includes(f)) porTipo[k].usados++;
    }
    console.log(`${id}: ${u.length}/${fr.length} fragmentos con archivo leído o escrito`);
  }
  console.log({ total, usados, porTipo });
} else {
  console.error('Uso: --previa | --corridas <carpeta>');
  process.exit(1);
}
