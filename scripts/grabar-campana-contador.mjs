// Graba el video de CAMPAÑA para contadores en Greener LOCAL, con la contadora demo "Andrea Rivas" del
// despacho demo (ver demo-contador.mjs): elige un cliente, le carga ventas y compras, saca libros y anexos,
// pasa a otro cliente y factura para un tercero.
// Antes (una vez): demo-facturacion.mjs preparar, demo-pos.mjs preparar y demo-contador.mjs preparar; backend
// con RESEND_API_KEY vacío. Cada toma limpia lo que cargó la anterior.
// Uso: node scripts/grabar-campana-contador.mjs --modulo=campana-contador [--prueba]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { MODULO, REC_DIR, leer } from './modulo.mjs';
import { crearGrabador } from './grabador.mjs';
import { sellar } from './demo-sql.mjs';

if (MODULO !== 'campana-contador') throw new Error('Este recorrido es el de contadores: corre con --modulo=campana-contador');
const PRUEBA = process.argv.includes('--prueba');
const CARPETA = path.resolve('research', 'demo-contador', 'Ferreteria San Jacinto - Octubre 2026');
const estado = JSON.parse(fs.readFileSync('research/demo-contador-estado.json', 'utf8'));
const limpiar = () => {
  execFileSync('node', ['scripts/demo-contador.mjs', 'limpiar'], { stdio: 'inherit' });
  execFileSync('node', ['scripts/demo-facturacion.mjs', 'limpiar'], { stdio: 'inherit' });
};
const archivos = (sub) => fs.readdirSync(path.join(CARPETA, sub)).map((f) => path.join(CARPETA, sub, f));

const guion = leer('guion.json');
let voz = null;
try { voz = leer('voz.json'); } catch { /* sin voz todavía: se estima por palabras */ }

limpiar();
const g = await crearGrabador({
  outDir: REC_DIR, guion, voz, prueba: PRUEBA,
  usuario: 'andrea@despachorivas.example.com', clave: estado.clave,
  ocultar: ['Modo simulado (desarrollo)', 'Simular rechazo (pruebas)'],
});
const { page, FRONT, wait, mover, clic, parte, scrollMain } = g;

// Menú de módulos (☰) → módulo → opción.
async function irA(modulo, opcion) {
  await clic(page.locator('header button').first());
  await wait(600);
  await clic(page.getByText(modulo, { exact: true }).first());
  await wait(700);
  await clic(page.getByText(opcion, { exact: true }).first());
}
// Menú del avatar → Cambiar compañía → la tarjeta de la empresa.
async function cambiarA(empresa, { pasar = [] } = {}) {
  await clic(page.locator('header button').last());
  await wait(600);
  await clic(page.getByRole('button', { name: 'Cambiar Compañía' }));
  await page.getByText('Tus Compañías asignadas').waitFor();
  await page.getByText(empresa, { exact: true }).first().waitFor();
  await wait(500);
  for (const otra of pasar) { await mover(page.getByText(otra, { exact: true }).first(), 600); await wait(450); }
  await clic(page.getByText(empresa, { exact: true }).first());
  await page.getByText(`Te encuentras colaborando en ${empresa}`).waitFor({ timeout: 20000 }).catch(() => {});
}
// "Elegir archivos" abre el selector del sistema: se le entregan los archivos sin mostrarlo.
async function elegirArchivos(lista) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), clic(page.getByRole('button', { name: 'Elegir archivos' }))]);
  await chooser.setFiles(lista);
}

// ── Preparación (no se graba) ──
await page.goto(FRONT + '/', { waitUntil: 'load' });
await page.getByText('Accesos Directos').waitFor({ timeout: 30000 });
await wait(800);
await g.empezar();

// ── Recorrido ──
await parte('clientes', async () => {
  await wait(300);
  await cambiarA('Ferretería San Jacinto', { pasar: ['Restaurante La Ceiba', 'Comercial El Roble'] });
  await wait(600);
});

await parte('ventas', async () => {
  await irA('Ventas', 'Cargar ventas');
  await page.getByRole('button', { name: 'Elegir archivos' }).waitFor();
  await wait(700);
  await elegirArchivos(archivos('Ventas'));
  await page.getByText(/listo\(s\)/).first().waitFor({ timeout: 20000 });
  await wait(900);
});

await parte('validacion', async () => {
  await mover(page.getByText(/listo\(s\)/).first(), 700);
  await wait(900);
  await mover(page.getByRole('columnheader', { name: 'Estado' }), 600);
  await wait(1200);
  await clic(page.getByRole('button', { name: /^Cargar \d+ venta/ }));
  await wait(2500);
});

await parte('compras', async () => {
  await irA('Compras', 'Importar compras');
  await page.getByRole('button', { name: 'Elegir archivos' }).waitFor();
  await wait(500);
  await elegirArchivos(archivos('Compras'));
  await page.getByText(/válidos/).first().waitFor({ timeout: 20000 });
  await wait(700);
  await mover(page.getByText(/proveedor\(es\) nuevo\(s\)/).first(), 600);
  await wait(500);
  await clic(page.getByText('Confirmar las compras al importar'));
  await wait(300);
  await clic(page.getByText(/Entiendo que se crearán/));
  await wait(400);
  await clic(page.getByRole('button', { name: /^Importar \d+ válido/ }));
  await page.getByText(/creadas/).first().waitFor({ timeout: 30000 });
  await wait(800);
});

let pdf = null;
await parte('libros', async () => {
  await irA('Fiscal', 'Libros de IVA');
  await page.getByText('Libro de Consumidor Final').waitFor();
  await wait(700);
  for (const libro of ['Libro de Compras', 'Libro de Consumidor Final', 'Libro de Contribuyentes']) {
    await mover(page.getByRole('row').filter({ hasText: libro }).locator('td').nth(1), 450);
    await wait(500);
  }
  const fila = page.getByRole('row').filter({ hasText: 'Libro de Consumidor Final' });
  const [descarga] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), clic(fila.getByRole('button', { name: 'PDF' }))]);
  pdf = path.resolve(REC_DIR, 'libro-consumidor-final.pdf');
  await descarga.saveAs(pdf);
  await wait(500);
});

await parte('pdf', async () => {
  await wait(700);
  await page.mouse.wheel(0, 260);
  await wait(1500);
}, 0.6, {
  preparar: async () => {
    await page.goto('file:///' + pdf.split(path.sep).join('/'));
    await wait(2200);
  },
});

await parte('anexos', async () => {
  await wait(400);
  for (const anexo of ['Compras', 'Ventas a Consumidor Final', 'Ventas a Contribuyentes']) {
    await mover(page.getByRole('row').filter({ hasText: anexo }).first().locator('td').nth(1), 450);
    await wait(450);
  }
  await mover(page.getByRole('button', { name: 'Todos en CSV' }), 600);
  await wait(900);
}, 0.6, {
  preparar: async () => {
    await page.goto(FRONT + '/fiscal/annexes', { waitUntil: 'networkidle' });
    await page.getByText('Ventas a Consumidor Final').waitFor();
    await wait(400);
  },
});

await parte('otro', async () => {
  await cambiarA('Restaurante La Ceiba');
  await wait(400);
  await irA('Fiscal', 'Libros de IVA');
  await page.getByText('Libro de Consumidor Final').waitFor();
  await wait(600);
  await mover(page.getByRole('row').filter({ hasText: 'Libro de Consumidor Final' }).locator('td').nth(1), 500);
  await wait(900);
});

let docId = null;
await parte('facturar', async () => {
  await cambiarA('Comercial El Roble');
  await wait(300);
  await irA('Ventas', 'Facturación');
  await clic(page.getByRole('button', { name: 'Nuevo' }).or(page.getByRole('link', { name: 'Nuevo' })).first());
  await page.getByRole('button', { name: 'Agregar producto' }).waitFor({ timeout: 20000 });
  await wait(500);
  for (const [i, p] of [{ buscar: 'Café', cantidad: 2 }, { buscar: 'Arroz', cantidad: 1 }].entries()) {
    await clic(page.getByRole('button', { name: 'Agregar producto' }));
    await wait(300);
    await clic(page.locator('input[placeholder="Producto..."]').last());
    await page.keyboard.type(p.buscar, { delay: 70 });
    await wait(700);
    await clic(page.getByRole('option', { name: new RegExp(p.buscar) }).first());
    await wait(300);
    const cant = page.locator('tbody tr').nth(i).locator('input[type="number"]').first();
    await clic(cant);
    await page.keyboard.press('Control+a');
    await page.keyboard.type(String(p.cantidad), { delay: 90 });
    await wait(300);
  }
  await g.tecla('Control+s', 'Ctrl + S');
  await page.getByRole('button', { name: 'Facturar' }).waitFor({ timeout: 20000 });
  await wait(400);
  await clic(page.getByRole('button', { name: 'Facturar' }));
  await wait(500);
  await clic(page.getByRole('dialog').getByRole('button', { name: 'Facturar' }));
  await wait(600);
});

await parte('emitida', async () => {
  await wait(500);
  await mover(page.getByText(/Sellad|Aceptad/).first(), 700);
  await wait(1200);
}, 0.6, {
  // Fuera del video: la espera de la emisión y, como en local no hay Hacienda, el sello de prueba y la
  // recarga — así se ve el documento como lo verá el usuario.
  preparar: async () => {
    await page.getByRole('button', { name: 'Descargar PDF' }).waitFor({ timeout: 30000 });
    docId = page.url().split('/').pop();
    await sellar(docId);
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByText(/Sellad|Aceptad/).first().waitFor({ timeout: 15000 });
    await wait(500);
  },
});

await g.terminar();
limpiar();
