// Graba el recorrido del módulo Restaurante (video explicativo de la ayuda) en Greener LOCAL, empresa demo
// "Restaurante El Roble", con el usuario dueño de la demo (mario@elroble.example.com).
//
// Antes: `node scripts/demo-restaurante-video.mjs preparar` (lo llama este script al empezar). Al terminar llama a `limpiar`
// (anula lo que haya quedado abierto). Las ventas cobradas de la toma se quedan. El turno de caja que ya estaba abierto se usa tal cual.
//
// SINCRONÍA: cada acción visible va amarrada a la palabra de la frase que la nombra (`clicEn`, `moverEn`, `cuando` de
// grabador.mjs, con los tiempos por palabra de voz.json). Ningún tramo debe pasar de lo que dura su frase: si una acción
// tarda más, el log avisa "tarde …". Si cambias un texto del guion, vuelve a correr `tts.mjs` ANTES de grabar.
// Uso: node scripts/grabar-restaurante-video.mjs --modulo=restaurante [--prueba]
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { MODULO, REC_DIR, leer } from './modulo.mjs';
import { crearGrabador } from './grabador.mjs';
import { anotar, ESTADO } from './demo-restaurante-video.mjs';

if (MODULO !== 'restaurante') throw new Error('Este recorrido es de Restaurante: corre con --modulo=restaurante');
const PRUEBA = process.argv.includes('--prueba');
const demo = (accion) => execFileSync('node', ['scripts/demo-restaurante-video.mjs', accion], { stdio: 'inherit' });
const { clave } = JSON.parse(fs.readFileSync('research/demo-pyme-estado.json', 'utf8'));

const guion = leer('guion.json');
let voz = null;
try { voz = leer('voz.json'); } catch { /* sin voz todavía: se estima por palabras */ }
if (voz && !voz.partes[guion.partes[0].id]?.palabras) console.log('AVISO: voz.json no trae tiempos por palabra: la sincronía será aproximada');

// El backend de desarrollo se reinicia solo cuando alguien toca su código (watch): se espera hasta 3 min a que responda.
for (let i = 0; ; i++) {
  const ok = await fetch('http://localhost:3000/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then((r) => r.status < 500, () => false);
  if (ok) break;
  if (i > 36) throw new Error('El backend local (:3000) no responde');
  await new Promise((r) => setTimeout(r, 5000));
}
demo('preparar');
const g = await crearGrabador({ outDir: REC_DIR, guion, voz, prueba: PRUEBA, usuario: 'mario@elroble.example.com', clave, movimientoPreciso: true });
const { page, FRONT, wait, clic, tecla, parte } = g;

const mesa = (n) => page.getByText(n, { exact: true }).first();                 // mesa del mapa
const plato = (n) => page.getByText(n, { exact: true }).first();                // mosaico del catálogo (va antes que la cuenta en el DOM)
const dialogo = () => page.getByRole('dialog').last();
const riel = (ruta) => page.locator(`a[href="${ruta}"]`).first();               // íconos del riel izquierdo del módulo
const buscador = () => page.getByPlaceholder(/Buscar producto/);
const fotosListas = () => page.waitForFunction(() => [...document.querySelectorAll('img')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 30000 }).catch(() => {});
const idDeUrl = () => page.url().split('/').pop().split('?')[0];
/** Cuenta que abrió la toma: se anota para que `limpiar` la anule si queda abierta. */
const cuentaNueva = async () => { await page.waitForURL(/\/restaurant\/orders\//, { timeout: 60000 }); anotar('cuentas', idDeUrl()); };
const lineaDe = (texto) => page.locator('[data-linea]').filter({ hasText: texto }).getByText(texto).first();
/**
 * Caja fija de un elemento: las mesas del mapa se animan y Playwright espera a que dejen de moverse antes de dar su
 * posición (hasta 1.5 s), con lo que el clic caía tarde respecto de la voz. Se mide ANTES de la marca y se reusa.
 */
const cajas = {};
const fija = async (nombre, loc) => {
  await loc.waitFor({ state: 'visible', timeout: 30000 });
  const b = await loc.boundingBox();
  cajas[nombre] = { waitFor: async () => {}, scrollIntoViewIfNeeded: async () => {}, boundingBox: async () => b };
};
async function teclear(texto, delay = 70) { await page.keyboard.type(texto, { delay }); }

// Si algo falla a media toma: captura de la pantalla y texto visible, para saber dónde quedó.
process.on('uncaughtException', async (e) => {
  console.error(e.message?.split('\n')[0]);
  try {
    await page.screenshot({ path: 'research/rv/fallo.png' });
    console.error('pantalla:', (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 700));
    console.error('diálogo:', (await page.getByRole('dialog').allInnerTexts()).join(' | ').replace(/\s+/g, ' ').slice(0, 500));
  } catch { /* sin pantalla */ }
  process.exit(1);
});

// ── Preparación (no se graba) ──
// 1) Este equipo se registra como caja (en una tablet de mesero no hace falta; en la del cajero sí).
await page.goto(FRONT + '/restaurant/map', { waitUntil: 'networkidle' });
await mesa('T4').waitFor({ timeout: 30000 });
const registrar = page.getByRole('button', { name: 'Registrar equipo' });
// El botón aparece cuando la app termina de preguntar por el equipo: se espera a que salga «Registrar equipo» o «Cerrar caja».
await registrar.or(page.getByRole('button', { name: 'Cerrar caja' })).waitFor({ timeout: 30000 });
if (await registrar.isVisible()) {
  await registrar.click();
  await page.getByPlaceholder(/PC mostrador/).fill('Equipo video');
  await page.getByRole('button', { name: 'Guardar caja del equipo' }).click();
  await page.getByRole('button', { name: 'Cerrar caja' }).waitFor({ timeout: 20000 });
}
// 2) Se visitan antes las pantallas del recorrido: el Vite de desarrollo compila cada una la primera vez que se abre
// y el video mostraría el spinner. Las cuentas T5/T8/T9 las abrió `preparar` (la 1.ª de la lista es una cuenta ajena a la toma).
const ids = JSON.parse(fs.readFileSync(ESTADO, 'utf8')).cuentas;
const calentar = ['/restaurant/cuentas', `/restaurant/orders/${ids.at(-2)}`, `/restaurant/cobro?orden=${ids.at(-2)}`, '/restaurant/areas', '/restaurant/tables', '/restaurant/print-routes',
  '/restaurant/charges', '/restaurant/discounts', '/restaurant/cash-closings', '/restaurant/statistics', '/restaurant/reports'];
for (const ruta of calentar) {
  await page.goto(FRONT + ruta, { waitUntil: 'networkidle' });
  await wait(1500);
}
await page.goto(FRONT + '/', { waitUntil: 'load' });
await page.getByText('Accesos Directos').first().waitFor({ timeout: 30000 });
await wait(800);
await g.empezar();

// ── Dónde está ──
await parte('menu', async ({ clicEn, moverEn }) => {
  await clicEn(page.locator('header button').first(), 'menú', { evento: 'menu' });
  await clicEn(page.getByText('Restaurante', { exact: true }).last(), 'Restaurante', { evento: 'grupo', antes: 0.3 });
  await wait(300);   // el panel despliega las opciones del módulo
  const op = (t) => page.getByText(t, { exact: true }).last();
  await moverEn(op('Mapa de mesas'), 'mapa', { ms: 350 });
  await moverEn(op('Cuentas'), 'cuentas', { ms: 350 });
  await moverEn(op('Cobrar'), 'cobro', { ms: 350 });
  await moverEn(op('Áreas'), 'configuración', { ms: 350 });
  await moverEn(op('Reportes'), 'reportes', { ms: 350 });
  await clicEn(op('Mapa de mesas'), 'mapa', { n: 1, evento: 'opcion-mapa', ms: 450 });
});

// ── El mapa ──
await parte('mapa', async ({ moverEn }) => {
  await moverEn(page.getByText('Terraza', { exact: true }).first(), 'Terraza');
  await moverEn(page.getByText('Salón', { exact: true }).first(), 'Salón');
  await moverEn(mesa('T3'), 'verde');
  await moverEn(mesa('T1'), 'rojo');
  await moverEn(page.getByText(/^Libres/).first(), 'Abajo');
  await moverEn(page.getByText(/^Ocupadas/).first(), 'estado');
}, 0.55, {
  preparar: async () => {
    await mesa('T4').waitFor({ timeout: 30000 });
    await page.getByText(/^Libres/).first().waitFor();
    await wait(1200);
    await fija('t4', mesa('T4'));
  },
});

// ── Abrir una mesa ──
await parte('abrir', async ({ clicEn }) => {
  await clicEn(cajas.t4, 'tócala', { evento: 'mesa-t4', antes: 0.28 });
  await clicEn(page.getByRole('button', { name: /Abrir cuenta nueva/ }), 'cuenta', { evento: 'abrir-cuenta' });
}, 0.05);   // la orden tarda en abrir: el video corta apenas termina la frase y no muestra el spinner

// ── Tomar la orden ──
await parte('catalogo', async ({ clicEn, moverEn, cuando }) => {
  await moverEn(cajas.cafe, 'catálogo');
  await moverEn(cajas.capuchino, 'foto');
  await clicEn(cajas.buscador, 'buscador', { evento: 'buscador' });
  await cuando('nombre', { antes: 0 });
  await teclear('pap', 110);
  // Se borra lo escrito antes de elegir la categoría (con la búsqueda puesta, Carnes no mostraría nada).
  await cuando('elige', { antes: 0 });
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  await moverEn(cajas.carnes, 'categoría');
  await clicEn(cajas.carnes, 'Carnes', { evento: 'cat-carnes' });
}, 0.55, {
  preparar: async () => {
    await cuentaNueva();
    await plato('Hamburguesa sencilla').waitFor({ timeout: 30000 });
    await fotosListas();
    await wait(600);
    // El catálogo no se mueve: las posiciones se miden una vez (ver `fija`).
    await fija('cafe', plato('Café negro'));
    await fija('capuchino', plato('Capuchino'));
    await fija('churrasco', plato('Churrasco'));
    await fija('limonada', plato('Limonada'));
    await fija('cerveza', plato('Cerveza nacional'));
    await fija('pupusa', plato('Pupusa revuelta'));
    await fija('buscador', buscador());
    await fija('carnes', page.getByText('Carnes', { exact: true }).first());
  },
});

await parte('agregar', async ({ clicEn, moverEn }) => {
  await clicEn(cajas.churrasco, 'churrasco', { evento: 'churrasco-1' });
  await clicEn(cajas.churrasco, 'otra vez', { evento: 'churrasco-2' });
  await clicEn(cajas.limonada, 'limonada', { evento: 'limonada' });
  await moverEn(page.getByText('Total', { exact: true }).last(), 'cuenta');
}, 0.55, {
  preparar: async () => {
    await page.getByText('Todas', { exact: true }).first().click();
    await buscador().fill('');
    await wait(900);
  },
});

await parte('indicacion', async ({ clicEn, moverEn }) => {
  await clicEn(lineaDe('Churrasco'), 'tócalo', { evento: 'linea' });
  await dialogo().waitFor();
  await moverEn(dialogo().getByText(/cantidad/i).first(), 'cantidad');
  await clicEn(dialogo().getByRole('button', { name: 'Sin cebolla', exact: true }), 'sin cebolla', { evento: 'sin-cebolla' });
  await clicEn(dialogo().getByRole('button', { name: 'Listo' }), 'impresa', { evento: 'listo' });
});

// ── Enviar a cocina ──
await parte('enviar', async ({ clicEn, moverEn }) => {
  await clicEn(page.getByRole('button', { name: /Enviar a cocina/ }), 'Enviar', { evento: 'enviar' });
  await moverEn(cajas.t4, 'rojo');
});

// ── Cuentas abiertas ──
await parte('cuentas', async ({ clicEn, moverEn, cuando }) => {
  await clicEn(riel('/restaurant/cuentas'), 'cuentas', { evento: 'cuentas' });
  await moverEn(page.getByText(/^Mesa T\d/).first(), 'mesa');
  await moverEn(page.getByText(/· hace /).first(), 'mesero');
  await moverEn(page.getByText(/^\$\d+\.\d\d$/).first(), 'total');
  await moverEn(page.getByText(/^Mesa\s*·/).first(), 'mesa', { n: 1 });
  await moverEn(page.getByText(/^Mostrador\s*·/).first(), 'mostrador');
  await cuando('Control', { antes: 0.45 });
  await tecla('Control+b', 'Ctrl + B', { evento: 'ctrl-b', palabra: 'Control' });
});

// ── Agregar más platillos a una cuenta abierta ──
await parte('agregar-mas', async ({ clicEn, moverEn }) => {
  await page.keyboard.press('Escape');
  await clicEn(page.getByText('Mesa T4', { exact: true }).first(), 'abre', { evento: 'abre-cuenta' });
  await clicEn(cajas.cerveza, 'cerveza', { evento: 'cerveza' });
  await moverEn(page.getByText(/^Enviado/).first(), 'hora');
  await moverEn(page.getByText(/Sin enviar/).first(), 'Sin enviar');
});

// ── Cobrar ──
await parte('cobrar', async ({ clicEn, moverEn }) => {
  await clicEn(page.getByRole('button', { name: 'Cobrar', exact: true }), 'Cobrar', { n: 1, evento: 'cobrar', antes: 0.3 });
  await dialogo().waitFor();
  await moverEn(dialogo().getByRole('button', { name: 'Solo cobrar' }), 'Solo cobrar');
  await clicEn(dialogo().getByRole('button', { name: 'Enviar y cobrar' }), 'cobrar', { n: 3, antes: 0.1, evento: 'enviar-y-cobrar' });
}, 0.05);   // la pantalla de cobro tarda en abrir: se corta apenas termina la frase

await parte('cobro-platillos', async ({ clicEn, moverEn }) => {
  const fila = page.getByRole('button').filter({ hasText: 'Cerveza nacional' }).first();
  await clicEn(fila, 'desmarcas', { evento: 'desmarcar' });
  await moverEn(page.getByText('Total', { exact: true }).last(), 'cobras');
  await clicEn(fila, 'cuenta', { evento: 'marcar' });
}, 0.55, {
  preparar: async () => {
    await page.waitForURL(/\/restaurant\/cobro/, { timeout: 60000 });
    await page.getByText('Cerveza nacional').first().waitFor({ timeout: 30000 });
    await wait(900);
  },
});

await parte('cobro-cargos', async ({ clicEn, moverEn }) => {
  const propina = page.getByRole('button', { name: /Propina/ });
  await moverEn(propina, 'propina');
  await clicEn(propina, 'tócala', { evento: 'propina-off' });
  await clicEn(propina, 'otra vez', { evento: 'propina-on' });
  await moverEn(page.getByText('Descuento a la cuenta'), 'descuentos');
  await clicEn(page.getByRole('button', { name: /Empleado/ }), 'Empleado', { evento: 'descuento' });
});

await parte('documento', async ({ moverEn }) => {
  await moverEn(page.getByRole('button', { name: 'Factura', exact: true }), 'Factura');
  await moverEn(page.getByRole('button', { name: 'CCF', exact: true }), 'fiscal');
  await moverEn(page.getByRole('button', { name: 'Ticket', exact: true }), 'ticket');
}, 0.55, {
  // El descuento de la parte anterior se quita: la cuenta se cobra completa, con números claros.
  preparar: async () => {
    await page.getByRole('button', { name: /Empleado/ }).click();
    await wait(1000);
  },
});

await parte('pago', async ({ clicEn, moverEn }) => {
  await clicEn(page.getByRole('button', { name: /^Cobrar \$/ }), 'Cobrar', { evento: 'cobrar-total' });
  await dialogo().waitFor();
  await moverEn(dialogo().getByText('Efectivo', { exact: true }).first(), 'efectivo');
  await moverEn(dialogo().getByText('Tarjeta débito', { exact: true }), 'tarjeta');
  await moverEn(dialogo().getByText('Transferencia', { exact: true }), 'transferencia');
  await clicEn(dialogo().getByRole('button', { name: '$50.00' }), 'monto', { evento: 'monto-50' });
  await moverEn(dialogo().getByText('Su cambio'), 'cambio');
});

await parte('listo', async ({ clicEn, moverEn }) => {
  await clicEn(dialogo().getByRole('button', { name: /^Cobrar/ }).last(), 'cobro', { evento: 'confirmar-cobro' });
  if (!(await page.getByText('Venta cobrada').waitFor({ timeout: 9000 }).then(() => true, () => false))) {
    console.log('el cobro no respondió: se repite el clic');
    await dialogo().getByRole('button', { name: /^Cobrar/ }).last().click();
  }
  await page.getByText('Venta cobrada').waitFor({ timeout: 30000 });
  await moverEn(page.getByText('Cambio para el cliente'), 'cliente');
  await moverEn(page.getByRole('button', { name: /Ver ticket/ }), 'ticket');
  await clicEn(page.getByRole('button', { name: 'Listo', exact: true }), 'cerrar', { evento: 'listo' });
});

// ── Para llevar y mostrador ──
await parte('llevar', async ({ clicEn, moverEn }) => {
  await clicEn(page.getByRole('button', { name: /Para llevar/ }).first(), 'para llevar', { evento: 'para-llevar' });
  await dialogo().waitFor();
  await clicEn(dialogo().getByRole('textbox'), 'nombre', { evento: 'campo-nombre' });
  await teclear('Sra. Ana', 40);
  await clicEn(dialogo().getByRole('button', { name: 'Abrir cuenta' }), 'abre', { evento: 'abrir-llevar' });
  await cuentaNueva();
  await clicEn(cajas.pupusa, 'platillo', { evento: 'pupusa' });
  const chip = page.locator('[data-linea]').getByText('Para llevar', { exact: true }).first();
  // La línea se vuelve a dibujar al llegar el precio y el elemento puede soltarse: si pasa, se sigue sin el gesto.
  await moverEn(chip, 'para llevar', { n: 1 }).catch((e) => console.log('sin chip:', e.message.split('\n')[0]));
  await moverEn(riel('/restaurant/mostrador'), 'Venta de mostrador');
}, 0.55, {
  preparar: async () => {
    await mesa('T4').waitFor({ timeout: 30000 });
    await page.getByRole('button', { name: /Para llevar/ }).first().waitFor();
    await wait(1000);
  },
});

// ── Anular ──
await parte('anular-abrir', async ({ clicEn }) => {
  await clicEn(cajas.t5, 'salió', { evento: 'mesa-t5' });
  await clicEn(page.getByRole('button', { name: /Ver cuenta/ }), 'cuenta', { evento: 'ver-cuenta' });
}, 0.55, {
  // La cuenta para llevar de la parte anterior queda con su platillo (la anula `limpiar`): se vuelve al mapa fuera del video.
  preparar: async () => {
    await page.goto(FRONT + '/restaurant/map', { waitUntil: 'networkidle' });
    await mesa('T5').waitFor({ timeout: 30000 });
    await wait(1200);
    await fija('t5', mesa('T5'));
  },
});

await parte('anular-platillo', async ({ clicEn }) => {
  await clicEn(lineaDe('Pupusa revuelta'), 'platillo', { evento: 'linea-enviada' });
  await dialogo().waitFor();
  await clicEn(dialogo().getByRole('button', { name: 'Quitar' }), 'Quitar', { evento: 'quitar' });
  await clicEn(dialogo().getByRole('textbox'), 'motivo', { evento: 'campo-motivo' });
  await teclear('Pedido repetido', 45);
  await clicEn(dialogo().getByRole('button', { name: 'Quitar' }), 'bitácora', { evento: 'confirmar-quitar' });
}, 0.55, {
  preparar: async () => {
    await page.waitForURL(/\/restaurant\/orders\//, { timeout: 60000 });
    await plato('Hamburguesa sencilla').waitFor({ timeout: 30000 });
    await fotosListas();
    await wait(800);
  },
});

await parte('anular-cuenta', async ({ clicEn }) => {
  await clicEn(page.getByRole('button', { name: 'Más acciones de la cuenta' }), 'menú', { evento: 'menu-cuenta' });
  await clicEn(page.getByRole('menuitem', { name: /Anular cuenta/ }), 'Anular cuenta', { evento: 'anular-cuenta' });
  await dialogo().waitFor();
  await clicEn(dialogo().getByRole('textbox'), 'motivo', { evento: 'campo-motivo-cuenta' });
  await teclear('Mesa equivocada', 55);
  await wait(300);
  await clic(dialogo().getByRole('button', { name: 'Anular cuenta' }));
});

// ── Configuración ──
await parte('areas', async ({ clicEn, moverEn }) => {
  await clicEn(riel('/restaurant/areas'), 'Áreas', { evento: 'areas' });
  await moverEn(page.getByText('Terraza', { exact: true }).first(), 'Terraza');
  await clicEn(riel('/restaurant/tables'), 'Mesas', { evento: 'mesas' });
  await moverEn(page.getByText('Capacidad', { exact: true }).first(), 'capacidad');
  await moverEn(page.getByText('Forma', { exact: true }).first(), 'forma');
}, 0.55, {
  // Las pantallas se visitan antes con clics en el riel (sin recargar la página): los datos quedan en la caché de la app y
  // al mostrarlas en la toma salen al instante, sin esperar al servidor. Todo esto queda fuera del video.
  preparar: async () => {
    await mesa('T4').waitFor({ timeout: 30000 }).catch(() => {});
    for (const ruta of ['areas', 'tables', 'print-routes', 'charges', 'discounts', 'cash-closings', 'statistics', 'reports']) {
      await clic(riel('/restaurant/' + ruta));
      await wait(2500);
    }
    await clic(riel('/restaurant/map'));
    await mesa('T4').waitFor({ timeout: 30000 });
    await wait(800);
  },
});

await parte('rutas', async ({ clicEn, moverEn }) => {
  await clicEn(riel('/restaurant/print-routes'), 'rutas', { evento: 'rutas' });
  await moverEn(page.getByText('Bebidas frías').first(), 'impresora');
  await moverEn(page.getByText('Bar', { exact: true }).first(), 'barra');
});

await parte('cargos', async ({ clicEn, moverEn }) => {
  await clicEn(riel('/restaurant/charges'), 'Cargos', { evento: 'cargos' });
  await moverEn(page.getByText('10.00 %').first(), 'porcentaje');
  await clicEn(riel('/restaurant/discounts'), 'Descuentos', { evento: 'descuentos' });
  await moverEn(page.getByText('Empleado', { exact: true }).first(), 'meseros');
});

// ── Cierre y reportes ──
await parte('cierre', async ({ clicEn, moverEn }) => {
  await clicEn(riel('/restaurant/cash-closings'), 'Cierres', { evento: 'cierres' });
  await moverEn(page.getByText('Arqueo', { exact: true }).first(), 'arqueo');
});

await parte('reportes', async ({ clicEn, moverEn }) => {
  await clicEn(riel('/restaurant/statistics'), 'Estadísticas', { evento: 'estadisticas' });
  await moverEn(page.getByText('Ventas del periodo'), 'ventas');
  await moverEn(page.getByText('Ticket promedio', { exact: true }), 'ticket promedio');
  await moverEn(page.getByText('Ventas por hora'), 'hora');
  await clicEn(riel('/restaurant/reports'), 'Reportes', { evento: 'reportes' });
  await moverEn(page.getByText('Cuentas cobradas', { exact: true }).first(), 'cuentas cobradas');
  await moverEn(page.getByText('Platillos vendidos', { exact: true }).first(), 'platillos vendidos');
});

await parte('fin', async ({ clicEn }) => {
  await clicEn(riel('/restaurant/map'), 'mesa', { evento: 'mapa-final' });
}, 0.55);

await g.terminar();
demo('limpiar');
