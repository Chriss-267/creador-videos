// Capturas de Greener LOCAL para los flyers de campaña, a doble resolución (sirven para imprimir).
// Contador: Andrea Rivas carga ventas y compras de la Ferretería (demo-contador.mjs) y se capturan validación,
// libros, PDF del libro y anexos. Pyme: Mario Hernández en Comercial El Roble (demo-pyme.mjs) factura y cobra
// en el POS, también en vista de teléfono. Al final se limpia todo lo creado.
// Uso (desde la raíz del proyecto, con back y front locales arriba): node flyers/capturar.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { FRONT } from '../scripts/sesion.mjs';
import { sellar, ultimaVentaPos } from '../scripts/demo-sql.mjs';

const OUT = path.resolve('flyers/img');
fs.mkdirSync(OUT, { recursive: true });
const OCULTAR = ['Modo simulado (desarrollo)', 'Simular rechazo (pruebas)'];
const correr = (...a) => execFileSync('node', a, { stdio: 'inherit' });
const contador = JSON.parse(fs.readFileSync('research/demo-contador-estado.json', 'utf8'));
const pyme = JSON.parse(fs.readFileSync('research/demo-pyme-estado.json', 'utf8'));
const CARPETA = path.resolve('research/demo-contador/Ferreteria San Jacinto - Octubre 2026');
const archivos = (sub) => fs.readdirSync(path.join(CARPETA, sub)).map((f) => path.join(CARPETA, sub, f));

// --sin-carga: la Ferretería ya tiene sus ventas y compras (una corrida anterior se cortó después de cargarlas).
const SIN_CARGA = process.argv.includes('--sin-carga');
const browser = await chromium.launch({ channel: 'chrome' });

// Contexto con los avisos de desarrollo ocultos (mismo criterio que el grabador de video).
async function contexto(opts) {
  const ctx = await browser.newContext({ locale: 'es-SV', timezoneId: 'America/El_Salvador', colorScheme: 'light', ...opts });
  await ctx.addInitScript((textos) => {
    const montar = () => {
      const st = document.createElement('style');
      st.textContent = '.tsqd-parent-container{display:none!important}';
      document.head.appendChild(st);
      const esconder = () => {
        for (const el of document.querySelectorAll('b, strong, span, p, button')) {
          if (!textos.some((x) => (el.textContent || '').trim().startsWith(x))) continue;
          let caja = el.closest('button');
          for (let n = el, i = 0; !caja && n && i < 5; n = n.parentElement, i++) {
            const cs = getComputedStyle(n);
            if (parseFloat(cs.borderLeftWidth) >= 3 || (n !== el && cs.backgroundColor !== 'rgba(0, 0, 0, 0)')) caja = n;
          }
          (caja ?? el.parentElement ?? el).style.display = 'none';
        }
      };
      esconder();
      new MutationObserver(esconder).observe(document.body, { childList: true, subtree: true });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
  }, OCULTAR);
  return ctx;
}
async function entrar(ctx, usuario, clave) {
  const page = await ctx.newPage();
  await page.goto(FRONT + '/login', { waitUntil: 'networkidle' });
  await page.locator('input[name="email"]').fill(usuario);
  await page.locator('input[name="password"]').fill(clave);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30000 });
  await page.waitForLoadState('networkidle');
  return page;
}
const foto = async (page, nombre) => {
  await page.mouse.move(-10, -10);
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, nombre + '.png') });
  console.log('✓', nombre);
};
// El selector de Mes de libros y anexos: octubre 2026, el período de la demo.
async function octubre(page) {
  const mes = page.locator('div[role=combobox]').first();
  if ((await mes.textContent())?.includes('Octubre')) return;
  await mes.click();
  await page.getByRole('option', { name: 'Octubre' }).click();
  await page.waitForTimeout(1200);
}
// Abre un PDF descargado en el visor de Chrome, sin barra, a lo ancho.
async function verPdf(page, archivo, nombre) {
  await page.goto('file:///' + archivo.split(path.sep).join('/') + '#toolbar=0&navpanes=0&view=FitH');
  await page.waitForTimeout(3000);
  await foto(page, nombre);
}

// ── Contador ──
{
  const ctx = await contexto({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await entrar(ctx, 'andrea@despachorivas.example.com', contador.clave);
  await page.locator('header button').last().click();
  await page.getByRole('button', { name: 'Cambiar Compañía' }).click();
  await page.getByText('Ferretería San Jacinto', { exact: true }).first().waitFor();
  await foto(page, 'c-empresas');
  await page.getByText('Ferretería San Jacinto', { exact: true }).first().click();
  await page.getByText('Te encuentras colaborando en Ferretería San Jacinto').waitFor({ timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(1500);

  if (!SIN_CARGA) {
  await page.goto(FRONT + '/sales/invoicing/import', { waitUntil: 'networkidle' });
  let [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Elegir archivos' }).click()]);
  await chooser.setFiles(archivos('Ventas'));
  await page.getByText(/listo\(s\)/).first().waitFor({ timeout: 20000 });
  await foto(page, 'c-validacion');
  await page.getByRole('button', { name: /^Cargar \d+ venta/ }).click();
  await page.waitForTimeout(3000);

  await page.goto(FRONT + '/purchases/import', { waitUntil: 'networkidle' });
  [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Elegir archivos' }).click()]);
  await chooser.setFiles(archivos('Compras'));
  await page.getByText(/válidos/).first().waitFor({ timeout: 20000 });
  await foto(page, 'c-compras');
  await page.getByText('Confirmar las compras al importar').click();
  await page.getByText(/Entiendo que se crearán/).click();
  await page.getByRole('button', { name: /^Importar \d+ válido/ }).click();
  await page.getByText(/creadas/).first().waitFor({ timeout: 30000 });
  }

  await page.goto(FRONT + '/fiscal/iva-books', { waitUntil: 'networkidle' });
  await page.getByText('Libro de Consumidor Final').waitFor();
  await octubre(page);
  await foto(page, 'c-libros');
  const fila = page.getByRole('row').filter({ hasText: 'Libro de Consumidor Final' });
  const [descarga] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), fila.getByRole('button', { name: 'PDF' }).click()]);
  const pdf = path.join(OUT, 'libro-consumidor-final.pdf');
  await descarga.saveAs(pdf);

  await page.goto(FRONT + '/fiscal/annexes', { waitUntil: 'networkidle' });
  await page.getByText('Ventas a Consumidor Final').waitFor();
  await octubre(page);
  await foto(page, 'c-anexos');
  await verPdf(page, pdf, 'c-libro-pdf');
  await ctx.close();
}

// ── Pyme ──
correr('scripts/demo-pos.mjs', 'limpiar');
correr('scripts/demo-facturacion.mjs', 'limpiar');
{
  const ctx = await contexto({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await entrar(ctx, 'mario@elroble.example.com', pyme.clave);
  const campo = (label) => page.locator(`xpath=//*[normalize-space(text())="${label}"]/following::input[1]`);
  const elegir = async (input, texto, opcion) => {
    await input.click(); await input.fill(texto);
    await page.getByRole('option', { name: opcion }).first().click();
  };
  const dialogo = () => page.getByRole('dialog').last();
  const tarjeta = (nombre) => page.locator('[data-enter-cobra]').filter({ hasText: nombre }).first();

  await page.goto(FRONT + '/sales/pos', { waitUntil: 'load' });
  await page.getByText('¿En qué caja está este equipo?').waitFor({ timeout: 30000 });
  await page.getByPlaceholder(/PC mostrador/).fill('PC mostrador');
  await page.getByText('Caja 1', { exact: true }).first().click();
  await page.getByRole('button', { name: 'Guardar caja del equipo' }).click();
  await page.getByRole('button', { name: '$50.00' }).click();
  await page.getByRole('button', { name: /Abrir con/ }).click();
  await page.getByPlaceholder(/Buscar producto/).waitFor({ timeout: 20000 });

  await page.goto(FRONT + '/sales/invoicing', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Nuevo' }).or(page.getByRole('link', { name: 'Nuevo' })).first().click();
  await campo('Cliente').waitFor();
  await page.waitForTimeout(800);
  await elegir(campo('Cliente'), 'Esperanza', /Esperanza/);
  await page.waitForTimeout(600);
  for (const [i, [buscar, opcion, cant]] of [['Café', /Café molido/, '12'], ['Aceite', /Aceite/, '24'], ['Arroz', /Arroz/, '10']].entries()) {
    await page.getByRole('button', { name: 'Agregar producto' }).click();
    await elegir(page.locator('input[placeholder="Producto..."]').last(), buscar, opcion);
    await page.locator('tbody tr').nth(i).locator('input[type="number"]').first().fill(cant);
  }
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  await page.getByText('Agregar producto').first().scrollIntoViewIfNeeded();
  await foto(page, 'p-factura-form');
  await page.keyboard.press('Control+s');
  await page.getByRole('button', { name: 'Facturar' }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Facturar' }).click();
  await dialogo().getByRole('button', { name: 'Facturar' }).click();
  await page.getByRole('button', { name: 'Descargar PDF' }).waitFor({ timeout: 30000 });
  await sellar(page.url().split('/').pop());
  await page.getByText('Sellado por Hacienda').waitFor({ timeout: 20000 });
  await foto(page, 'p-factura-sellada');
  const [descarga] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.getByRole('button', { name: 'Descargar PDF' }).click()]);
  const pdf = path.join(OUT, 'factura.pdf');
  await descarga.saveAs(pdf);

  await page.goto(FRONT + '/sales/pos', { waitUntil: 'networkidle' });
  await page.getByPlaceholder(/Buscar producto/).waitFor({ timeout: 20000 });
  for (const p of ['Huevos', 'Pan francés', 'Leche entera', 'Café molido']) { await tarjeta(p).click(); await page.waitForTimeout(300); }
  await foto(page, 'p-pos');
  await page.getByRole('button', { name: /^Cobrar \$/ }).click();
  await dialogo().getByRole('button', { name: '$20.00' }).first().click();
  await page.waitForTimeout(600);
  await foto(page, 'p-pos-cobro');
  await dialogo().getByRole('button', { name: /^Cobrar/ }).click();
  await page.getByText('Venta cobrada').waitFor({ timeout: 30000 });
  await foto(page, 'p-pos-cobrada');
  const venta = await ultimaVentaPos();
  if (venta) await sellar(venta);
  await page.goto(FRONT + '/sales/invoicing', { waitUntil: 'networkidle' });
  await page.getByText('Sellado').first().waitFor({ timeout: 20000 });
  await foto(page, 'p-lista');
  await verPdf(page, pdf, 'p-factura-pdf');

  // El mismo POS en un teléfono (comparte la sesión y el equipo registrado).
  const estado = await ctx.storageState();
  const movil = await contexto({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, storageState: estado });
  const tel = await movil.newPage();
  await tel.goto(FRONT + '/sales/pos', { waitUntil: 'networkidle' });
  await tel.getByPlaceholder(/Buscar producto/).waitFor({ timeout: 20000 });
  await tel.waitForTimeout(1200);
  await foto(tel, 'p-pos-movil');
  await movil.close();
  await ctx.close();
}

await browser.close();
correr('scripts/demo-pos.mjs', 'limpiar');
correr('scripts/demo-facturacion.mjs', 'limpiar');
correr('scripts/demo-contador.mjs', 'limpiar');
console.log('listo');
