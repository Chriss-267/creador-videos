// Exporta los flyers de flyers.html: las piezas de redes a PNG de 1080 px de ancho y las de imprimir a PDF tamaño
// carta más un PNG a 300 ppp. Uso: node flyers/render.mjs [id …]  (sin ids, todas)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const PIEZAS = [
  { id: 'contadores-feed', w: 1080, h: 1350 },
  { id: 'contadores-historia', w: 1080, h: 1920 },
  { id: 'pymes-feed', w: 1080, h: 1350 },
  { id: 'pymes-historia', w: 1080, h: 1920 },
  { id: 'promo-feed', w: 1080, h: 1350 },
  { id: 'restaurante-feed', w: 1080, h: 1350 },
  { id: 'restaurante-historia', w: 1080, h: 1920 },
  { id: 'restaurante-cuadrado', w: 1080, h: 1080 },
  { id: 'restaurante-escena', w: 1080, h: 1350 },
  { id: 'restaurante-pos', w: 1080, h: 1350 },
  { id: 'ferreteria-pos', w: 1080, h: 1350 },
  { id: 'boutique-pos', w: 1080, h: 1350 },
  { id: 'restaurante-cuenta', w: 1080, h: 1350 },
  { id: 'pymes-carta', w: 816, h: 1056, carta: true },
  { id: 'contadores-carta', w: 816, h: 1056, carta: true },
];
const pedidas = process.argv.slice(2);
const OUT = path.resolve('flyers/out');
fs.mkdirSync(OUT, { recursive: true });
const url = pathToFileURL(path.resolve('flyers/flyers.html')).href;

// --allow-file-access-from-files: la pieza restaurante-pos lee los píxeles de una foto local en un canvas (máscara de la mano).
const browser = await chromium.launch({ channel: 'chrome', args: ['--allow-file-access-from-files'] });
for (const p of PIEZAS.filter((x) => !pedidas.length || pedidas.includes(x.id))) {
  const page = await browser.newPage({ viewport: { width: p.w, height: p.h }, deviceScaleFactor: p.carta ? 300 / 96 : 1 });
  await page.goto(`${url}?p=${p.id}`, { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
  });
  if (p.id === 'restaurante-pos') await page.waitForFunction(() => document.body.dataset.manoLista === '1', null, { timeout: 15000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, `greener-${p.id}.png`) });
  if (p.carta) await page.pdf({ path: path.join(OUT, `greener-${p.id}.pdf`), width: '8.5in', height: '11in', printBackground: true, pageRanges: '1' });
  console.log('✓', p.id);
  await page.close();
}
await browser.close();
