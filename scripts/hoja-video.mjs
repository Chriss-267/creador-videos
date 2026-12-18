// Hoja de contacto de un video: un cuadro cada `paso` s entre `desde` y `hasta`, en cuadrícula, con su tiempo.
// Uso: node scripts/hoja-video.mjs <video.mp4> <desde> <hasta> <paso> <salida.png> [columnas=9] [ancho=270]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const FFMPEG = path.resolve('node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe');
const [video, desde, hasta, paso, salida, cols = '9', ancho = '270'] = process.argv.slice(2);
const tmp = path.resolve('research/hoja-video-tmp');
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
const tiempos = [];
for (let t = +desde; t < +hasta - 1e-6; t += +paso) tiempos.push(+t.toFixed(3));
for (const [i, t] of tiempos.entries()) {
  execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-ss', String(t), '-i', video, '-frames:v', '1', path.join(tmp, `${String(i).padStart(3, '0')}.png`)]);
}
const url = (f) => 'file:///' + path.join(tmp, f).split(path.sep).join('/');
const celdas = tiempos.map((t, i) => `<div style="position:relative"><img src="${url(String(i).padStart(3, '0') + '.png')}" style="width:${ancho}px;display:block"><b style="position:absolute;left:4px;top:4px;background:#000;color:#ff0;padding:1px 5px">${t.toFixed(2)}s</b></div>`);
const html = `<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},${ancho}px);gap:4px;background:#444;font:15px sans-serif">${celdas.join('')}</body>`;
fs.writeFileSync(path.join(tmp, 'hoja.html'), html);
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: cols * (+ancho + 4), height: 300 } });
await p.goto(url('hoja.html'));
await p.waitForTimeout(600);
await p.screenshot({ path: salida, fullPage: true });
await b.close();
console.log('->', salida, tiempos.length, 'cuadros');
