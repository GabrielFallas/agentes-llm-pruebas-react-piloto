// Construye las imágenes del experimento y registra sus digests en runs/imagen.json:
//   mf-agente:<sha>  copia depurada de MesaFácil + dependencias + Chromium + Claude Code
//   mf-proxy:1       proxy de salida que solo permite api.anthropic.com
import path from 'node:path';
import { RAIZ_ARNES, dirRepoBase, leerJson, escribirJson, ejecutar } from './lib.mjs';

const manifiesto = leerJson(path.join(RAIZ_ARNES, 'runs', 'base-manifiesto.json'));
const tagAgente = `mf-agente:${manifiesto.sha.slice(0, 7)}`;
const dirDocker = path.join(RAIZ_ARNES, 'docker');

const construir = (args) => ejecutar('docker', ['build', ...args], { stdio: 'inherit' });
construir(['-t', tagAgente, '-f', path.join(dirDocker, 'Dockerfile'), '--build-context', `arnes=${dirDocker}`, dirRepoBase()]);
construir(['-t', 'mf-proxy:1', '-f', path.join(dirDocker, 'Dockerfile.proxy'), dirDocker]);

const id = (tag) => ejecutar('docker', ['image', 'inspect', tag, '--format', '{{.Id}}']).stdout.trim();
const info = {
  construido: new Date().toISOString(),
  baseSha: manifiesto.sha,
  agente: { tag: tagAgente, id: id(tagAgente) },
  proxy: { tag: 'mf-proxy:1', id: id('mf-proxy:1') },
  postgres: 'postgres:17.3-alpine',
};
escribirJson(path.join(RAIZ_ARNES, 'runs', 'imagen.json'), info);
console.log(JSON.stringify(info, null, 2));
