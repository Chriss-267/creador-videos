// Capturas de referencia del MAPA DE MESAS para planear el anuncio corto de mesas.
// Uso: GREENER_VIEW=1280x800@2 node scripts/explorar-mesas.mjs
import fs from 'node:fs';
import { abrirSesion, FRONT } from './sesion.mjs';

const { clave } = JSON.parse(fs.readFileSync('research/demo-pyme-estado.json', 'utf8'));
const DIR = 'research/explorar-mesas';
fs.mkdirSync(DIR, { recursive: true });

const { browser, page } = await abrirSesion({ usuario: 'mario@elroble.example.com', clave });
const foto = async (n) => { await page.waitForTimeout(900); await page.screenshot({ path: `${DIR}/${n}.png` }); console.log('->', n); };

await page.goto(FRONT + '/restaurant/map', { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
await foto('01-mapa');

// Texto visible del mapa: para saber qué dice cada mesa (estado, mesero, tiempo).
const txt = await page.evaluate(() => document.body.innerText.slice(0, 1500));
fs.writeFileSync(`${DIR}/texto-mapa.txt`, txt);
console.log('--- texto del mapa ---\n' + txt.slice(0, 900));

// Una mesa OCUPADA (las que abrió demo-restaurante mesas) y una LIBRE.
for (const mesa of ['T10', 'T4']) {
  const loc = page.getByText(mesa, { exact: true }).first();
  if (await loc.count()) {
    await loc.click();
    await page.waitForTimeout(1200);
    await foto(`02-${mesa}`);
    const t = await page.evaluate(() => document.body.innerText.slice(0, 1200));
    fs.writeFileSync(`${DIR}/texto-${mesa}.txt`, t);
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(800);
  } else {
    console.log('no se encontró', mesa);
  }
}

await browser.close();
