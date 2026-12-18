// Graba el recorrido del módulo Clientes en Greener LOCAL con el screencast de Chrome (DevTools).
// Cada parte del guion arranca con una marca de tiempo; sus acciones corren mientras "dura" su frase
// (src/data/voz.json, o una estimación si aún no hay voz). Remotion luego pone la voz en cada marca y
// acelera los tramos donde las acciones duran más que la frase.
//
// El cursor y el clic se dibujan DENTRO de la página (salen exactos en el screencast); los atajos de teclado
// se anotan con su tiempo y los dibuja Remotion.
// Uso: node scripts/grabar-clientes.mjs [--prueba]   (--prueba = sin screencast, solo capturas por parte)
import fs from 'node:fs';
import path from 'node:path';
import { abrirSesion, FRONT, VIEW, ESCALA } from './sesion.mjs';
import { limpiarDemo } from './demo-db.mjs';
import { REC_DIR, leer } from './modulo.mjs';

const PRUEBA = process.argv.includes('--prueba');
// Este script es SOLO de Clientes: se corre con --modulo=clientes (el valor por defecto).
const OUT = REC_DIR;
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'frames'), { recursive: true });

const guion = leer('guion.json');
let voz = null;
try { voz = leer('voz.json'); } catch { /* sin voz generada todavía */ }
// Sin voz generada: ~2.6 palabras por segundo (ritmo de la voz neuronal en español).
const duracionFrase = (id) => {
  const real = voz?.partes?.[id]?.duracion;
  if (real) return real;
  const texto = guion.partes.find((p) => p.id === id).texto;
  return texto.split(/\s+/).length / 2.6;
};

await limpiarDemo();
const { browser, ctx, page } = await abrirSesion();

// ── Capa visual dentro de la página: oculta devtools, dibuja cursor y clic ──
await ctx.addInitScript(() => {
  const montar = () => {
    if (document.getElementById('__rec')) return;
    const st = document.createElement('style');
    st.id = '__rec';
    st.textContent = `
      .tsqd-parent-container{display:none!important}
      *{cursor:none!important}
      #__cur{position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483647;pointer-events:none;
        transform:translate(-3px,-2px);filter:drop-shadow(0 2px 3px rgba(0,0,0,.35));transition:scale .12s}
      #__cur.down{scale:.85}
      .__rip{position:fixed;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;z-index:2147483646;
        pointer-events:none;border:3px solid rgba(46,160,67,.9);animation:__rip .55s ease-out forwards}
      @keyframes __rip{from{transform:scale(.3);opacity:1}to{transform:scale(1.4);opacity:0}}`;
    document.head.appendChild(st);
    const cur = document.createElement('div');
    cur.id = '__cur';
    cur.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M3 2l7.5 19 2.6-7.9L21 10.5z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.body.appendChild(cur);
    const pos = window.__curPos || { x: -50, y: -50 };
    cur.style.left = pos.x + 'px'; cur.style.top = pos.y + 'px';
    addEventListener('mousemove', (e) => { cur.style.left = e.clientX + 'px'; cur.style.top = e.clientY + 'px'; window.__curPos = { x: e.clientX, y: e.clientY }; }, true);
    addEventListener('mousedown', (e) => {
      cur.classList.add('down');
      const r = document.createElement('div'); r.className = '__rip';
      r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px';
      document.body.appendChild(r); setTimeout(() => r.remove(), 600);
    }, true);
    addEventListener('mouseup', () => cur.classList.remove('down'), true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
});

const frames = [];
const marcas = [];
// Para Remotion: posición del cursor (la cámara lo sigue al hacer zoom), clics (sonido) y teclas.
const cursor = [];
const clics = [];
const teclas = [];
let t0 = Date.now() / 1000;
const now = () => Date.now() / 1000 - t0;
const wait = (ms) => page.waitForTimeout(ms);

// ── Cursor con movimiento suave y temporizado (Playwright mueve "de golpe" si no) ──
let mouse = { x: VIEW.width * 0.55, y: VIEW.height * 0.55 };
const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
async function moverXY(x, y, ms) {
  const d = Math.hypot(x - mouse.x, y - mouse.y);
  const dur = ms ?? Math.min(900, Math.max(320, d * 0.9));
  const n = Math.max(2, Math.round(dur / 16));
  const from = { ...mouse };
  for (let i = 1; i <= n; i++) {
    const p = ease(i / n);
    const px = from.x + (x - from.x) * p, py = from.y + (y - from.y) * p;
    await page.mouse.move(px, py);
    cursor.push({ t: +now().toFixed(3), x: Math.round(px), y: Math.round(py) });
    await wait(dur / n);
  }
  mouse = { x, y };
}
async function centro(locator) {
  await locator.waitFor({ state: 'visible', timeout: 15000 });
  await locator.scrollIntoViewIfNeeded();
  const b = await locator.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
async function mover(locator, ms) { const c = await centro(locator); await moverXY(c.x, c.y, ms); }
async function clic(locator, { antes = 120 } = {}) {
  await mover(locator);
  await wait(antes);
  clics.push(+now().toFixed(3));
  await page.mouse.down(); await wait(70); await page.mouse.up();
}
// El atajo se anota y Remotion lo dibuja abajo al centro del video (dentro de la página lo cortaría el zoom).
async function tecla(combo, etiqueta) {
  teclas.push({ t: +now().toFixed(3), label: etiqueta ?? combo.replace('Control', 'Ctrl') });
  await wait(250);
  await page.keyboard.press(combo);
}
async function escribir(locator, texto, delay = 75) {
  await clic(locator);
  await wait(150);
  await page.keyboard.type(texto, { delay });
}
// Elige una opción de un SearchableSelect/Autocomplete escribiendo y tomando la primera coincidencia.
async function elegir(campo, buscar, opcion) {
  await clic(campo);
  await wait(200);
  if (buscar) await page.keyboard.type(buscar, { delay: 60 });
  await wait(500);
  const op = page.getByRole('option', { name: opcion }).first();
  await clic(op);
  await wait(250);
}
// Select nativo de MUI (TextField select): abre y elige por texto.
async function elegirSelect(campoLabel, opcion) {
  await clic(campoLabel);
  await wait(350);
  await clic(page.getByRole('option', { name: opcion, exact: true }));
  await wait(300);
}
async function scrollMain(dy, ms = 900) {
  await page.evaluate(([dy, ms]) => new Promise((res) => {
    const el = [...document.querySelectorAll('main, [class*="MuiBox-root"]')].find((e) => e.scrollHeight > e.clientHeight + 10 && getComputedStyle(e).overflowY !== 'visible') || document.scrollingElement;
    const y0 = el.scrollTop; const start = performance.now();
    const step = (n) => { const p = Math.min(1, (n - start) / ms); const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; el.scrollTop = y0 + dy * e; if (p < 1) requestAnimationFrame(step); else res(); };
    requestAnimationFrame(step);
  }), [dy, ms]);
}
// Campo del formulario por su etiqueta visible (FieldLabel va justo antes del input).
const campo = (label) => page.locator(`xpath=//*[normalize-space(text())="${label}"]/following::input[1]`);
const selectDe = (label) => page.locator(`xpath=//*[normalize-space(text())="${label}"]/following::*[@role="combobox"][1]`);

// Cada parte: marca + acciones en paralelo con la duración de su frase (+ respiro).
async function parte(id, acciones, respiro = 0.6) {
  marcas.push({ id, t: now() });
  console.log(id.padEnd(11), now().toFixed(1) + 's');
  const minimo = (duracionFrase(id) + respiro) * 1000;
  await Promise.all([acciones(), wait(minimo)]);
  if (PRUEBA) await page.screenshot({ path: path.join(OUT, `${String(marcas.length).padStart(2, '0')}-${id}.png`) });
}

// ── Preparación (no se graba) ──
await page.goto(FRONT + '/', { waitUntil: 'load' });
await page.getByText('Accesos Directos').waitFor({ timeout: 30000 });
await page.mouse.move(mouse.x, mouse.y);
await wait(800);

let cdp;
if (!PRUEBA) {
  cdp = await ctx.newCDPSession(page);
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    const file = `f${String(frames.length).padStart(5, '0')}.jpg`;
    frames.push({ file, t: metadata.timestamp - t0 });
    fs.writeFileSync(path.join(OUT, 'frames', file), Buffer.from(data, 'base64'));
    await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
}
t0 = Date.now() / 1000;
if (cdp) await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1, maxWidth: Math.round(VIEW.width * ESCALA), maxHeight: Math.round(VIEW.height * ESCALA) });
await wait(400);

// ── Recorrido ──
await parte('menu', async () => {
  await wait(300);
  await clic(page.locator('header button').first());
  await wait(700);
  await clic(page.getByText('Directorio', { exact: true }).first());
  await wait(700);
  await clic(page.getByText('Clientes', { exact: true }).first());
  await page.getByText('CL-0001').waitFor();
});

await parte('listado', async () => {
  await wait(300);
  for (const col of ['Código', 'Nombre / Razón Social', 'NIT / Documento', 'Correo']) {
    await mover(page.getByRole('columnheader', { name: col }), 550);
    await wait(650);
  }
  await mover(page.locator('th', { hasText: 'Cond.' }), 550); await wait(500);
  await mover(page.locator('th', { hasText: 'DTE' }), 450); await wait(500);
  await mover(page.getByText('Distribuidora La Esperanza, S.A. de C.V.'), 700);
});

await parte('buscador', async () => {
  await wait(600);
  await tecla('Control+b', 'Ctrl + B');
  await wait(500);
  await page.keyboard.type('esperanza', { delay: 110 });
  await wait(1800);
  await mover(page.getByText('compras@laesperanza.example.com'), 600);
  await wait(1200);
  await page.locator('input[placeholder^="Buscar clientes"]').fill('');
  await wait(400);
});

await parte('filtros', async () => {
  await clic(page.getByRole('button', { name: 'Filtros avanzados' }).or(page.locator('[aria-label="Filtros avanzados"]')).first());
  await wait(900);
  await clic(page.getByRole('menuitem', { name: 'Jurídica' }).or(page.getByText('Jurídica', { exact: true })).first());
  await wait(500);
  await page.keyboard.press('Escape');
  await wait(1300);
  await mover(page.getByText('Persona: Jurídica'), 600);
  await wait(1800);
  await clic(page.getByRole('button', { name: 'Limpiar todo' }));
  await wait(900);
  await mover(page.getByText('Tienda Don Beto'), 700);
});

await parte('nuevo', async () => {
  await wait(300);
  await tecla('Alt+n', 'Alt + N');
  await page.getByText('Crear Cliente').waitFor();
  await wait(900);
  await scrollMain(900, 1600);
  await wait(500);
  await scrollMain(900, 1400);
  await wait(500);
  await scrollMain(-1800, 1400);
});

await parte('factura', async () => {
  await escribir(page.locator('input[placeholder="Ej. Inversiones, S.A. de C.V."]'), 'Comercial Los Pinos, S.A. de C.V.', 55);
  await wait(700);
  await mover(page.locator('input[placeholder^="CL-0001"]'), 650);
  await wait(1200);
});

await parte('ccf', async () => {
  await elegirSelect(page.getByRole('combobox').filter({ hasText: 'Persona Natural' }), 'Persona Jurídica');
  await wait(400);
  await mover(page.getByRole('combobox').filter({ hasText: 'NIT' }).first(), 550);
  await wait(500);
  await scrollMain(380, 800);
  const dte = page.locator('xpath=//*[normalize-space(text())="Tipo de DTE sugerido"]/following::*[@role="combobox"][1]');
  await elegirSelect(dte, 'Comprobante de Crédito Fiscal');
  await wait(400);
  await mover(page.getByText('Qué necesitarás al facturar:'), 650);
  await wait(1500);
});

await parte('faltan', async () => {
  await tecla('Control+s', 'Ctrl + S');
  await wait(900);
  await mover(page.getByText('El número de documento es requerido'), 600);
  await wait(700);
  await mover(page.getByText('El NRC es requerido para CCF'), 500);
  await wait(800);
  await scrollMain(420, 900);
  await wait(400);
  await mover(page.getByText('Requerido para este tipo de DTE').last(), 600);
});

await parte('llenar', async () => {
  await scrollMain(-420, 700);
  await escribir(page.locator('input[placeholder="Según el tipo elegido"]'), '0614-250390-102-5', 60);
  await escribir(page.locator('input[placeholder="000000-0"]'), '245678-9', 70);
  await elegir(selectDe('Actividad Económica').or(page.locator('input[placeholder="Buscar actividad..."]')).first(), 'por mayor', /al por mayor/i);
  await scrollMain(420, 700);
  await elegir(campoDireccion('Departamento'), 'San Salvador', /^San Salvador$/);
  await elegir(campoDireccion('Municipio'), 'Centro', /Centro/);
  await elegir(campoDireccion('Distrito'), 'San Salvador', /^San Salvador$/);
  await escribir(page.locator('input[placeholder="Calle, número, colonia…"]'), 'Calle Arce #1020, Centro', 45);
});
function campoDireccion(label) {
  return page.locator(`xpath=//*[normalize-space(text())="${label}"]/following::input[1]`);
}

await parte('guardar', async () => {
  await wait(400);
  await tecla('Control+s', 'Ctrl + S');
  await page.getByText('Detalle de Cliente').waitFor({ timeout: 15000 });
  await wait(1200);
  await scrollMain(-2000, 600);
});

await parte('extranjero', async () => {
  await tecla('Alt+n', 'Alt + N');
  await page.getByText('Crear Cliente').waitFor();
  await wait(700);
  await elegirSelect(page.getByRole('combobox').filter({ hasText: 'Nacional' }), 'Extranjero (Exportación)');
  await wait(500);
  await scrollMain(380, 900);
  await mover(page.getByRole('combobox').filter({ hasText: 'Factura de Exportación' }), 650);
  await wait(900);
  await scrollMain(420, 900);
  await mover(page.locator('input[placeholder="Seleccionar país..."]'), 650);
  await wait(1200);
  await mover(page.locator('input[placeholder="Dirección en el exterior"]'), 600);
});

await parte('editar', async () => {
  await page.keyboard.press('Escape');
  await page.getByText('CL-0001').waitFor();
  await wait(500);
  await clic(page.getByText('Distribuidora La Esperanza, S.A. de C.V.'));
  await page.getByText('Detalle de Cliente').waitFor();
  await wait(700);
  await tecla('Control+e', 'Ctrl + E');
  await page.getByText('Editar Cliente').waitFor();
  await wait(800);
  await clic(page.getByRole('tab', { name: 'Sucursales' }));
  await wait(1300);
  await clic(page.getByRole('tab', { name: 'Adjuntos' }));
  await wait(1300);
  await clic(page.getByRole('tab', { name: 'General' }));
});

await parte('desactivar', async () => {
  await page.keyboard.press('Escape');
  await page.getByText('Detalle de Cliente').waitFor();
  await page.keyboard.press('Escape');
  await page.getByText('CL-0001').waitFor();
  await wait(600);
  const fila = page.getByRole('row').filter({ hasText: 'Ferretería San Miguel' });
  await mover(fila.locator('button').last(), 700);
  await wait(1200);
  await clic(fila.locator('button').last());
  await wait(1500);
});

await parte('cierre', async () => {
  await page.goto(FRONT + '/', { waitUntil: 'load' });
  await page.getByText('Accesos Directos').waitFor();
  await wait(500);
  await clic(page.getByText('Documentación', { exact: true }));
  await page.getByText('Guías de uso, módulos').waitFor();
  await wait(600);
  await clic(page.locator('nav').getByText('Clientes', { exact: true }));
  await page.getByText('Aquí registras a quién').waitFor();
  await wait(800);
}, 1.5);

const fin = now();
if (cdp) await cdp.send('Page.stopScreencast');
fs.writeFileSync(path.join(OUT, 'timeline.json'), JSON.stringify({ viewport: VIEW, escala: ESCALA, duration: fin, frames, marcas, cursor, clics, teclas }, null, 1));
console.log('fin', fin.toFixed(1) + 's', 'frames:', frames.length);
await browser.close();
await limpiarDemo();
