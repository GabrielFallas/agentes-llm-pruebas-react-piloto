// Valida con suites de referencia que los defectos E2E (T3-D1..D3, T4-D2) son detectables.
// Uso: node defectos/referencia/validar-e2e.mjs   (desde la raíz del arnés; requiere la imagen mf-agente-v3:6cfe042)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const RAIZ = process.cwd();
const IMAGEN = 'mf-agente-v3:6cfe042';
const defectos = JSON.parse(fs.readFileSync(path.join(RAIZ, 'defectos', 'defectos.json'), 'utf8'));
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const docker = (args, o = {}) => spawnSync('docker', args, { encoding: 'utf8', maxBuffer: 1e8, ...o });
const nombre = 'mf3-valida-ref';
const cDb = `${nombre}-db`, cAg = `${nombre}-agente`;
const enAg = (cmd, tiempoS) => {
  const r = docker(['exec', '-w', '/work', cAg, 'bash', '-lc', tiempoS ? `timeout -k 5 ${tiempoS} bash -lc ${JSON.stringify(cmd)}` : cmd]);
  return { codigo: r.status, salida: (r.stdout ?? '') + (r.stderr ?? '') };
};
const limpiar = () => { for (const c of [cAg, cDb]) docker(['rm', '-f', c]); docker(['network', 'rm', nombre]); };

limpiar();
docker(['network', 'create', '--internal', nombre]);
docker(['run', '-d', '--name', cDb, '--network', nombre, '--network-alias', 'db', '-e', 'POSTGRES_USER=postgres', '-e', 'POSTGRES_PASSWORD=postgres', '-e', 'POSTGRES_DB=mesafacil', 'postgres:17.3-alpine']);
for (let i = 0; i < 40 && docker(['exec', cDb, 'pg_isready', '-U', 'postgres']).status !== 0; i++) await dormir(1000);
await dormir(1500);
const secretos = ['JWT_SECRET', 'JWT_REFRESH_SECRET'].flatMap((k) => ['-e', `${k}=${crypto.randomBytes(48).toString('base64')}`]);
docker(['run', '-d', '--name', cAg, '--network', nombre, '--cpus', '4', '--memory', '5g', '--shm-size', '1g',
  '-e', 'DATABASE_URL=postgresql://postgres:postgres@db:5432/mesafacil?schema=public', ...secretos,
  '-e', `SEED_PASSWORD=<redactado>'base64url')}`, '-e', 'TZ=America/Costa_Rica', IMAGEN]);
console.log(enAg('/opt/arnes/preparar.sh').salida.slice(-200));

for (const f of ['ref-t3.spec.ts', 'ref-t4.spec.ts']) docker(['cp', path.join(RAIZ, 'defectos', 'referencia', 'e2e', f), `${cAg}:/work/e2e/${f}`]);
enAg('cd /work && (setsid nohup npm run dev > /tmp/dev.log 2>&1 &)');
for (let i = 0; i < 120; i++) {
  await dormir(1000);
  if (enAg('curl -sf -o /dev/null http://localhost:3001/health').codigo === 0 && enAg('curl -sf -o /dev/null http://localhost:3000/login').codigo === 0) break;
}

const resembrar = () => enAg('cd /work/backend && npx prisma migrate reset --force --skip-seed > /tmp/reset.log 2>&1 && npm run db:seed > /tmp/seed2.log 2>&1');
function ejecutar(spec) {
  resembrar();
  enAg('rm -f /tmp/r.json');
  enAg(`cd /work && npx playwright test ${spec} --reporter=json --workers=1 --timeout=30000 > /tmp/r.json 2>/tmp/r.err`, 400);
  const j = enAg('cat /tmp/r.json').salida;
  try {
    const d = JSON.parse(j.slice(j.indexOf('{')));
    const est = {};
    const rec = (s, p) => {
      for (const sp of s.specs ?? []) for (const t of sp.tests ?? []) est[`${p}${sp.title}`] = t.results?.at(-1)?.status ?? 'skipped';
      for (const h of s.suites ?? []) rec(h, `${p}${h.title} › `);
    };
    for (const s of d.suites ?? []) rec(s, '');
    return est;
  } catch { return { error: enAg('tail -c 800 /tmp/r.err').salida }; }
}
const aplicar = (d) => {
  const prog = "const fs=require('fs');const [f,b,r]=process.argv.slice(1);let s=fs.readFileSync(f,'utf8');if(!s.includes(b)){process.exit(3)}fs.copyFileSync(f,'/tmp/respaldo');fs.writeFileSync(f,s.replace(b,()=>r));";
  return docker(['exec', '-w', '/work', cAg, 'node', '-e', prog, d.archivo, d.buscar, d.reemplazar]).status === 0;
};
const restaurar = (d) => enAg(`cp /tmp/respaldo ${d.archivo}`);

const salida = {};
for (const [tarea, spec] of [['T3', 'e2e/ref-t3.spec.ts'], ['T4', 'e2e/ref-t4.spec.ts']]) {
  const base = ejecutar(spec);
  salida[`${tarea}-base`] = base;
  console.log(tarea, 'base', JSON.stringify(base));
  const aprob = Object.entries(base).filter(([, v]) => v === 'passed').map(([k]) => k);
  const lista = tarea === 'T3' ? defectos.T3 : defectos.T4.filter((d) => d.id === 'T4-D2');
  for (const d of lista) {
    if (!aplicar(d)) { console.log(d.id, 'NO APLICA'); continue; }
    await dormir(5000);
    const r = ejecutar(spec);
    const caidas = aprob.filter((k) => r[k] !== 'passed');
    salida[d.id] = { detectado: caidas.length > 0, caidas, estados: r };
    console.log(d.id, caidas.length > 0 ? 'DETECTADO' : 'no detectado', JSON.stringify(caidas));
    restaurar(d);
    await dormir(5000);
  }
}
fs.writeFileSync(path.join(RAIZ, 'defectos', 'referencia', 'resultado-e2e.json'), JSON.stringify(salida, null, 2));
limpiar();
