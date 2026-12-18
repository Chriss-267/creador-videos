// Ensayo (sin grabar) del recorrido de Facturación en la demo local: capturas de cada paso para planear el
// guion y los selectores. Deja documentos en la demo: después correr `demo-facturacion.mjs limpiar`.
// Uso: node scripts/explorar-facturacion.mjs
import fs from 'node:fs';
import { abrirSesion, FRONT } from './sesion.mjs';

const OUT = 'research/explorar-fact';
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
let n = 0;
const { browser, page } = await abrirSesion();
const foto = async (nombre, full = false) => page.screenshot({ path: `${OUT}/${String(++n).padStart(2, '0')}-${nombre}.png`, fullPage: full });
const log = (...a) => console.log(...a);
const wait = (ms) => page.waitForTimeout(ms);
page.on('pageerror', (e) => log('pageerror', e.message));

async function elegir(campo, buscar, opcion) {
  await campo.click(); await wait(200);
  if (buscar) await page.keyboard.type(buscar, { delay: 30 });
  await wait(600);
  await page.getByRole('option', { name: opcion }).first().click(); await wait(300);
}
const selectDe = (label) => page.locator(`xpath=//*[normalize-space(text())="${label}"]/following::input[1]`);

await page.goto(FRONT + '/sales/invoicing/create', { waitUntil: 'networkidle' });
await wait(800);
await elegir(selectDe('Cliente'), 'Esperanza', /Esperanza/);
await wait(800);
await foto('cliente-elegido');

// Líneas: el primer renglón ya existe.
const producto = (i) => page.locator('input[placeholder="Producto..."]').nth(i);
await page.getByRole('button', { name: 'Agregar producto' }).click(); await wait(400);
await elegir(producto(0), 'Café', /Café molido/);
await page.locator('table input[type="number"]').first().fill('10');
await page.getByRole('button', { name: 'Agregar producto' }).click(); await wait(400);
await elegir(page.locator('input[placeholder="Producto..."]').last(), 'Azúcar', /Azúcar/);
await wait(500);
await foto('lineas', true);

await page.keyboard.press('Control+s');
await wait(2500);
log('url tras guardar', page.url());
await foto('guardado');

const facturar = page.getByRole('button', { name: 'Facturar' });
log('facturar visible', await facturar.isVisible().catch(() => false));
await facturar.click(); await wait(2000);
await foto('confirmar');
const confirmar = page.getByRole('dialog').getByRole('button').last();
log('botones dialogo', JSON.stringify(await page.getByRole('dialog').getByRole('button').allInnerTexts()));
await confirmar.click(); await wait(6000);
await foto('emitido');
const botones = await page.getByRole('button').evaluateAll((els) => els.map((e) => (e.innerText || e.getAttribute('aria-label') || '').trim()).filter(Boolean));
log('botones emitido:', JSON.stringify(botones).slice(0, 1500));

const nc = page.getByRole('button', { name: /Crear nota de crédito/i });
if (await nc.isVisible().catch(() => false)) { await nc.click(); await wait(800); await foto('dialogo-nc'); await page.keyboard.press('Escape'); await wait(400); }
const inv = page.getByRole('button', { name: /Invalidar/i });
if (await inv.isVisible().catch(() => false)) { await inv.click(); await wait(1500); await foto('dialogo-invalidar', true); await page.keyboard.press('Escape'); await wait(400); }
await browser.close();
