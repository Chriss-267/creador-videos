// Graba el recorrido del Punto de venta y el cierre de caja en Greener LOCAL (empresa demo "Comercial El Roble").
// Antes: `node scripts/demo-facturacion.mjs preparar` y `node scripts/demo-pos.mjs preparar` (una vez cada uno), y
// el backend con RESEND_API_KEY vacío para que las ventas de prueba no manden correos. Cada toma limpia la demo
// al empezar y al terminar: sin turnos, sin equipos registrados, sin ventas del POS.
// Uso: node scripts/grabar-punto-de-venta.mjs --modulo=punto-de-venta [--prueba]
import { execFileSync } from 'node:child_process';
import { MODULO, REC_DIR, leer } from './modulo.mjs';
import { crearGrabador } from './grabador.mjs';

if (MODULO !== 'punto-de-venta') throw new Error('Este recorrido es del Punto de venta: corre con --modulo=punto-de-venta');
const PRUEBA = process.argv.includes('--prueba');
const limpiar = () => execFileSync('node', ['scripts/demo-pos.mjs', 'limpiar'], { stdio: 'inherit' });

const guion = leer('guion.json');
let voz = null;
try { voz = leer('voz.json'); } catch { /* sin voz todavía: se estima por palabras */ }

limpiar();
const g = await crearGrabador({ outDir: REC_DIR, guion, voz, prueba: PRUEBA });
const { page, FRONT, wait, mover, clic, tecla, escribir, scrollMain, parte } = g;
const dialogo = () => page.getByRole('dialog').last();
const tarjeta = (nombre) => page.locator('[data-enter-cobra]').filter({ hasText: nombre }).first();
const menuCaja = async (opcion) => {
  await clic(page.getByRole('button', { name: /TURNO-/ }).first());
  await wait(600);
  await clic(page.getByRole('menuitem').filter({ hasText: opcion }).first());
};

// El conteo del cierre: billetes y monedas que suman exactamente lo esperado (de mayor a menor).
const DENOMINACIONES = [
  ['billetes', '$20', 2000], ['billetes', '$10', 1000], ['billetes', '$5', 500], ['billetes', '$1', 100],
  ['monedas', '$0.25', 25], ['monedas', '$0.10', 10], ['monedas', '$0.05', 5], ['monedas', '$0.01', 1],
];
function conteoPara(centavos) {
  const out = [];
  for (const [tipo, valor, c] of DENOMINACIONES) {
    const n = Math.floor(centavos / c);
    if (n) { out.push({ etiqueta: `Cantidad de ${tipo} de ${valor}`, n }); centavos -= n * c; }
  }
  return out;
}

// ── Preparación (no se graba): el recorrido empieza en el inicio, con la sesión iniciada ──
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
  await clic(page.getByText('Punto de venta', { exact: true }).first());
  await page.getByText('¿En qué caja está este equipo?').waitFor();
});

await parte('equipo', async () => {
  await wait(500);
  await escribir(page.getByPlaceholder(/PC mostrador/), 'PC mostrador', 70);
  await wait(400);
  await clic(page.getByText('Caja 1', { exact: true }).first());
  await wait(900);
  await clic(page.getByRole('button', { name: 'Guardar caja del equipo' }));
  await page.getByRole('button', { name: /Abrir con/ }).waitFor();
});

await parte('abrir', async () => {
  await wait(700);
  await mover(page.getByText(/Fondo de apertura/).first(), 600);
  await wait(500);
  await clic(dialogo().getByRole('button', { name: '$50.00' }));
  await wait(900);
  await mover(dialogo().getByText(/Entra al efectivo esperado/), 700);
  await wait(1200);
  await clic(page.getByRole('button', { name: /Abrir con/ }));
  await page.getByPlaceholder(/Buscar producto/).waitFor();
});

await parte('productos', async () => {
  await wait(400);
  await clic(tarjeta('Huevos'));
  await wait(500);
  await clic(tarjeta('Pan francés'));
  await wait(500);
  await clic(page.getByRole('button', { name: 'Bebidas', exact: true }));
  await wait(700);
  await clic(tarjeta('Gaseosa'));
  await wait(500);
  await clic(page.getByRole('button', { name: 'Todas', exact: true }));
  await wait(400);
  await escribir(page.getByPlaceholder(/Buscar producto/), 'café', 110);
  await wait(900);
  await clic(tarjeta('Café molido'));
  await wait(500);
  // Búsqueda limpia: con texto en el buscador, Enter busca en vez de cobrar.
  await clic(page.getByRole('button', { name: 'Limpiar búsqueda' }));
  await wait(300);
});

await parte('lineas', async () => {
  await wait(300);
  // El "+" de la línea del pan (en el ticket, no la tarjeta del catálogo): suma uno.
  const fila = page.locator('div').filter({ has: page.getByText('Pan francés (10 unidades)', { exact: true }) })
    .filter({ has: page.locator('[data-testid="AddIcon"]') }).last();
  await clic(fila.locator('button:has([data-testid="AddIcon"])'));
  await wait(900);
  await mover(page.getByText(/\$1\.50 c\/u/).first(), 700);
  await wait(1300);
  await mover(page.getByText('desc.', { exact: true }).first(), 600);
  await wait(1500);
});

await parte('cliente', async () => {
  await wait(300);
  await mover(page.getByText('Factura', { exact: true }).first(), 600);
  await wait(900);
  // El campo muestra "Consumidor final" como valor: se selecciona y se escribe encima. El POS devuelve el foco
  // al buscador de productos (por el escáner), así que tras el clic visible se enfoca el campo explícitamente.
  const campoCliente = page.locator('xpath=//p[normalize-space(.)="Cliente"]/following::input[@role="combobox"][1]');
  await clic(campoCliente);
  await campoCliente.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Esperanza', { delay: 90 });
  await wait(800);
  await clic(page.getByRole('option', { name: /Distribuidora La Esperanza/ }).first());
  await wait(1000);
  await mover(page.getByRole('button', { name: 'CCF', exact: true }), 600);
  await wait(1200);
});

await parte('cobrar', async () => {
  await wait(300);
  await clic(page.getByRole('button', { name: /^Cobrar \$/ }));
  await dialogo().getByText('Agregar otra forma de pago').waitFor();
  await wait(1200);
  await clic(dialogo().getByRole('button', { name: '$20.00' }).first());
  await wait(900);
  await mover(dialogo().getByText('Su cambio'), 600);
  await wait(1500);
  await mover(dialogo().getByText('Tarjeta crédito', { exact: true }), 700);
  await wait(1500);
});

await parte('cobrada', async () => {
  await clic(dialogo().getByRole('button', { name: /^Cobrar/ }));
  await page.getByText('Venta cobrada').waitFor({ timeout: 30000 });
  await wait(900);
  await mover(dialogo().getByText('Cambio para el cliente'), 600);
  await wait(1100);
  await mover(dialogo().getByRole('button', { name: 'Ver ticket' }), 600);
  await wait(900);
  await clic(dialogo().getByRole('button', { name: 'Nueva venta' }));
  await wait(500);
});

await parte('gasto', async () => {
  await wait(300);
  await menuCaja('Registrar gasto');
  await dialogo().getByText('Monto que sale').waitFor();
  await wait(500);
  await escribir(dialogo().getByPlaceholder('0.00'), '4.50', 120);
  await wait(400);
  await escribir(dialogo().getByPlaceholder(/Hielo, bolsas/), 'Hielo para la hielera', 70);
  await wait(700);
  await clic(dialogo().getByRole('button', { name: /^Registrar/ }));
  await wait(1200);
});

// El resumen tarda en traer sus números: la apertura y la carga quedan fuera del video (`preparar`).
await parte('resumen', async () => {
  await wait(500);
  await mover(page.getByText('Ventas en efectivo').first(), 600);
  await wait(800);
  await mover(page.getByText('Gastos y retiros').first(), 600);
  await wait(800);
  await mover(page.getByText('Debería haber').first(), 600);
}, 0.6, {
  preparar: async () => {
    await menuCaja('Resumen del turno');
    await page.getByText('Debería haber').first().waitFor();
    await page.waitForFunction(() => !/Debería haber\s*—/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
    await wait(600);
  },
});

let esperado = 0;
await parte('contar', async () => {
  await clic(page.getByRole('button', { name: 'Cerrar caja' }).first());
  await dialogo().getByText('Total contado').waitFor();
  esperado = Number((await dialogo().getByText(/Esperado \$/).first().innerText()).replace(/[^0-9.]/g, ''));
  await wait(700);
  for (const { etiqueta, n } of conteoPara(Math.round(esperado * 100))) {
    await escribir(dialogo().getByLabel(etiqueta, { exact: true }), String(n), 160);
    await wait(350);
  }
  await wait(500);
  await mover(dialogo().getByText('Total contado'), 600);
  await wait(800);
});

await parte('resultado', async () => {
  await clic(dialogo().getByRole('button', { name: /^Cerrar caja ·/ }));
  await page.getByText('Caja cerrada').waitFor({ timeout: 20000 });
  await wait(900);
  await mover(dialogo().getByText(/Efectivo esperado/), 700);
  await wait(1300);
  await mover(dialogo().getByRole('button', { name: 'Descargar PDF' }), 600);
  await wait(1200);
  await clic(dialogo().getByRole('button', { name: 'Listo' }));
});

await parte('gerencia', async () => {
  await wait(400);
  await mover(page.getByText('TURNO-0001').first(), 700);
  await wait(800);
  await mover(page.getByRole('columnheader', { name: 'Arqueo' }), 700);
  await wait(800);
}, 0.6, {
  preparar: async () => {
    await page.goto(FRONT + '/sales/cash-closings', { waitUntil: 'networkidle' });
    await page.getByText('TURNO-0001').first().waitFor();
    await wait(500);
  },
});

await parte('cierre', async () => {
  await mover(page.locator('a[href$="/ayuda/punto-de-venta#cierres-de-caja-gerencia"]'), 700);
  await wait(500);
  await page.goto(FRONT + '/ayuda/punto-de-venta', { waitUntil: 'networkidle' });
  await page.getByText('El punto de venta es la pantalla de mostrador').waitFor();
  await wait(800);
  await scrollMain(400, 1200);
}, 1.5);

console.log('esperado al cerrar:', esperado);
await g.terminar();
limpiar();
