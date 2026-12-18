// Graba las PANTALLAS REALES del anuncio de restaurante en Greener LOCAL (dueño demo Mario Hernández):
// mapa de mesas → abrir cuenta → platillos con foto → indicación para cocina → enviar a cocina → cobro de otra
// mesa con cortesía y Factura → documento sellado.
// Antes: demo-restaurante.mjs "preparar" y "mesas"; back y front locales.
// Uso: GREENER_VIEW=1280x800@2 node scripts/grabar-restaurante.mjs --modulo=anuncio-restaurante [--prueba]
import fs from 'node:fs';
import { REC_DIR, escribir } from './modulo.mjs';
import { crearGrabador } from './grabador.mjs';
import { sellar, ultimaVentaPos } from './demo-sql.mjs';
import { anotar, ESTADO_REST } from './demo-restaurante.mjs';

if (process.env.GREENER_VIEW !== '1280x800@2') throw new Error('Corre con GREENER_VIEW=1280x800@2');
const PRUEBA = process.argv.includes('--prueba');
const { clave } = JSON.parse(fs.readFileSync('research/demo-pyme-estado.json', 'utf8'));
const estado = JSON.parse(fs.readFileSync(ESTADO_REST, 'utf8'));
const CUENTA_COBRO = estado.cuentaCobro; // la de la mesa T10 (demo-restaurante.mjs mesas T10)
if (!CUENTA_COBRO) throw new Error('Falta la cuenta a cobrar: node scripts/demo-restaurante.mjs mesas T10');
const MESA = process.env.MESA ?? 'T4';

// Duración mínima de cada toma (s): el montaje la acomoda a su frase.
const PARTES = { mapa: 2.6, orden: 3.4, indicacion: 3.2, cocina: 2.4, cobro: 4.2, pago: 2.6, factura: 3.0 };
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
// Avisos (snackbars) fuera: el anuncio cuenta la historia con su propio texto. Cursor invisible: el dedo lo dibuja el montaje.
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

// ── Preparación (no se graba): este navegador queda como equipo de la Caja 1, con su turno abierto ──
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

// ── Recorrido ──
await parte('mapa', async () => {
  await wait(700);
  await toque(page.getByText(MESA, { exact: true }).first());
  await wait(900);
  await caja('panel', page.getByRole('button', { name: /Abrir cuenta nueva/ }));
  await toque(page.getByRole('button', { name: /Abrir cuenta nueva/ }));
}, 0.05);

await parte('orden', async () => {
  const tile = (n) => page.getByText(n, { exact: true }).first();
  await toque(tile('Pupusa revuelta')); await wait(450);
  await toque(tile('Pupusa revuelta'), 20); await wait(450);
  await toque(tile('Pupusa revuelta'), 20); await wait(500);
  await toque(tile('Horchata')); await wait(450);
  await toque(tile('Horchata'), 20); await wait(500);
  await toque(tile('Churrasco')); await wait(800);
}, 0.05, {
  preparar: async () => {
    await page.waitForURL(/\/restaurant\/orders\//, { timeout: 60000 });
    anotar('cuentas', page.url().split('/').pop());
    await page.getByText('Pupusa revuelta', { exact: true }).first().waitFor({ timeout: 30000 });
    await fotosListas();
    await wait(600);
  },
});

await parte('indicacion', async () => {
  // Toca el renglón de las pupusas → modal → chip de indicación → Listo.
  await toque(page.locator('[data-linea]').filter({ hasText: 'Pupusa revuelta' }).getByText('Pupusa revuelta').first());
  await dialogo().waitFor();
  await wait(700);
  await caja('modal', dialogo());
  const preferido = dialogo().getByRole('button', { name: 'Salsa aparte', exact: true });
  const chip = (await preferido.count()) ? preferido.first() : dialogo().getByRole('button', { name: /Sin chile|Poco picante|Sin cebolla/ }).first();
  await toque(chip); await wait(600);
  await toque(dialogo().getByRole('button', { name: 'Listo' })); await wait(700);
}, 0.05);

await parte('cocina', async () => {
  await toque(page.getByRole('button', { name: /Enviar a cocina/ }));
  await wait(1400);
}, 0.05);

await parte('cobro', async () => {
  await wait(500);
  // Dividir: esta persona no paga la ensalada.
  await toque(page.getByText('Ensalada de pollo').first()); await wait(500);
  // Cortesía en 1 de los 2 flanes.
  const filaFlan = page.locator('div').filter({ hasText: /Flan de caramelo/ }).getByRole('button', { name: 'Aplicar descuento al platillo' }).last();
  await toque(filaFlan); await dialogo().waitFor(); await wait(500);
  await toque(dialogo().getByRole('button', { name: /Cortesía/ }).first()); await wait(350);
  const menos = dialogo().getByRole('button', { name: 'Una unidad menos' });
  if (await menos.isEnabled()) { await toque(menos); await wait(300); }
  const motivo = dialogo().locator('textarea:visible, input[type=text]:visible').last();
  if (await motivo.count()) { await toque(motivo); await page.keyboard.type('Cumpleaños', { delay: 55 }); await wait(250); }
  await toque(dialogo().getByRole('button', { name: 'Aplicar' })); await wait(900);
  await toque(page.getByRole('button', { name: 'Factura', exact: true })); await wait(700);
}, 0.05, {
  preparar: async () => {
    await page.goto(FRONT + '/restaurant/cobro?orden=' + CUENTA_COBRO, { waitUntil: 'networkidle' });
    await page.getByText('Churrasco').first().waitFor({ timeout: 30000 });
    await wait(900);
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

await g.terminar();
escribir('cajas.json', { viewport: { width: 1280, height: 800 }, escala: 2, doc, cajas });
console.log('cajas:', Object.keys(cajas).join(', '));
