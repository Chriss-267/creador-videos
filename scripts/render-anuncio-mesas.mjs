// Renderiza el anuncio corto de mesas (9:16, ~24 s) → out/anuncio-mesas/greener-mesas-9x16.mp4
// Uso: node scripts/render-anuncio-mesas.mjs
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

fs.mkdirSync('out/anuncio-mesas', { recursive: true });
const salida = 'out/anuncio-mesas/greener-mesas-9x16.mp4';
// --port=3191: el 3000 es del backend de Greener y el 3190 el del otro anuncio.
// --concurrency=2: con más, Chrome se queda sin memoria con los recortes del video a 2x.
execFileSync('npx', ['remotion', 'render', 'AnuncioMesas-9x16', salida, '--port=3191', '--concurrency=2', '--offthreadvideo-cache-size-in-bytes=400000000', '--bundle-cache=false', '--crf=16'],
  { stdio: 'inherit', shell: true });
console.log('->', salida);
