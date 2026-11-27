import fs from 'node:fs'; import path from 'node:path';
const D='runs-v3-gemma12b';
const rd=p=>fs.existsSync(p)?JSON.parse(fs.readFileSync(p,'utf8')):null;
const rows=[];
for(const id of fs.readdirSync(D)){
  const d=path.join(D,id); const r=rd(path.join(d,'registro.json')); if(!r||r.replica===0) continue;
  const ev=rd(path.join(d,'evaluacion.json'))||{}; const m=rd(path.join(d,'metricas-traza.json'))||{};
  const rag=rd(path.join(d,'rag.json'));
  const tr=fs.existsSync(path.join(d,'traza.jsonl'))?fs.readFileSync(path.join(d,'traza.jsonl'),'utf8').trim().split('\n').map(x=>JSON.parse(x)):[];
  const tareaMF=fs.existsSync(path.join(d,'ESPECIFICACION.md'))?(fs.readFileSync(path.join(d,'ESPECIFICACION.md'),'utf8').match(/MF-\d+/g)||[]):[];
  rows.push({id,r,ev,m,rag,tr,tareaMF:[...new Set(tareaMF)]});
}
// 1. RAG relevance
console.log('== RAG: fuentes recuperadas y solapamiento con MF de la tarea / archivos tocados');
let totFr=0,rel=0,leidos=0,tipos={};
for(const x of rows.filter(x=>x.rag)){
  const fu=x.rag.fragmentos.map(f=>f.fuente);
  const mf=fu.filter(f=>x.tareaMF.some(t=>f.includes(t)));
  const texto=x.tr.filter(t=>t.tipo==='herramienta').map(t=>JSON.stringify(t.args)).join(' ');
  const usados=fu.filter(f=>texto.includes(path.basename(f)));
  totFr+=fu.length; rel+=mf.length; leidos+=usados.length;
  fu.forEach(f=>{const k=f.split('/')[0];tipos[k]=(tipos[k]||0)+1});
  console.log(x.id,'| MF tarea:',x.tareaMF.join(','),'| fuentes:',fu.map(f=>f.replace(/^.*\//,'')).join(','),'| coincide MF:',mf.length,'| leídos:',usados.length);
}
console.log({totFr,coincideMF:rel,fragmentosLeidosPorAgente:leidos,tipos});
// 2. compaction & MCP
console.log('\n== Compactación en corridas MCP vs no MCP');
const agg={};
for(const x of rows){
  const k=(x.r.mcp?'MCP':'noMCP');
  agg[k]=agg[k]||{n:0,comp:0,maxP:[],conComp:0};
  agg[k].n++; agg[k].comp+=x.m.compactaciones||0; agg[k].conComp+=(x.m.compactaciones>0?1:0); agg[k].maxP.push(x.m.tokens?.maxPrompt||0);
}
for(const k in agg){const a=agg[k];a.maxP.sort((p,q)=>p-q);console.log(k,{corridas:a.n,conCompactacion:a.conComp,compMedia:(a.comp/a.n).toFixed(1),medianaMaxPrompt:a.maxP[Math.floor(a.n/2)]})}
// MCP: tras la primera compactación, ¿cuántas llamadas MCP quedan y se escribió suite antes/después?
console.log('\n== MCP: turno de primera compactación vs última llamada MCP y primera escritura');
for(const x of rows.filter(x=>x.r.mcp)){
  const h=x.tr.filter(t=>t.tipo==='herramienta'); const mod=x.tr.filter(t=>t.tipo==='modelo');
  const iMcp=h.map((t,i)=>t.mcp?i:-1).filter(i=>i>=0);
  const iW=h.findIndex(t=>t.nombre==='write_file'||(t.nombre==='bash'&&/cat\s*>|tee |<<\s*'?EOF/.test(JSON.stringify(t.args))));
  const compT=mod.findIndex((t,i)=>i>0&&mod[i-1].prompt>0.8*32768&&t.prompt<mod[i-1].prompt);
  const snapChars=h.filter(t=>t.mcp).reduce((s,t)=>s+(t.salida||'').length,0);
  console.log(x.id,'mcp#',iMcp.length,'1ªescritura(herr#)',iW,'1ªcompact(turno)',compT,'compact total',x.m.compactaciones,'chars MCP',snapChars,'pasa',x.ev.pruebas?.aprobadas ?? x.ev.aprobadas ?? '?');
}
