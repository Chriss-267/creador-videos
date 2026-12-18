// Graba el recorrido de Facturación en Greener LOCAL (empresa demo "Comercial El Roble").
// Antes: `node scripts/demo-facturacion.mjs preparar` (una vez) y el backend con RESEND_API_KEY vacío, para que
// las pruebas no manden correos. Cada toma limpia la demo al empezar y al terminar.
// Uso: node scripts/grabar-facturacion.mjs --modulo=facturacion [--prueba]
//      (--prueba = sin screencast, solo una captura al final de cada parte)
import { execFileSync } from 'node:child_process';
import { MODULO, REC_DIR, leer } from './modulo.mjs';
import { crearGrabador } from './grabador.mjs';
import { sellar } from './demo-sql.mjs';

if (MODULO !== 'facturacion') throw new Error('Este recorrido es de Facturación: corre con --modulo=facturacion');
const PRUEBA = process.argv.includes('--prueba');
const limpiar = () => execFileSync('node', ['scripts/demo-facturacion.mjs', 'limpiar'], { stdio: 'inherit' });

const guion = leer('guion.json');
let voz = null;
try { voz = leer('voz.json'); } catch { /* sin voz todavía: se estima por palabras */ }

limpiar();
const g = await crearGrabador({
  outDir: REC_DIR, guion, voz, prueba: PRUEBA,
  // Lo que solo existe en desarrollo (modo simulado) no sale en el video.
  ocultar: ['Modo simulado (desarrollo)', 'Simular rechazo (pruebas)'],
});
const { page, FRONT, wait, mover, clic, tecla, escribir, elegir, scrollMain, parte } = g;

// Campo de formulario por su etiqueta visible (FieldLabel va justo antes del input).
const campo = (label) => page.locator(`xpath=//*[normalize-space(text())="${label}"]/following::input[1]`);
const idDeUrl = () => page.url().split('/').pop();

// ── Preparación (no se graba): documentos para que el listado, los rechazos y las acciones tengan qué mostrar ──
async function emitir({ cliente, productos }) {
  await page.goto(FRONT + '/sales/invoicing/create', { waitUntil: 'networkidle' });
  if (cliente) {
    await campo('Cliente').click(); await page.keyboard.type(cliente, { delay: 20 }); await wait(700);
    await page.getByRole('option', { name: new RegExp(cliente) }).first().click({ timeout: 8000 }).catch(async (e) => { await page.screenshot({ path: 'research/fallo-cliente.png' }); throw e; }); await wait(500);
  }
  for (const [i, p] of productos.entries()) {
    await page.getByRole('button', { name: 'Agregar producto' }).click(); await wait(300);
    await page.locator('input[placeholder="Producto..."]').last().click();
    await page.keyboard.type(p.buscar, { delay: 20 }); await wait(700);
    await page.getByRole('option', { name: new RegExp(p.buscar) }).first().click(); await wait(400);
    const cant = page.locator('tbody tr').nth(i).locator('input[type="number"]').first();
    await cant.fill(String(p.cantidad)); await wait(200);
  }
  await page.keyboard.press('Control+s');
  await page.getByRole('button', { name: 'Facturar' }).waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: 'Facturar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Facturar' }).click();
  await page.getByRole('button', { name: 'Descargar PDF' }).waitFor({ timeout: 30000 });
  return idDeUrl();
}

const facturaRetorno = await emitir({ cliente: 'Fernanda', productos: [{ buscar: 'Aceite', cantidad: 3 }, { buscar: 'Arroz', cantidad: 2 }] });
const facturaAnular = await emitir({ cliente: 'Rivas', productos: [{ buscar: 'Azúcar', cantidad: 6 }] });
const facturaCf = await emitir({ cliente: null, productos: [{ buscar: 'Café', cantidad: 2 }] });
for (const id of [facturaRetorno, facturaAnular, facturaCf]) await sellar(id);
// Un CCF rechazado, con el botón de pruebas (en producción el rechazo lo da Hacienda).
const ccfRechazado = await emitir({ cliente: 'Ferretería', productos: [{ buscar: 'Café', cantidad: 12 }] });
// El grabador ya lo oculta (no debe salir en el video), así que se pulsa por JavaScript.
await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent.includes('Simular rechazo')));
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Simular rechazo')).click());
await wait(1500);
console.log('preparados:', { facturaRetorno, facturaAnular, facturaCf, ccfRechazado });

await page.goto(FRONT + '/', { waitUntil: 'load' });
await page.getByText('Accesos Directos').waitFor({ timeout: 30000 });
await wait(800);
await g.empezar();

// ── Recorrido ──
await parte('menu', async () => {
  await wait(300);
  await clic(page.locator('header button').first());
  await wait(700);
  await clic(page.getByText('Ventas', { exact: true }).first());
  await wait(800);
  await mover(page.getByText(/^Rechazos de Haci/).first(), 600); await wait(500);
  await mover(page.getByText('Eventos de retorno', { exact: true }).first(), 500); await wait(400);
  await clic(page.getByText('Facturación', { exact: true }).first());
  await page.getByRole('columnheader', { name: 'Cliente' }).waitFor();
});

await parte('listado', async () => {
  await wait(300);
  for (const col of ['Cliente', 'Tipo', 'Fecha de emisión', 'Total']) { await mover(page.locator('th', { hasText: col }).first(), 500); await wait(450); }
  await mover(page.getByText('Sellado').first(), 600); await wait(1200);
  await tecla('Control+b', 'Ctrl + B');
  await page.keyboard.type('maría', { delay: 110 });
  await wait(1600);
  await page.locator('input[placeholder^="Buscar... (Ctrl+B)"]').fill('');
  await wait(500);
  await clic(page.locator('[aria-label="Filtros"]').first());
  await wait(1800);
  // El menú de filtros se cierra con un clic fuera (Escape no le llega).
  await clic(page.locator('th', { hasText: 'Código' }).first());
  await wait(400);
});

await parte('nuevo', async () => {
  await wait(300);
  await tecla('Alt+n', 'Alt + N');
  await page.getByText('Nuevo documento').first().waitFor();
  await wait(700);
  await elegir(campo('Cliente'), 'Esperanza', /Esperanza/);
  await wait(500);
  await mover(campo('Tipo de documento'), 600); await wait(700);
  await mover(campo('Condición de pago'), 600); await wait(500);
});

await parte('credito', async () => {
  await mover(campo('Días de crédito'), 600);
  await wait(1500);
  await escribir(campo('Días de crédito'), '45', 160);
  await wait(800);
});

await parte('lineas', async () => {
  await scrollMain(560, 1000);
  await wait(300);
  await clic(page.getByRole('button', { name: 'Agregar producto' }));
  await elegir(page.locator('input[placeholder="Producto..."]').last(), 'Café', /Café molido/);
  await escribir(page.locator('tbody tr').nth(0).locator('input[type="number"]').first(), '10', 140);
  await clic(page.getByRole('button', { name: 'Agregar producto' }));
  await elegir(page.locator('input[placeholder="Producto..."]').last(), 'Azúcar', /Azúcar/);
  await escribir(page.locator('tbody tr').nth(1).locator('input[type="number"]').first(), '20', 140);
  await mover(page.getByText('Escribes los precios con IVA incluido', { exact: false }), 600);
  await wait(900);
  await mover(page.locator('tbody tr').nth(0).locator('input[type="number"]').nth(2), 600);
  await wait(600);
});

await parte('guardar', async () => {
  await tecla('Control+s', 'Ctrl + S');
  await page.getByRole('button', { name: 'Facturar' }).waitFor({ timeout: 20000 });
  await wait(900);
  await mover(page.getByRole('button', { name: 'Enviar borrador al cliente' }), 700);
});

let ccfNuevo;
await parte('facturar', async () => {
  await wait(300);
  await clic(page.getByRole('button', { name: 'Facturar' }));
  await page.getByRole('dialog').getByRole('button', { name: 'Facturar' }).waitFor({ timeout: 20000 });
  await wait(1800);
  await clic(page.getByRole('dialog').getByRole('button', { name: 'Facturar' }));
  await page.getByRole('button', { name: 'Descargar PDF' }).waitFor({ timeout: 30000 });
  ccfNuevo = idDeUrl();
  // Sello de prueba de inmediato: en local no hay Hacienda y el recuadro de pendiente dice SIMULADO.
  await sellar(ccfNuevo);
});

await parte('sello', async () => {
  // La vista se refresca sola cada 3 s mientras espera el sello.
  await page.getByText('Sellado por Hacienda').waitFor({ timeout: 20000 });
  await wait(300);
  await mover(page.getByText('Sellado por Hacienda'), 700);
  await wait(1200);
  await mover(page.getByRole('button', { name: 'Descargar PDF' }), 600);
});

await parte('rechazos', async () => {
  await clic(page.getByText(/^Rechazos de Haci/).first());
  await page.getByText('Motivo del rechazo').waitFor({ timeout: 20000 });
  await wait(900);
  await clic(page.getByRole('row').filter({ hasText: 'Ferretería San Miguel' }).first());
  await wait(1500);
  await mover(page.getByText('Observaciones de Hacienda').first(), 600);
  await wait(800);
  await mover(page.locator('header button').filter({ has: page.locator('[data-testid="NotificationsNoneIcon"], [data-testid="NotificationsIcon"]') }).first().or(page.locator('header [aria-label*="otific"]').first()), 700);
});

await parte('reintentar', async () => {
  await clic(page.getByRole('button', { name: /Ir al documento/ }).first());
  await page.getByText(/Rechazado por Hacienda/).waitFor({ timeout: 20000 });
  await wait(600);
  await mover(page.getByText(/Rechazado por Hacienda/).first(), 700);
  await wait(1500);
  await clic(page.getByRole('button', { name: 'Corregir y reintentar' }));
  await wait(1600);
  await clic(page.getByRole('dialog').getByRole('button', { name: 'Reintentar' }));
  await wait(500);
  await sellar(ccfRechazado);
  await page.getByText('Sellado por Hacienda').waitFor({ timeout: 20000 });
  await wait(800);
  await mover(page.getByText('Sellado por Hacienda'), 600);
});

await parte('nc', async () => {
  await page.goto(`${FRONT}/sales/invoicing/${ccfNuevo}`, { waitUntil: 'networkidle' });
  await wait(600);
  await clic(page.getByRole('button', { name: 'Crear nota de crédito' }));
  await wait(1200);
  await clic(page.getByRole('dialog').getByRole('button').last());
  await page.getByText(/Nota de Crédito|NC-/).first().waitFor({ timeout: 20000 });
  await wait(1200);
  await scrollMain(500, 900);
});

await parte('retorno', async () => {
  await page.goto(`${FRONT}/sales/invoicing/${facturaRetorno}`, { waitUntil: 'networkidle' });
  await wait(600);
  await clic(page.getByRole('button', { name: 'Crear retorno' }));
  await wait(1200);
  await clic(page.getByRole('dialog').getByRole('button').last());
  await page.getByText('Total a retornar').waitFor({ timeout: 20000 });
  await wait(1000);
  await mover(page.getByText('Total a retornar'), 700);
});

await parte('anular', async () => {
  await page.goto(`${FRONT}/sales/invoicing/${facturaAnular}`, { waitUntil: 'networkidle' });
  await wait(600);
  await clic(page.getByRole('button', { name: 'Invalidar' }));
  await page.getByRole('dialog').waitFor();
  await wait(1000);
  await mover(page.getByRole('dialog').getByText(/Tipo de invalidación|Tipo de anulación/).first(), 600);
  await wait(900);
  await mover(page.getByRole('dialog').getByText(/Tienes hasta/).first(), 700);
  await wait(1500);
  await page.keyboard.press('Escape');
});

await parte('cierre', async () => {
  await page.goto(FRONT + '/sales/invoicing', { waitUntil: 'networkidle' });
  await wait(500);
  await mover(page.locator('a[href$="/ayuda/facturacion"]'), 700);
  await wait(500);
  await page.goto(FRONT + '/ayuda/facturacion', { waitUntil: 'networkidle' });
  await page.getByText('Aquí emites tus documentos').waitFor();
  await wait(800);
  await scrollMain(400, 1200);
}, 1.5);

await g.terminar();
limpiar();
