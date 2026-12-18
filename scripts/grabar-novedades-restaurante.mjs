// Graba el video NOVEDADES DEL RESTAURANTE en Greener LOCAL, empresa demo "Restaurante El Roble", con el dueño demo
// (mario@elroble.example.com, rol con el permiso «Abrir la gaveta manualmente»).
//
// Antes llama a `demo-novedades-restaurante.mjs preparar` (abre una cuenta por escena) y al terminar a `limpiar`
// (anula lo abierto, quita el equipo registrado y borra los print_jobs de la toma). Las ventas cobradas se quedan.
// El turno de caja abierto en "Caja 1" se usa tal cual. La ticketera de esa caja es ficticia: nada sale en papel.
//
// SINCRONÍA: cada acción va amarrada a la palabra que la nombra (clicEn / moverEn / cuando de grabador.mjs).
// Si cambias un texto del guion, vuelve a correr `tts.mjs windows --modulo=novedades-restaurante` ANTES de grabar.
// Uso: node scripts/grabar-novedades-restaurante.mjs --modulo=novedades-restaurante [--prueba]
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { MODULO, REC_DIR, leer } from './modulo.mjs';
import { crearGrabador } from './grabador.mjs';
import { ESTADO, EQUIPO } from './demo-novedades-restaurante.mjs';
import { sellar, ultimaVentaPos } from './demo-sql.mjs';

if (MODULO !== 'novedades-restaurante') throw new Error('Corre con --modulo=novedades-restaurante');
const PRUEBA = process.argv.includes('--prueba');
const demo = (accion) => execFileSync('node', ['scripts/demo-novedades-restaurante.mjs', accion], { stdio: 'inherit' });
const { clave } = JSON.parse(fs.readFileSync('research/demo-pyme-estado.json', 'utf8'));

const guion = leer('guion.json');
let voz = null;
try { voz = leer('voz.json'); } catch { /* sin voz todavía */ }

// El backend de desarrollo se reinicia solo (watch): se espera hasta 3 min a que responda.
const esperarBackend = async () => {
  for (let i = 0; ; i++) {
    const ok = await fetch('http://localhost:3000/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then((r) => r.status < 500, () => false);
    if (ok) return;
    if (i > 36) throw new Error('El backend local (:3000) no responde');
    await new Promise((r) => setTimeout(r, 5000));
  }
};
await esperarBackend();
demo('preparar');
const { cuentas } = JSON.parse(fs.readFileSync(ESTADO, 'utf8'));

const g = await crearGrabador({ outDir: REC_DIR, guion, voz, prueba: PRUEBA, usuario: 'mario@elroble.example.com', clave, movimientoPreciso: true });
const { page, FRONT, wait, tecla, parte } = g;
const dialogo = () => page.getByRole('dialog').last();
const riel = (ruta) => page.locator(`a[href="${ruta}"]`).first();
const fotosListas = () => page.waitForFunction(() => [...document.querySelectorAll('img')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 30000 }).catch(() => {});
async function teclear(texto, delay = 90) { await page.keyboard.type(texto, { delay }); }

process.on('uncaughtException', async (e) => {
  console.error(e.message?.split('\n')[0]);
  try {
    fs.mkdirSync('research/nov', { recursive: true });
    await page.screenshot({ path: 'research/nov/fallo.png' });
    console.error('pantalla:', (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 700));
    console.error('diálogo:', (await page.getByRole('dialog').allInnerTexts()).join(' | ').replace(/\s+/g, ' ').slice(0, 500));
  } catch { /* sin pantalla */ }
  try { demo('limpiar'); } catch { /* se corre a mano */ }
  process.exit(1);
});

/** Abre la pantalla de cobro de una cuenta y espera a que tenga el total calculado. */
async function abrirCobro(id, platillo) {
  await page.goto(FRONT + `/restaurant/cobro?orden=${id}`, { waitUntil: 'networkidle' });
  await page.getByText(platillo).first().waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: /^Cobrar \$/ }).waitFor({ timeout: 30000 });
  await wait(1200);
}

// ── Preparación (no se graba) ──
// 1) El equipo se registra como caja (Caja 1, con su turno abierto).
await page.goto(FRONT + '/restaurant/map', { waitUntil: 'networkidle' });
const registrar = page.getByRole('button', { name: 'Registrar equipo' });
await registrar.or(page.getByRole('button', { name: 'Cerrar caja' })).first().waitFor({ timeout: 30000 });
if (await registrar.isVisible()) {
  await registrar.click();
  await page.getByPlaceholder(/PC mostrador/).fill(EQUIPO);
  await page.getByRole('button', { name: 'Guardar caja del equipo' }).click();
  await page.getByRole('button', { name: 'Cerrar caja' }).first().waitFor({ timeout: 20000 });
}
// 2) Se visitan antes las pantallas del recorrido (Vite compila cada una la primera vez y saldría el spinner).
for (const ruta of [`/restaurant/orders/${cuentas.mover}`, `/restaurant/cobro?orden=${cuentas.gaveta}`, '/restaurant/cash-expenses']) {
  await page.goto(FRONT + ruta, { waitUntil: 'networkidle' });
  await wait(1500);
}
await abrirCobro(cuentas.parcial, 'Churrasco');
await g.empezar();

// ── 1. Cobrar parte de una línea ──
await parte('parcial', async ({ clicEn, moverEn }) => {
  const pastilla = page.getByRole('button', { name: /Cuántos Churrasco cobrar/ });
  await moverEn(pastilla, 'pastilla');
  await clicEn(pastilla, 'Tócala', { evento: 'pastilla' });
  await moverEn(page.getByText('¿Cuántos cobras ahora?'), 'pregunta');
  await clicEn(page.getByRole('menuitem', { name: '1 de 2' }), 'uno', { evento: '1-de-2' });
});

await parte('parcial-pendiente', async ({ moverEn }) => {
  const deTotal = page.getByText(/^de \$\d/).first();
  await moverEn(deTotal.locator('xpath=preceding-sibling::*[1]'), 'cuánto');
  await moverEn(deTotal, 'total');
  await moverEn(page.getByText('Total', { exact: true }).last(), 'pendiente');
  await moverEn(page.getByRole('button', { name: 'Aplicar descuento al platillo' }).last(), 'descuento');
});

// ── 3. Tarjeta sin borrar el efectivo (misma cuenta) ──
await parte('tarjeta', async ({ clicEn, moverEn }) => {
  await clicEn(page.getByRole('button', { name: /^Cobrar \$/ }), 'Cobrar', { evento: 'cobrar' });
  await dialogo().waitFor();
  await moverEn(dialogo().getByRole('textbox', { name: 'Monto de Efectivo' }), 'efectivo');
  await clicEn(dialogo().getByText('Tarjeta crédito', { exact: true }), 'Tarjeta', { n: 1, evento: 'familia-tarjeta' });
  await clicEn(dialogo().getByText('TERM-1', { exact: true }).first(), 'terminal', { evento: 'term-1' });
  await moverEn(dialogo().getByRole('textbox', { name: /Monto de Terminal mostrador/ }), 'reemplaza');
});

await parte('combinar', async ({ clicEn, moverEn, cuando }) => {
  const monto = dialogo().getByRole('textbox', { name: /Monto de Terminal mostrador/ });
  await clicEn(monto, 'escribe', { evento: 'monto-tarjeta' });
  await page.keyboard.press('Control+a');
  await cuando('diez', { antes: 0.1 });
  await teclear('10', 120);
  await moverEn(dialogo().getByText('Falta', { exact: true }).first(), 'Falta');
  await moverEn(dialogo().getByText('Completar con', { exact: true }), 'Completar');
  await clicEn(dialogo().getByRole('button', { name: 'Efectivo', exact: true }), 'Efectivo', { evento: 'completar-efectivo' });
  await moverEn(dialogo().getByText('Cubierto', { exact: true }), 'resto');
});

await parte('cobrar-parcial', async ({ clicEn, moverEn }) => {
  await clicEn(dialogo().getByRole('button', { name: /^Cobrar/ }).last(), 'Cobra', { evento: 'cobrar-ticket', antes: 0.15 });
  await page.getByText('Venta cobrada').waitFor({ timeout: 30000 });
  await clicEn(page.getByRole('button', { name: 'Seguir cobrando' }), 'Seguir', { evento: 'seguir' });
  await page.getByText('Venta cobrada').waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  await moverEn(page.locator('button[aria-label="Cobrar Churrasco"]:not([disabled])').first(), 'pendiente');
});

// ── 2. Mover parte de un platillo ──
await parte('mover', async ({ clicEn }) => {
  await clicEn(page.getByRole('button', { name: 'Más acciones de la cuenta' }), 'menú', { evento: 'menu-cuenta' });
  await clicEn(page.getByRole('menuitem', { name: /Mover platillos/ }), 'Mover', { n: 1, evento: 'mover-platillos' });
  await wait(300);
  await clicEn(page.locator('[data-linea]').filter({ hasText: 'Cerveza nacional' }).first(), 'marca', { evento: 'marcar-cerveza' });
  await clicEn(page.getByRole('button', { name: /^Mover/ }).last(), 'Mover', { n: 2, evento: 'mover' });
}, 0.55, {
  preparar: async () => {
    await page.goto(FRONT + `/restaurant/orders/${cuentas.mover}`, { waitUntil: 'networkidle' });
    await page.locator('[data-linea]').filter({ hasText: 'Cerveza nacional' }).first().waitFor({ timeout: 30000 });
    await fotosListas();
    await wait(1200);
  },
});

await parte('mover-cuantos', async ({ clicEn, moverEn }) => {
  await dialogo().waitFor();
  const menos = dialogo().getByRole('button', { name: /Una menos de Cerveza/ });
  await moverEn(dialogo().getByText('¿Cuántos mueves de cada uno?'), 'cuántos');
  await clicEn(menos, 'uno', { n: 1, evento: 'menos-1', antes: 0.45 });
  await wait(250);
  await page.mouse.down(); await wait(70); await page.mouse.up();   // segundo toque en el mismo botón: 1 de 3
  await clicEn(dialogo().getByRole('button', { name: /Mesa T3/ }), 'destino', { evento: 'destino' });
  await clicEn(dialogo().getByRole('button', { name: 'Mover', exact: true }), 'Mover', { evento: 'confirmar-mover' });
  await dialogo().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
});

// ── 4. Dividir entre personas ──
await parte('dividir', async ({ clicEn, moverEn }) => {
  await clicEn(page.getByRole('button', { name: /^Cobrar \$/ }), 'cobro', { evento: 'cobrar-dividir' });
  await dialogo().waitFor();
  await clicEn(dialogo().getByRole('button', { name: 'Dividir entre personas' }), 'Dividir', { evento: 'dividir' });
  await page.getByRole('button', { name: '3 personas' }).waitFor();
  await clicEn(page.getByRole('button', { name: '3 personas' }), 'tres', { evento: 'tres' });
  await moverEn(page.getByText('Así se cobra'), 'centavos');
}, 0.55, {
  preparar: async () => {
    await abrirCobro(cuentas.dividir, 'Pupusa revuelta');
    // La cuenta se cobra con factura (un solo documento por el total).
    await page.getByRole('button', { name: 'Factura', exact: true }).click();
    await wait(1800);
  },
});

await parte('montos', async ({ clicEn, moverEn, cuando }) => {
  await clicEn(page.getByRole('button', { name: 'Por montos' }), 'montos', { evento: 'por-montos' });
  await clicEn(page.getByRole('textbox', { name: 'Monto de la persona 1' }), 'escribes', { evento: 'campo-p1' });
  await cuando('diez', { antes: 0.1 });
  await teclear('10', 120);
  await moverEn(page.getByText('Así se cobra'), 'resto');
  await clicEn(page.getByRole('button', { name: 'Partes iguales' }), 'iguales', { evento: 'iguales' });
  await clicEn(page.getByRole('button', { name: 'Dividir', exact: true }), 'Dividir', { evento: 'confirmar-dividir' });
});

await parte('persona1', async ({ clicEn, moverEn }) => {
  await moverEn(dialogo().getByText(/^Persona 1 de 3/), 'vez');
  // En el teclado de la pantalla (los billetes sugeridos se reacomodan al tocarlos y el cursor quedaría sobre otro).
  await clicEn(dialogo().getByRole('button', { name: '2', exact: true }), 'veinte', { evento: 'tecla-2' });
  await wait(180);
  await g.clic(dialogo().getByRole('button', { name: '0', exact: true }), { antes: 60 });
  await moverEn(dialogo().getByText('Su cambio', { exact: true }), 'cambio');
  await clicEn(dialogo().getByRole('button', { name: /Siguiente persona/ }), 'Siguiente', { evento: 'siguiente-1' });
});

await parte('persona2', async ({ clicEn, moverEn }) => {
  await clicEn(dialogo().getByText('Tarjeta débito', { exact: true }).first(), 'débito', { evento: 'debito' });
  await clicEn(dialogo().getByRole('button', { name: /Siguiente persona/ }), 'tercera', { evento: 'siguiente-2' });
  await moverEn(dialogo().getByRole('textbox', { name: 'Monto de Efectivo' }), 'exacto');
  await clicEn(dialogo().getByRole('button', { name: /^Cobrar \$/ }).last(), 'Cobrar', { evento: 'cobrar-division', antes: 0.15 });
}, 0.3);

await parte('documento', async ({ clicEn, moverEn }) => {
  await moverEn(page.getByText(/^DTE-01-/).first(), 'documento');
  await clicEn(page.getByRole('button', { name: /Ver ticket/ }), 'Ver ticket', { evento: 'ver-ticket' });
}, 0.3, {
  // El DTE local queda "pendiente" (no hay Hacienda): se le pone el sello de prueba antes de mostrar el ticket.
  preparar: async () => {
    await page.getByText('Venta cobrada').waitFor({ timeout: 40000 });
    const id = await ultimaVentaPos();
    if (id) await sellar(id).catch((e) => console.log('sin sello:', e.message));
    await wait(600);
  },
});

await parte('ticket', async ({ moverEn, cuando }) => {
  const tk = dialogo();   // el papel del ticket (PapelTicket); el iframe del diálogo es solo para imprimir
  const persona = tk.getByText(/^\s*Persona\s+1\s+de\s+3/).first();
  await persona.waitFor({ timeout: 20000 });
  await cuando('forma', { antes: 0.6 });
  // El ticket es largo: se baja dentro del diálogo hasta la forma de pago.
  const caja = await dialogo().boundingBox();
  await g.moverXY(caja.x + caja.width / 2, caja.y + caja.height * 0.6, 400);
  for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 140); await wait(60); }
  await wait(300);
  await moverEn(persona, 'persona');
  await moverEn(tk.getByText(/Efectivo\s+recibido/).first(), 'recibido');
  await moverEn(tk.getByText(/^\s*Cambio/).first(), 'cambio');
  await moverEn(tk.getByText(/^\s*Persona\s+3\s+de\s+3/).first(), 'factura');
});

// ── 5. Abrir gaveta ──
await parte('gaveta', async ({ clicEn, moverEn, cuando }) => {
  await clicEn(page.getByRole('button', { name: 'Abrir gaveta' }), 'presiona', { evento: 'abrir-gaveta', antes: -0.3 });
  await moverEn(page.getByRole('button', { name: 'Cerrar caja' }), 'Cerrar');
  await cuando('Alt', { antes: 0.35 });
  await tecla('Alt+g', 'Alt + G', { evento: 'alt-g', palabra: 'Alt' });
}, 0.55, {
  preparar: async () => {
    await page.keyboard.press('Escape').catch(() => {});
    await abrirCobro(cuentas.gaveta, 'Café negro');
  },
});

await parte('permiso', async ({ clicEn, moverEn }) => {
  await moverEn(page.getByRole('button', { name: 'Abrir gaveta' }), 'permiso');
  await clicEn(riel('/restaurant/cash-expenses'), 'Gastos', { evento: 'gastos' });
  // Se espera la tabla de Gastos: mientras tanto el botón de la pantalla anterior sigue montado y se suelta al medirlo.
  await page.getByText('Motivo', { exact: true }).first().waitFor({ timeout: 20000 });
  await wait(400);
  await moverEn(page.getByRole('button', { name: 'Abrir gaveta' }).last(), 'cobrar');
});

await g.terminar();
demo('limpiar');
