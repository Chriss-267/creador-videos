// Graba las PANTALLAS REALES del 2.º anuncio de restaurante («cuenta separada»), en Greener LOCAL:
// mapa → mesa T4 → abrir cuenta → 4 platillos (dos personas) → «sin cebolla» → enviar a cocina →
// Cobrar → desmarcar lo del otro (cuenta separada, propina 10 % automática) → Factura → cobrar → sellada.
// Antes: demo-restaurante.mjs "preparar" (ya vestida de restaurante); back y front locales.
// Uso: GREENER_VIEW=1280x800@2 node scripts/grabar-restaurante2.mjs --modulo=anuncio-restaurante2 [--prueba]
import fs from 'node:fs';
import { REC_DIR, escribir } from './modulo.mjs';
import { crearGrabador } from './grabador.mjs';
import { sellar, ultimaVentaPos } from './demo-sql.mjs';
import { anotar } from './demo-restaurante.mjs';

if (process.env.GREENER_VIEW !== '1280x800@2') throw new Error('Corre con GREENER_VIEW=1280x800@2');
const PRUEBA = process.argv.includes('--prueba');
const { clave } = JSON.parse(fs.readFileSync('research/demo-pyme-estado.json', 'utf8'));
const MESA = process.env.MESA ?? 'T4';

const PARTES = { mapa: 2.4, orden: 3.6, indicacion: 3.0, cocina: 2.4, separar: 4.6, pago: 2.6, factura: 3.0 };
const guion = { partes: Object.keys(PARTES).map((id) => ({ id, texto: '' })) };
const voz = { partes: Object.fromEntries(Object.entries(PARTES).map(([id, d]) => [id, { duracion: d }])) };

const g = await crearGrabador({ outDir: REC_DIR, guion, voz, prueba: PRUEBA, usuario: 'mario@elroble.example.com', clave, ocultar: ['Modo simulado (desarrollo)', 'Simular rechazo (pruebas)'] });
const { page, FRONT, wait, moverXY, clic, parte } = g;
const dialogo = () => page.getByRole('dialog').last();
const cajas = {};
const caja = async (id, locator) => {
  const b = await locator.boundingBox({ timeout: 4000 }).catch(() => (console.log('sin caja', id), null));
  if (b) cajas[id] = { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
};
await page.addInitScript(() => {
  const st = document.createElement('style');
  st.textContent = '#__cur,.__rip{opacity:0!important} .MuiSnackbar-root,.tsqd-parent-container,.tsqd-open-btn-container{display:none!important}';
  const poner = () => document.head.appendChild(st);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', poner); else poner();
});
const fotosListas = () => page.waitForFunction(() => [...document.querySelectorAll('img')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 30000 });
const toque = async (loc, antes = 40) => {
  await loc.waitFor({ state: 'visible', timeout: 15000 });
  const b = await loc.boundingBox();
  await moverXY(b.x + b.width * 0.5, b.y + b.height * 0.45, 280);
  await clic(loc, { antes });
};

// ── Preparación (no se graba): equipo de caja con turno abierto ──
await page.goto(FRONT + '/sales/pos', { waitUntil: 'load' });
const registro = page.getByText('¿En qué caja está este equipo?');
const abrir = page.getByRole('button', { name: /Abrir con/ });
await page.waitForTimeout(3000);
if (await registro.isVisible()) {
  await page.getByPlaceholder(/PC mostrador/).click();
  await page.keyboard.type('Tablet anuncio');
  await page.getByRole('button', { name: 'Guardar caja del equipo' }).click();
  await page.waitForTimeout(3000);
}
if (await abrir.isVisible()) { await page.getByRole('button', { name: '$50.00' }).click(); await abrir.click(); await page.waitForTimeout(2000); }

await page.goto(FRONT + '/restaurant/map', { waitUntil: 'networkidle' });
await page.getByText(MESA, { exact: true }).first().waitFor({ timeout: 30000 });
await wait(1500);
await caja('mesa', page.getByText(MESA, { exact: true }).first());
const m = cajas.mesa;
await moverXY(m.x + m.w / 2, m.y + m.h / 2 + 30, 300);
await g.empezar();

let ORDEN = null;
await parte('mapa', async () => {
  await wait(600);
  await toque(page.getByText(MESA, { exact: true }).first());
  await wait(900);
  await caja('panel', page.getByRole('button', { name: /Abrir cuenta nueva/ }));
  await toque(page.getByRole('button', { name: /Abrir cuenta nueva/ }));
}, 0.05);

await parte('orden', async () => {
  const tile = (n) => page.getByText(n, { exact: true }).first();
  for (const n of ['Hamburguesa sencilla', 'Limonada', 'Churrasco', 'Cerveza nacional']) {
    await caja('tile-' + n, tile(n));
    await toque(tile(n)); await wait(650);
  }
  await wait(300);
}, 0.05, {
  preparar: async () => {
    await page.waitForURL(/\/restaurant\/orders\//, { timeout: 60000 });
    ORDEN = page.url().split('/').pop().split('?')[0];
    anotar('cuentas', ORDEN);
    await page.getByText('Hamburguesa sencilla', { exact: true }).first().waitFor({ timeout: 30000 });
    await fotosListas();
    await wait(600);
  },
});

await parte('indicacion', async () => {
  await toque(page.locator('[data-linea]').filter({ hasText: 'Hamburguesa sencilla' }).getByText('Hamburguesa sencilla').first());
  await dialogo().waitFor();
  await wait(700);
  await caja('modal', dialogo());
  const preferido = dialogo().getByRole('button', { name: 'Sin cebolla', exact: true });
  const chip = (await preferido.count()) ? preferido.first() : dialogo().getByRole('button', { name: /Sin |Poco |aparte/ }).first();
  console.log('indicación:', await chip.textContent());
  await caja('chip', chip);
  await toque(chip); await wait(600);
  await toque(dialogo().getByRole('button', { name: 'Listo' })); await wait(700);
}, 0.05);

await parte('cocina', async () => {
  await caja('enviar', page.getByRole('button', { name: /Enviar a cocina/ }));
  await toque(page.getByRole('button', { name: /Enviar a cocina/ }));
  await wait(1600);
}, 0.05);

await parte('separar', async () => {
  await wait(700);
  await toque(page.getByText('Churrasco').first()); await wait(650);
  await toque(page.getByText('Cerveza nacional').first()); await wait(900);
  const prop = page.getByText(/Propina/).last();
  await caja('propina', prop);
  await toque(page.getByRole('button', { name: 'Factura', exact: true })); await wait(700);
  await caja('cobrar', page.getByRole('button', { name: /^Cobrar \$/ }));
}, 0.05, {
  preparar: async () => {
    await page.goto(FRONT + '/restaurant/cobro?orden=' + ORDEN, { waitUntil: 'networkidle' });
    await page.getByText('Churrasco').first().waitFor({ timeout: 30000 });
    await wait(1000);
    await caja('churrasco', page.getByText('Churrasco').first());
    await caja('cerveza', page.getByText('Cerveza nacional').first());
    await caja('hamburguesa', page.getByText('Hamburguesa sencilla').first());
    const c = cajas.churrasco; await moverXY(c.x + 200, c.y + 60, 200);
  },
});

await parte('pago', async () => {
  await toque(page.getByRole('button', { name: /^Cobrar \$/ }));
  await dialogo().getByText('Agregar otra forma de pago').waitFor();
  await wait(700);
  await toque(dialogo().getByRole('button', { name: /^Cobrar/ }).last());
  await page.getByText('Venta cobrada').waitFor({ timeout: 30000 });
  await wait(1300);
}, 0.05);

let doc = null;
await parte('factura', async () => {
  await wait(3000);
}, 0.05, {
  preparar: async () => {
    doc = await ultimaVentaPos();
    if (!doc) throw new Error('No encontré la venta');
    anotar('ventas', doc);
    await sellar(doc);
    await moverXY(1250, 790, 200);
    await page.goto(FRONT + '/sales/invoicing/' + doc, { waitUntil: 'networkidle' });
    await page.getByText('Sellado por Hacienda').waitFor({ timeout: 30000 });
    await wait(700);
    await caja('selladoTit', page.getByText('Sellado por Hacienda').first());
  },
});

// Fuera de cámara: se cobra lo que quedó (el churrasco y la cerveza) para no dejar la mesa abierta en la demo.
if (!PRUEBA || process.argv.includes('--cerrar')) {
  try {
    await page.goto(FRONT + '/restaurant/cobro?orden=' + ORDEN, { waitUntil: 'networkidle' });
    await page.getByText('Churrasco').first().waitFor({ timeout: 30000 });
    await wait(1200);
    await page.getByRole('button', { name: /^Cobrar \$/ }).click();
    await dialogo().getByText('Agregar otra forma de pago').waitFor();
    await wait(600);
    await dialogo().getByRole('button', { name: /^Cobrar/ }).last().click();
    await page.getByText('Venta cobrada').waitFor({ timeout: 30000 });
    const resto = await ultimaVentaPos();
    if (resto) anotar('ventas', resto);
    console.log('resto cobrado');
  } catch (err) { console.log('no se pudo cobrar el resto:', err.message); }
}

await g.terminar();
escribir('cajas.json', { viewport: { width: 1280, height: 800 }, escala: 2, doc, cajas });
console.log('cajas:', JSON.stringify(cajas));
