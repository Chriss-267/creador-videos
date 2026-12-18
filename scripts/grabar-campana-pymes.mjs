// Graba el video de CAMPAÑA para pymes en Greener LOCAL, con el dueño demo "Mario Hernández" (demo-pyme.mjs) en
// Comercial El Roble: una factura desde la oficina, una venta en el punto de venta y el listado de lo vendido.
// Antes (una vez): demo-facturacion.mjs, demo-pos.mjs y demo-pyme.mjs preparar; backend con RESEND_API_KEY vacío.
// Cada toma limpia las ventas y turnos de la anterior.
// Uso: node scripts/grabar-campana-pymes.mjs --modulo=campana-pymes [--prueba]
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { MODULO, REC_DIR, leer } from './modulo.mjs';
import { crearGrabador } from './grabador.mjs';
import { sellar, ultimaVentaPos } from './demo-sql.mjs';

if (MODULO !== 'campana-pymes') throw new Error('Este recorrido es el de pymes: corre con --modulo=campana-pymes');
const PRUEBA = process.argv.includes('--prueba');
const estado = JSON.parse(fs.readFileSync('research/demo-pyme-estado.json', 'utf8'));
const limpiar = () => {
  execFileSync('node', ['scripts/demo-pos.mjs', 'limpiar'], { stdio: 'inherit' });
  execFileSync('node', ['scripts/demo-facturacion.mjs', 'limpiar'], { stdio: 'inherit' });
};

const guion = leer('guion.json');
let voz = null;
try { voz = leer('voz.json'); } catch { /* sin voz todavía: se estima por palabras */ }

limpiar();
const g = await crearGrabador({
  outDir: REC_DIR, guion, voz, prueba: PRUEBA,
  usuario: 'mario@elroble.example.com', clave: estado.clave,
  ocultar: ['Modo simulado (desarrollo)', 'Simular rechazo (pruebas)'],
});
const { page, FRONT, wait, mover, clic, elegir, escribir, parte } = g;
const campo = (label) => page.locator(`xpath=//*[normalize-space(text())="${label}"]/following::input[1]`);
const tarjeta = (nombre) => page.locator('[data-enter-cobra]').filter({ hasText: nombre }).first();
const dialogo = () => page.getByRole('dialog').last();

// ── Preparación (no se graba): el equipo del POS registrado y la caja abierta, para que la venta sea directa ──
await page.goto(FRONT + '/sales/pos', { waitUntil: 'load' });
await page.getByText('¿En qué caja está este equipo?').waitFor({ timeout: 30000 });
await page.getByPlaceholder(/PC mostrador/).fill('PC mostrador');
await page.getByText('Caja 1', { exact: true }).first().click();
await page.getByRole('button', { name: 'Guardar caja del equipo' }).click();
await page.getByRole('button', { name: '$50.00' }).click();
await page.getByRole('button', { name: /Abrir con/ }).click();
await page.getByPlaceholder(/Buscar producto/).waitFor({ timeout: 20000 });
await page.goto(FRONT + '/sales/invoicing', { waitUntil: 'networkidle' });
await wait(1200);
await g.empezar();

// ── Recorrido ──
await parte('cliente', async () => {
  await wait(300);
  await elegir(campo('Cliente'), 'Esperanza', /Esperanza/);
  await wait(500);
  await mover(campo('Tipo de documento'), 600);
  await wait(800);
}, 0.6, {
  // Fuera del video: el formulario nuevo tarda en cargar la primera vez.
  preparar: async () => {
    await page.getByRole('button', { name: 'Nuevo' }).or(page.getByRole('link', { name: 'Nuevo' })).first().click();
    await page.getByText('Nuevo documento').first().waitFor();
    await campo('Cliente').waitFor();
    await wait(700);
  },
});

await parte('productos', async () => {
  await g.scrollMain(560, 900);
  await wait(200);
  await clic(page.getByRole('button', { name: 'Agregar producto' }));
  await elegir(page.locator('input[placeholder="Producto..."]').last(), 'Café', /Café molido/);
  await escribir(page.locator('tbody tr').nth(0).locator('input[type="number"]').first(), '12', 140);
  await clic(page.getByRole('button', { name: 'Agregar producto' }));
  await elegir(page.locator('input[placeholder="Producto..."]').last(), 'Aceite', /Aceite/);
  await escribir(page.locator('tbody tr').nth(1).locator('input[type="number"]').first(), '24', 140);
  await wait(400);
  await mover(page.getByText(/Total a pagar|Total/).last(), 600);
  await wait(600);
});

let doc = null;
await parte('emitir', async () => {
  await wait(300);
  await clic(page.getByRole('button', { name: 'Facturar' }));
  await dialogo().getByRole('button', { name: 'Facturar' }).waitFor({ timeout: 20000 });
  await wait(900);
  await clic(dialogo().getByRole('button', { name: 'Facturar' }));
  await wait(500);
}, 0.6, {
  // Fuera del video: guardar el borrador recarga la pantalla del documento.
  preparar: async () => {
    await page.keyboard.press('Control+s');
    await page.getByRole('button', { name: 'Facturar' }).waitFor({ timeout: 20000 });
    await wait(700);
  },
});

await parte('sellada', async () => {
  await wait(400);
  await mover(page.getByText('Sellado por Hacienda'), 700);
  await wait(1100);
  await mover(page.getByRole('button', { name: 'Descargar PDF' }), 600);
  await wait(500);
}, 0.6, {
  // Fuera del video: la emisión y, como en local no hay Hacienda, el sello de prueba (la vista se refresca sola).
  preparar: async () => {
    await page.getByRole('button', { name: 'Descargar PDF' }).waitFor({ timeout: 30000 });
    doc = page.url().split('/').pop();
    await sellar(doc);
    await page.getByText('Sellado por Hacienda').waitFor({ timeout: 20000 });
    await wait(400);
  },
});

await parte('pos', async () => {
  await wait(300);
  for (const p of ['Huevos', 'Pan francés', 'Leche entera', 'Café molido']) { await clic(tarjeta(p)); await wait(380); }
  await wait(400);
  await clic(page.getByRole('button', { name: /^Cobrar \$/ }));
  await dialogo().getByText('Agregar otra forma de pago').waitFor();
  await wait(500);
}, 0.6, {
  preparar: async () => {
    await page.goto(FRONT + '/sales/pos', { waitUntil: 'networkidle' });
    await page.getByPlaceholder(/Buscar producto/).waitFor({ timeout: 20000 });
    await wait(600);
  },
});

await parte('cobro', async () => {
  await clic(dialogo().getByRole('button', { name: '$20.00' }).first());
  await wait(800);
  await mover(dialogo().getByText('Su cambio'), 500);
  await wait(500);
  await clic(dialogo().getByRole('button', { name: /^Cobrar/ }));
  await page.getByText('Venta cobrada').waitFor({ timeout: 30000 });
  await wait(500);
  await mover(dialogo().getByText('Cambio para el cliente'), 500);
  await wait(800);
});

await parte('control', async () => {
  await wait(500);
  await mover(page.getByRole('row').nth(1), 700);
  await wait(800);
  await mover(page.getByText('Sellado').first(), 600);
  await wait(900);
  await mover(page.getByRole('row').nth(2), 600);
  await wait(900);
}, 1.2, {
  // La venta del POS también con su sello de prueba, y el listado de Facturación ya cargado.
  preparar: async () => {
    const venta = await ultimaVentaPos();
    if (venta) await sellar(venta);
    await page.goto(FRONT + '/sales/invoicing', { waitUntil: 'networkidle' });
    await page.getByText('Sellado').first().waitFor({ timeout: 20000 });
    await wait(600);
  },
});

await g.terminar();
limpiar();
