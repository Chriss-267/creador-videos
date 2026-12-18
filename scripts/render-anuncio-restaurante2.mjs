// Renderiza el anuncio de restaurante «cuenta separada» (9:16, ~32 s) → out/anuncio-restaurante2/greener-restaurante-cuenta-9x16.mp4
// Uso: node scripts/render-anuncio-restaurante2.mjs
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

fs.mkdirSync('out/anuncio-restaurante2', { recursive: true });
const salida = 'out/anuncio-restaurante2/greener-restaurante-cuenta-9x16.mp4';
// --port=3192: el 3000 es del backend de Greener. --concurrency=2: con más, Chrome se queda sin memoria (recortes a 2x).
execFileSync('npx', ['remotion', 'render', 'AnuncioRestaurante2-9x16', salida, '--port=3192', '--concurrency=2', '--offthreadvideo-cache-size-in-bytes=400000000', '--bundle-cache=false', '--crf=16'],
  { stdio: 'inherit', shell: true });
console.log('->', salida);
