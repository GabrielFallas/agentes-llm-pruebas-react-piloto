import fs from 'fs'; import cp from 'child_process'; import path from 'path';
const [,, root, defs] = process.argv;
const D = JSON.parse(fs.readFileSync(defs,'utf8'));
const fe = path.join(root,'frontend');
const run = (files)=>{ const r=cp.spawnSync('npx',['vitest','run',...files,'--reporter=json'],{cwd:fe,shell:true,encoding:'utf8',maxBuffer:1e8});
  const i=r.stdout.indexOf('{'); try{const j=JSON.parse(r.stdout.slice(i)); return {pass:j.numPassedTests,fail:j.numFailedTests,total:j.numTotalTests};}catch(e){return {err:(r.stderr||'').slice(-300)+(r.stdout||'').slice(-300)};} };
const tests={T1:['src/pages/RegisterPage.ref.test.tsx'],T2:fs.readdirSync(path.join(fe,'src/pages')).filter(f=>/^ClientDashboardPage.*\.test\.tsx$/.test(f)).map(f=>'src/pages/'+f).concat(fs.existsSync(path.join(fe,'src/utils/timeRange.test.ts'))?['src/utils/timeRange.test.ts']:[])};
for(const t of ['T1','T2']){
  console.log(t,'archivos',tests[t].join(','));
  console.log(t,'base',JSON.stringify(run(tests[t])));
  for(const d of D[t]){
    const f=path.join(root,d.archivo); const orig=fs.readFileSync(f,'utf8');
    if(!orig.includes(d.buscar)){console.log(d.id,'NO APLICA');continue;}
    fs.writeFileSync(f,orig.replace(d.buscar,()=>d.reemplazar));
    const r=run(tests[t]); fs.writeFileSync(f,orig);
    console.log(d.id,JSON.stringify(r));
  }
}
