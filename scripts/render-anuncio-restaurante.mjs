// Renderiza el anuncio de restaurante (9:16, ~58 s) → out/anuncio-restaurante/greener-restaurante-9x16.mp4
// Uso: node scripts/render-anuncio-restaurante.mjs
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

fs.mkdirSync('out/anuncio-restaurante', { recursive: true });
const salida = 'out/anuncio-restaurante/greener-restaurante-9x16.mp4';
// --port=3190: el 3000 es del backend de Greener. --bundle-cache=false: evita servir una grabación vieja.
// --concurrency=2: con más, Chrome se queda sin memoria con los recortes del video a 2x.
execFileSync('npx', ['remotion', 'render', 'AnuncioRest-9x16', salida, '--port=3190', '--concurrency=2', '--offthreadvideo-cache-size-in-bytes=400000000', '--bundle-cache=false', '--crf=16'],
  { stdio: 'inherit', shell: true });
console.log('->', salida);
