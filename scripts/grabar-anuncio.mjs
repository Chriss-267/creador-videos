// Graba el ANUNCIO de 18 s "De tocar a sellado" en Greener LOCAL, con el dueño demo Mario Hernández en
// Comercial El Roble: 3 toques en el POS → Factura → Cobrar → DTE sellado → Descargar PDF.
// Antes (una vez): demo-facturacion, demo-pos, demo-pyme y demo-anuncio "preparar"; backend con RESEND_API_KEY vacío.
// Graba a 1280×800 CSS con escala 2 (frames 2560×1600) para recortar en vertical sin perder nitidez.
// Además de la grabación deja src/data/<modulo>/cajas.json (dónde está cada cosa en pantalla, px CSS) y el PDF
// descargado en research/rec/<modulo>/factura.pdf.
// Uso: GREENER_VIEW=1280x800@2 node scripts/grabar-anuncio.mjs --modulo=anuncio-negocios [--prueba]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { MODULO, REC_DIR, escribir } from './modulo.mjs';
import { crearGrabador } from './grabador.mjs';
import { sellar, ultimaVentaPos } from './demo-sql.mjs';
import { anotarVenta, EQUIPO, PRODUCTOS, servirLogo } from './demo-anuncio.mjs';

if (process.env.GREENER_VIEW !== '1280x800@2') throw new Error('Corre con GREENER_VIEW=1280x800@2');
const PRUEBA = process.argv.includes('--prueba');
const estado = JSON.parse(fs.readFileSync('research/demo-pyme-estado.json', 'utf8'));
const limpiar = () => execFileSync('node', ['scripts/demo-anuncio.mjs', 'limpiar'], { stdio: 'inherit' });

// Los 3 productos que se tocan (en ese orden).
const TOQUES = ['Pupusa revuelta', 'Capuchino', 'Concha'];

// Duración mínima de cada parte (s): el montaje la acomoda a los tiempos del guion.
const PARTES = { toque1: 0.9, toque2: 0.7, toque3: 0.8, factura: 0.4, cobrar: 0.6, confirmar: 0.3, cobrada: 1.2, sellado: 3.2, pdf: 1.2 };
const guion = { partes: Object.keys(PARTES).map((id) => ({ id, texto: '' })) };
const voz = { partes: Object.fromEntries(Object.entries(PARTES).map(([id, d]) => [id, { duracion: d }])) };

limpiar();
// El logo de Greener que usa el PDF (demo-anuncio.mjs logo) se sirve mientras dura la toma.
const logo = await servirLogo();
const g = await crearGrabador({
  outDir: REC_DIR, guion, voz, prueba: PRUEBA,
  usuario: 'mario@elroble.example.com', clave: estado.clave,
  ocultar: ['Modo simulado (desarrollo)', 'Simular rechazo (pruebas)'],
});
const { page, FRONT, wait, mover, moverXY, clic, parte } = g;
const tarjeta = (nombre) => page.locator('[data-enter-cobra]').filter({ hasText: nombre }).first();
const dialogo = () => page.getByRole('dialog').last();
const cajas = {};
const caja = async (id, locator) => {
  const b = await locator.boundingBox({ timeout: 4000 }).catch(() => (console.log('sin caja', id), null));
  if (b) cajas[id] = { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
};

// El dedo y la onda de cada toque los dibuja el montaje (suaves a 30 fps, la captura a 2x va a ~18 fps):
// en la página el cursor del grabador queda invisible, pero sus posiciones y clics sí se registran.
await page.addInitScript(() => {
  const st = document.createElement('style');
  st.textContent = '#__cur,.__rip{opacity:0!important} .tsqd-parent-container,.tsqd-open-btn-container{display:none!important}';
  const poner = () => document.head.appendChild(st);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', poner); else poner();
});

// ── Preparación (no se graba): equipo registrado en la Caja 1 y la caja lista para vender ──
await page.goto(FRONT + '/sales/pos', { waitUntil: 'load' });
await page.getByText('¿En qué caja está este equipo?').waitFor({ timeout: 30000 });
await page.getByPlaceholder(/PC mostrador/).click();
await page.keyboard.type(EQUIPO);
await page.getByRole('button', { name: 'Guardar caja del equipo' }).click();
const abrir = page.getByRole('button', { name: /Abrir con/ });
await tarjeta(TOQUES[0]).or(abrir).first().waitFor({ timeout: 30000 });
if (await abrir.isVisible()) { await page.getByRole('button', { name: '$50.00' }).click(); await abrir.click(); }
await tarjeta(TOQUES[0]).waitFor({ timeout: 30000 });
// Que todas las fotos estén cargadas antes de grabar.
await page.waitForFunction(() => [...document.querySelectorAll('[data-enter-cobra] img')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 30000 });
await wait(800);
for (const [i, p] of PRODUCTOS.slice(0, 9).entries()) await caja(`tile${i}`, tarjeta(p.name));
await caja('total', page.getByText('Total a pagar').locator('xpath=ancestor::div[contains(@class,"MuiBox-root")][2]'));
await caja('cobrarBtn', page.getByRole('button', { name: /^Cobrar/ }).first());
await caja('facturaBtn', page.getByRole('button', { name: 'Factura', exact: true }));
// El dedo ya está sobre el primer producto al arrancar: el video empieza tocándolo.
const t0 = await tarjeta(TOQUES[0]).boundingBox();
await moverXY(t0.x + t0.width * 0.5, t0.y + t0.height * 0.42, 400);
await g.empezar();

// ── Recorrido ── (una parte por gesto: el montaje corta y acomoda cada una a su tiempo del guion)
const toque = async (loc, antes = 40) => {
  const b = await loc.boundingBox();
  await moverXY(b.x + b.width * 0.5, b.y + b.height * 0.45, 260);
  await clic(loc, { antes });
};
await parte('toque1', async () => {
  await wait(150);
  await clic(tarjeta(TOQUES[0]), { antes: 0 });
  await wait(750);
}, 0.05);
await parte('toque2', async () => { await toque(tarjeta(TOQUES[1])); await wait(650); }, 0.05);
await parte('toque3', async () => {
  await toque(tarjeta(TOQUES[2]));
  await wait(800);
  await caja('linea0', page.getByText(TOQUES[0], { exact: true }).first());
  await caja('linea2', page.getByText(TOQUES[2], { exact: true }).first());
}, 0.05);
await parte('factura', async () => { await toque(page.getByRole('button', { name: 'Factura', exact: true })); await wait(350); }, 0.05);
await parte('cobrar', async () => {
  await toque(page.getByRole('button', { name: /^Cobrar/ }).first());
  await dialogo().getByText('Agregar otra forma de pago').waitFor();
  await wait(550);
  await caja('dialogo', dialogo());
  await caja('dlgCobrar', dialogo().getByRole('button', { name: /^Cobrar/ }));
}, 0.05);
await parte('confirmar', async () => {
  await toque(dialogo().getByRole('button', { name: /^Cobrar/ }));
  await wait(300);
}, 0.05);
await parte('cobrada', async () => {
  await wait(300);
  await caja('cobrada', dialogo());
  await wait(1100);
}, 0.05, {
  // Fuera del video: la emisión (unos segundos) hasta que aparece "Venta cobrada".
  preparar: async () => { await page.getByText('Venta cobrada').waitFor({ timeout: 30000 }); await wait(150); },
});

let doc = null;
await parte('sellado', async () => {
  await wait(3200);
}, 0.05, {
  // Fuera del video: la venta recibe su sello de prueba (local = DTE_SIMULATE) y se abre su documento.
  preparar: async () => {
    doc = await ultimaVentaPos();
    if (!doc) throw new Error('No encontré la venta del POS');
    anotarVenta(doc);
    await sellar(doc);
    await moverXY(1250, 790, 200);
    await page.goto(FRONT + '/sales/invoicing/' + doc, { waitUntil: 'networkidle' });
    await page.getByText('Sellado por Hacienda').waitFor({ timeout: 30000 });
    await wait(600);
    for (const [id, txt] of [['codigo', 'Código de generación'], ['control', 'Número de control'], ['sello', 'Sello de recibido'], ['estado', 'Estado ante Hacienda'], ['cliente', 'Cliente'], ['tipo', 'Tipo de documento']]) {
      await caja(id, page.getByText(txt, { exact: true }).first());
    }
    await caja('selladoTit', page.getByText('Sellado por Hacienda').first());
    await caja('portal', page.getByText('Consultar en el portal de Hacienda').first());
    await caja('pdfBtn', page.getByRole('button', { name: 'Descargar PDF' }));
    await caja('titulo', page.getByText(/^DTE-01-/).first());
  },
});

await parte('pdf', async () => {
  const [descarga] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    toque(page.getByRole('button', { name: 'Descargar PDF' }), 60),
  ]);
  await descarga.saveAs(path.join(REC_DIR, 'factura.pdf'));
  await wait(700);
}, 0.05);

await g.terminar();
logo.close();
escribir('cajas.json', { viewport: { width: 1280, height: 800 }, escala: 2, doc, cajas });
console.log('cajas:', Object.keys(cajas).join(', '));
