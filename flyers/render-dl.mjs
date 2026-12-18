// Exporta los flyers de 10 × 21 cm (378 × 794 px CSS) a PDF de 100 × 210 mm y PNG a 300 ppp.
// Uso (desde greener-docs-video): node flyers/render-dl.mjs <carpeta de salida> [id …]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const PIEZAS = [
  { id: 'pymes-dl', archivo: 'flyers.html', nombre: 'greener-factura-electronica-10x21' },
  { id: 'odinox-frente', archivo: 'odinox-dl.html', nombre: 'odinox-extraccion-10x21' },
  { id: 'odinox-reverso', archivo: 'odinox-dl.html', nombre: 'odinox-cocinas-10x21' },
];
const [salida = 'flyers/out-dl', ...pedidas] = process.argv.slice(2);
const OUT = path.resolve(salida);
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
for (const p of PIEZAS.filter((x) => !pedidas.length || pedidas.includes(x.id))) {
  const page = await browser.newPage({ viewport: { width: 378, height: 794 }, deviceScaleFactor: 300 / 96 });
  const url = pathToFileURL(path.resolve('flyers', p.archivo)).href;
  await page.goto(`${url}?p=${p.id}`, { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, `${p.nombre}.png`) });
  await page.pdf({ path: path.join(OUT, `${p.nombre}.pdf`), width: '100mm', height: '210mm', printBackground: true, pageRanges: '1' });
  console.log('✓', p.id);
  await page.close();
}
await browser.close();
