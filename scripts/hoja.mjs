// Hoja de contacto de capturas (grilla de 4) vía HTML + Playwright, para revisar una toma de un vistazo.
// Uso: node scripts/hoja.mjs [dir] [salida]
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(process.argv[2] ?? 'research/rec/clientes' /* o research/rec/<módulo> */);
const dirUrl = dir.split(path.sep).join('/');
const out = process.argv[3] ?? 'research/hoja.png';
const imgs = fs.readdirSync(dir).filter((f) => /\.(png|jpg)$/.test(f)).sort();
const celdas = imgs.map((f) => `<div style="position:relative"><img src="file:///${dirUrl}/${f}" style="width:480px;display:block"><b style="position:absolute;left:4px;top:4px;background:#fff;color:#c00;padding:1px 4px">${f}</b></div>`);
const html = `<body style="margin:0;display:grid;grid-template-columns:repeat(4,480px);gap:4px;background:#333;font:14px sans-serif">${celdas.join('')}</body>`;
fs.mkdirSync('research', { recursive: true });
fs.writeFileSync('research/hoja.html', html);
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 1932, height: 400 } });
await p.goto('file:///' + path.resolve('research/hoja.html').split(path.sep).join('/'));
await p.waitForTimeout(500);
await p.screenshot({ path: out, fullPage: true });
await b.close();
console.log('ok', imgs.length);
