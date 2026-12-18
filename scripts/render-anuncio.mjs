// Renderiza el anuncio de 18 s "De tocar a sellado" en los tres formatos de Meta → out/anuncio/.
// Uso: node scripts/render-anuncio.mjs [9x16 4x5 1x1]
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const formatos = process.argv.slice(2).length ? process.argv.slice(2) : ['9x16', '4x5', '1x1'];
const NOMBRE = { '9x16': 'greener-anuncio-18s-9x16-reels', '4x5': 'greener-anuncio-18s-4x5-feed', '1x1': 'greener-anuncio-18s-1x1' };
fs.mkdirSync('out/anuncio', { recursive: true });
for (const f of formatos) {
  const salida = `out/anuncio/${NOMBRE[f]}.mp4`;
  // --bundle-cache=false: si se volvió a grabar, el caché serviría la grabación vieja ("No frame found").
  execFileSync('npx', ['remotion', 'render', `Anuncio-${f}`, salida, '--port=3123', '--concurrency=2', '--offthreadvideo-cache-size-in-bytes=400000000', '--bundle-cache=false', '--crf=16'],
    { stdio: 'inherit', shell: true });
  console.log('->', salida);
}
