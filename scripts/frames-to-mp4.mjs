// Convierte los frames del screencast (con marca de tiempo) en un MP4 a 30 fps constantes y exporta a
// src/data/rec.json lo que Remotion necesita: marcas de cada parte, recorrido del cursor y clics.
// Uso: node scripts/frames-to-mp4.mjs [--modulo=clientes]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { REC_DIR, REC_MP4, escribir } from './modulo.mjs';

const FFMPEG = path.resolve('node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe');
const dir = REC_DIR;
const tl = JSON.parse(fs.readFileSync(path.join(dir, 'timeline.json'), 'utf8'));

// Una entrada por frame de salida (1/30 s): el frame visible es el último capturado antes de ese instante.
// El screencast solo manda frames cuando la página cambia, así que los tramos quietos repiten el anterior.
const lines = [];
const total = Math.ceil(tl.duration * 30);
let j = 0;
for (let k = 0; k <= total; k++) {
  while (j + 1 < tl.frames.length && tl.frames[j + 1].t <= k / 30) j++;
  lines.push(`file 'frames/${tl.frames[j].file}'`, 'duration 0.0333333');
}
lines.push(`file 'frames/${tl.frames.at(-1).file}'`);
fs.writeFileSync(path.join(dir, 'list.txt'), lines.join('\n'));

fs.mkdirSync('public/rec', { recursive: true });
const out = REC_MP4;
execFileSync(FFMPEG, [
  '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', 'list.txt',
  '-fps_mode', 'cfr', '-r', '30', '-c:v', 'libx264', '-crf', '14', '-preset', 'slow', '-pix_fmt', 'yuv420p',
  '-t', tl.duration.toFixed(3), out,
], { cwd: dir, stdio: 'inherit' });

// Cursor muestreado cada 0.1 s (de sobra para que la cámara lo siga suave).
const cursor = [];
for (const p of tl.cursor) if (!cursor.length || p.t - cursor.at(-1).t >= 0.1) cursor.push(p);
escribir('rec.json', {
  viewport: tl.viewport, escala: tl.escala, duracion: tl.duration, marcas: tl.marcas, cursor, clics: tl.clics, teclas: tl.teclas, eventos: tl.eventos ?? [],
});
console.log('->', out, `(${tl.duration.toFixed(1)}s, ${tl.frames.length} frames capturados)`);
