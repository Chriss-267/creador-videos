// Graba el ANUNCIO DE BOUTIQUE en Greener LOCAL (POS) con la empresa demo vestida de "Boutique Isabella":
// buscar «blusa» (existencias por talla) → escanear etiqueta → 10 % de descuento → pago mixto → sellado.
// Antes: demo-boutique.mjs preparar; back (:3000) sin correo y front (:5173) locales.
// Graba a 1280×800 CSS con escala 2 (frames 2560×1600) para recortar en vertical sin perder nitidez y deja
// src/data/<modulo>/cajas.json con dónde está cada cosa (px CSS).
// Uso: GREENER_VIEW=1280x800@2 node scripts/grabar-boutique.mjs --modulo=anuncio-boutique [--prueba]
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { REC_DIR, escribir } from './modulo.mjs';
import { crearGrabador } from './grabador.mjs';
import { sellar, ultimaVentaPos } from './demo-sql.mjs';
import { anotarVenta, EQUIPO, PRODUCTOS } from './demo-boutique.mjs';
import { servirLogo } from './demo-anuncio.mjs';

if (process.env.GREENER_VIEW !== '1280x800@2') throw new Error('Corre con GREENER_VIEW=1280x800@2');
const PRUEBA = process.argv.includes('--prueba');
const estado = JSON.parse(fs.readFileSync('research/demo-pyme-estado.json', 'utf8'));
execFileSync('node', ['scripts/demo-boutique.mjs', 'limpiar'], { stdio: 'inherit' });

const BUSCAR = 'blusa';
const BLUSA_S = 'Blusa de lino blanca · Talla S';
const BLUSA_M = 'Blusa de lino blanca · Talla M';
const BLUSA_L = 'Blusa de lino blanca · Talla L';
const ESCANEADO = PRODUCTOS.find((p) => p.sku === 'BO-JEAN28');

// Duración mínima de cada parte (s): el montaje la acomoda a su frase.
const PARTES = { rejilla: 2.0, busca: 3.6, escanea: 2.4, descuento: 3.0, pago: 3.6, cobrada: 1.4, sellado: 3.0 };
const guion = { partes: Object.keys(PARTES).map((id) => ({ id, texto: '' })) };
const voz = { partes: Object.fromEntries(Object.entries(PARTES).map(([id, d]) => [id, { duracion: d }])) };

const logo = await servirLogo();
const g = await crearGrabador({
  outDir: REC_DIR, guion, voz, prueba: PRUEBA,
  usuario: 'mario@elroble.example.com', clave: estado.clave,
  ocultar: ['Modo simulado (desarrollo)', 'Simular rechazo (pruebas)'],
});
const { page, FRONT, wait, moverXY, clic, parte } = g;
const tarjeta = (nombre) => page.locator('[data-enter-cobra]').filter({ hasText: nombre }).first();
const dialogo = () => page.getByRole('dialog').last();
const buscador = () => page.locator('input[data-escaner]');
const tecla = (t) => page.getByRole('button', { name: t, exact: true }).last();
const cajas = {};
const caja = async (id, locator) => {
  const b = await locator.boundingBox({ timeout: 4000 }).catch(() => (console.log('sin caja', id), null));
  if (b) cajas[id] = { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
};

// El dedo y la onda los dibuja el montaje; en la página el cursor queda invisible. Fuera avisos y burbujas flotantes.
await page.addInitScript(() => {
  const st = document.createElement('style');
  st.textContent = '#__cur,.__rip{opacity:0!important} .tsqd-parent-container,.tsqd-open-btn-container{display:none!important} [data-fab-asistente],.MuiFab-root{display:none!important}';
  const poner = () => document.head.appendChild(st);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', poner); else poner();
});

// ── Preparación (no se graba): equipo registrado y caja abierta ──
await page.goto(FRONT + '/sales/pos', { waitUntil: 'load' });
const registro = page.getByText('¿En qué caja está este equipo?');
const abrir = page.getByRole('button', { name: /Abrir con/ });
await registro.or(abrir).or(tarjeta(BLUSA_M)).first().waitFor({ timeout: 30000 });
if (await registro.isVisible()) {
  await page.getByPlaceholder(/PC mostrador/).click();
  await page.keyboard.type(EQUIPO);
  await page.getByRole('button', { name: 'Guardar caja del equipo' }).click();
  await abrir.or(tarjeta(BLUSA_M)).first().waitFor({ timeout: 30000 });
}
if (await abrir.isVisible()) { await page.getByRole('button', { name: '$50.00' }).click(); await abrir.click(); }
await tarjeta(BLUSA_M).waitFor({ timeout: 30000 });
await page.waitForFunction(() => [...document.querySelectorAll('[data-enter-cobra] img')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 30000 });
// Lo que flota abajo a la derecha (si no lo tapó el CSS) se anota para revisarlo.
const flotante = await page.evaluate(() => document.elementFromPoint(1240, 760)?.closest('button,a,div')?.outerHTML?.slice(0, 200));
if (flotante && !/data-enter-cobra/.test(flotante)) console.log('flotante:', flotante);
await wait(800);
for (const [i, p] of PRODUCTOS.entries()) await caja(`tile${i}`, tarjeta(p.name));
await caja('buscador', buscador());
await caja('categorias', page.getByRole('button', { name: 'Todas' }).first());
await caja('total', page.getByText('Total a pagar').first());
await caja('cobrarBtn', page.getByRole('button', { name: /^Cobrar/ }).first());
await caja('teclado', tecla('7'));
await moverXY(1000, 500, 300);
await g.empezar();

const toque = async (loc, antes = 40) => {
  const b = await loc.boundingBox();
  await moverXY(b.x + b.width * 0.5, b.y + b.height * 0.5, 260);
  await clic(loc, { antes });
};

// 1) La rejilla quieta: la boutique con fotos, precios y existencias.
await parte('rejilla', async () => { await wait(2000); }, 0.05);

// 2) Buscar «blusa»: cada talla con lo que queda (S 2 · M 1 · L agotada) y se toca la M.
await parte('busca', async () => {
  await toque(buscador());
  await wait(200);
  await page.keyboard.type(BUSCAR, { delay: 140 });
  await tarjeta(BLUSA_L).waitFor({ timeout: 10000 });
  await wait(1600);
  for (const [i, n] of [BLUSA_S, BLUSA_M, BLUSA_L].entries()) await caja('res' + i, tarjeta(n));
  await toque(tarjeta(BLUSA_M));
  await wait(800);
  await caja('linea0', page.getByText(BLUSA_M, { exact: true }).first());
}, 0.05);

// 3) Escanear la etiqueta del jeans.
await parte('escanea', async () => {
  await wait(250);
  await page.keyboard.type(ESCANEADO.barcode, { delay: 8 });
  await page.keyboard.press('Enter');
  await page.getByText(ESCANEADO.name, { exact: true }).first().waitFor({ timeout: 10000 });
  await wait(1300);
  await caja('linea1', page.getByText(ESCANEADO.name, { exact: true }).first());
}, 0.05, {
  preparar: async () => {
    await page.getByRole('button', { name: 'Limpiar búsqueda' }).click().catch(() => {});
    await page.evaluate(() => document.activeElement?.blur());
    await tarjeta(ESCANEADO.name).waitFor({ timeout: 10000 });
    await wait(400);
  },
});

// 4) Descuento de temporada: 10 % a toda la venta.
await parte('descuento', async () => {
  await caja('total0', page.getByText('Total a pagar').first());
  await toque(page.getByRole('button', { name: 'Descuento a toda la venta' }));
  await dialogo().getByRole('button', { name: '10%' }).waitFor();
  await wait(450);
  await caja('dlgDesc', dialogo());
  await toque(dialogo().getByRole('button', { name: '10%' }));
  await wait(500);
  await toque(dialogo().getByRole('button', { name: 'Aplicar' }));
  await wait(1200);
  await caja('total1', page.getByText('Total a pagar').first());
}, 0.05);

// 5) Pago mixto: $20 en efectivo y el resto con tarjeta de débito.
await parte('pago', async () => {
  await toque(page.getByRole('button', { name: /^Cobrar/ }).first());
  await dialogo().getByText('Agregar otra forma de pago').waitFor();
  await wait(600);
  await caja('dialogo', dialogo());
  for (const t of ['2', '0']) { await toque(tecla(t), 20); await wait(300); }
  await wait(500);
  await toque(dialogo().getByText('Tarjeta débito'));
  await wait(1500);
  await toque(dialogo().getByRole('button', { name: /^Cobrar/ }));
  await wait(250);
}, 0.05);
await parte('cobrada', async () => {
  await wait(300);
  await caja('cobrada', dialogo());
  await wait(1100);
}, 0.05, {
  preparar: async () => { await page.getByText('Venta cobrada').waitFor({ timeout: 30000 }); await wait(150); },
});

let doc = null;
await parte('sellado', async () => { await wait(3000); }, 0.05, {
  preparar: async () => {
    doc = await ultimaVentaPos();
    if (!doc) throw new Error('No encontré la venta del POS');
    anotarVenta(doc);
    await sellar(doc);
    await moverXY(1250, 790, 200);
    await page.goto(FRONT + '/sales/invoicing/' + doc, { waitUntil: 'networkidle' });
    await page.getByText('Sellado por Hacienda').waitFor({ timeout: 30000 });
    await wait(600);
    await caja('selladoTit', page.getByText('Sellado por Hacienda').first());
    await caja('sello', page.getByText('Sello de recibido', { exact: true }).first());
    await caja('codigo', page.getByText('Código de generación', { exact: true }).first());
    await caja('titulo', page.getByText(/^DTE-01-/).first());
  },
});

await g.terminar();
logo.close();
escribir('cajas.json', { viewport: { width: 1280, height: 800 }, escala: 2, doc, cajas });
console.log('cajas:', Object.keys(cajas).join(', '));
