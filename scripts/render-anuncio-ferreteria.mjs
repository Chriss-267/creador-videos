// Renderiza el anuncio de ferretería (9:16, ~27 s) → out/anuncio-ferreteria/greener-ferreteria-9x16.mp4
// Uso: node scripts/render-anuncio-ferreteria.mjs
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

fs.mkdirSync('out/anuncio-ferreteria', { recursive: true });
const salida = 'out/anuncio-ferreteria/greener-ferreteria-9x16-v2.mp4';
// --port=3192: el 3000 es del backend de Greener. --concurrency=2: con más, Chrome se queda sin memoria (recortes a 2x).
execFileSync('npx', ['remotion', 'render', 'AnuncioFerreteria-9x16', salida, '--port=3192', '--concurrency=2', '--offthreadvideo-cache-size-in-bytes=400000000', '--bundle-cache=false', '--crf=16'],
  { stdio: 'inherit', shell: true });
console.log('->', salida);
