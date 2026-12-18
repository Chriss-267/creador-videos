// Graba el recorrido de Productos y Categorías en Greener LOCAL (empresa demo "Restaurante El Roble").
// Cada toma llama a `demo-productos.mjs preparar` al empezar (borra lo que dejó una toma anterior y oculta todo lo que
// no sea un platillo DEMO-REST-*) y a `limpiar` al terminar (borra el producto y la categoría que crea el video y
// devuelve orden y estado activo exactos).
//
// SINCRONÍA: cada acción visible va amarrada a la palabra de la frase que la nombra (`clicEn`, `moverEn`, `cuando`
// de grabador.mjs, con los tiempos por palabra de voz.json). Ningún tramo debe pasar de lo que dura su frase: si una
// acción tarda más, el log avisa "tarde …". Si cambias un texto del guion, vuelve a correr `tts.mjs` ANTES de grabar.
// Uso: node scripts/grabar-productos.mjs --modulo=productos [--prueba]
import { execFileSync } from 'node:child_process';
import { MODULO, REC_DIR, leer } from './modulo.mjs';
import { crearGrabador } from './grabador.mjs';

if (MODULO !== 'productos') throw new Error('Este recorrido es de Productos: corre con --modulo=productos');
const PRUEBA = process.argv.includes('--prueba');
const demo = (accion) => execFileSync('node', ['scripts/demo-productos.mjs', accion], { stdio: 'inherit' });

// Lo mismo que borra demo-productos.mjs: si cambias un nombre, cámbialo en los dos.
const PRODUCTO = 'Licuado de fresa';
const SKU = 'VID-LIC-01';
const CATEGORIA = 'Jugos naturales';

const guion = leer('guion.json');
let voz = null;
try { voz = leer('voz.json'); } catch { /* sin voz todavía: se estima por palabras */ }
if (voz && !voz.partes[guion.partes[0].id]?.palabras) console.log('AVISO: voz.json no trae tiempos por palabra (motor azure o tts viejo): la sincronía será aproximada');

// El backend de desarrollo se reinicia solo cuando alguien toca su código (watch): sin él la pantalla muestra "Sin conexión".
// Se espera hasta 3 min a que responda antes de empezar.
for (let i = 0; ; i++) {
  const ok = await fetch('http://localhost:3000/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then((r) => r.status < 500, () => false);
  if (ok) break;
  if (i > 36) throw new Error('El backend local (:3000) no responde');
  await new Promise((r) => setTimeout(r, 5000));
}
demo('preparar');
const g = await crearGrabador({ outDir: REC_DIR, guion, voz, prueba: PRUEBA, movimientoPreciso: true });
const { page, FRONT, wait, clic, tecla, parte } = g;

const vistaTabla = () => page.locator('[aria-label="table view"]');
const buscador = () => page.locator('input[placeholder^="Buscar productos"]').first();
// Las flechas de orden: el Tooltip le pone su texto a la <span> que envuelve el botón.
const flecha = (fila, nombre) => fila.locator(`span[aria-label="${nombre}"] button`);
const fila = (texto) => page.getByRole('row').filter({ hasText: texto }).first();
const encabezado = (nombre) => page.getByRole('columnheader', { name: nombre });

/** Escribe en el campo con foco (reemplaza lo que haya). */
async function teclear(texto, delay = 70) {
  await page.keyboard.press('Control+a');
  await page.keyboard.type(texto, { delay });
}

/**
 * Menú de módulos (botón de la barra de arriba) → grupo → opción, cada clic amarrado a su palabra:
 * `palabras` = { menu, grupo, opcion } (cada una: 'palabra' o ['palabra', n]).
 */
async function irAlMenu({ clicEn }, grupo, opcion, palabras) {
  const p = (x) => (Array.isArray(x) ? { palabra: x[0], n: x[1] } : { palabra: x, n: 0 });
  const [m, gr, op] = [p(palabras.menu), p(palabras.grupo), p(palabras.opcion)];
  await clicEn(page.locator('header button').first(), m.palabra, { n: m.n, evento: 'menu' });
  // .last(): el menú es un panel al final del DOM; antes están el título de la página y la miga de pan.
  await clicEn(page.getByText(grupo, { exact: true }).last(), gr.palabra, { n: gr.n, evento: 'grupo' });
  await wait(300);   // el panel despliega las opciones del grupo
  await clicEn(page.getByText(opcion, { exact: true }).last(), op.palabra, { n: op.n, evento: 'opcion-' + opcion, ms: 400 });
}

// ── Preparación (no se graba): el recorrido empieza en el inicio, con la sesión iniciada ──
// Se visitan antes las pantallas del recorrido: el Vite de desarrollo compila cada una la primera vez que se abre
// y el video mostraría el spinner de carga. Con el módulo ya en caché, la navegación es instantánea.
for (const ruta of ['/sales/products', '/sales/products/create', '/sales/categories', '/sales/categories/create']) {
  await page.goto(FRONT + ruta, { waitUntil: 'networkidle' });
  await wait(1500);
}
await page.goto(FRONT + '/', { waitUntil: 'load' });
await page.getByText('Accesos Directos').first().waitFor({ timeout: 30000 });
await wait(800);
await g.empezar();

// ── Dónde está ──
await parte('menu', async (h) => {
  await irAlMenu(h, 'Ventas', 'Productos', { menu: 'menú', grupo: 'Ventas', opcion: ['Productos', 1] });
});

// ── El listado ──
await parte('listado', async ({ clicEn, moverEn }) => {
  await moverEn(page.locator('img').nth(2), 'foto');
  await clicEn(vistaTabla(), 'botón', { evento: 'vista-tabla' });
  await encabezado('SKU').waitFor();
  await moverEn(encabezado('SKU'), 'SKU');
  await moverEn(encabezado('Categoría'), 'categoría');
  await moverEn(encabezado('Precio'), 'precio', { n: 1 });
}, 0.6, {
  preparar: async () => {
    await buscador().waitFor();
    await page.locator('img').nth(2).waitFor().catch(() => {});
    await wait(1200);
  },
});

// ── Buscar y filtrar ──
await parte('buscar', async ({ cuando, moverEn }) => {
  await cuando('Control', { antes: 0.55 });   // la etiqueta "Ctrl + B" sale al llamar y la tecla cae 250 ms después
  await tecla('Control+b', 'Ctrl + B', { evento: 'ctrl-b', palabra: 'Control' });
  // Se escribe enseguida (con "llegas"): el filtro responde con un retraso que no controlamos y el cursor va al resultado
  // recién con "nombre", ya con la tabla filtrada.
  await cuando('llegas', { antes: 0.2 });
  await page.keyboard.type('pupusa', { delay: 110 });
  await moverEn(page.getByText('Pupusa de queso', { exact: true }), 'SKU');
  // Se limpia pronto (con "código"): al vaciar la búsqueda la tabla se redibuja completa y esa carga no debe pisar la parte siguiente.
  await cuando('código', { antes: -0.2 });
  await buscador().fill('');
});

await parte('filtros', async ({ clicEn, moverEn, cuando }) => {
  await clicEn(page.getByRole('button', { name: 'Filtros avanzados' }), 'filtros', { evento: 'filtros' });
  const menu = page.getByRole('menu');
  await moverEn(menu.getByText('Estado', { exact: true }), 'activos');
  await moverEn(menu.getByText('Tipo', { exact: true }), 'servicios');
  await moverEn(menu.getByText('Categoría', { exact: true }).first(), 'categorías');
  await cuando('categorías', { antes: -1.0 });
  await page.keyboard.press('Escape');
  await wait(300);
});

// ── Crear un producto ──
await parte('nuevo', async ({ clicEn }) => {
  await clicEn(page.getByRole('button', { name: /Nuevo producto/ }), 'Nuevo', { evento: 'nuevo' });
  await page.getByText('Nombre del producto').waitFor();
  await clicEn(page.getByPlaceholder('Ej. Producto X'), 'nombre', { evento: 'campo-nombre' });
  await teclear(PRODUCTO, 70);
  await clicEn(page.getByPlaceholder('REF-001'), 'SKU', { n: 1, evento: 'campo-sku' });   // 2.ª mención: el nombre aún se está escribiendo en la 1.ª
  await teclear(SKU, 90);
});

await parte('barras', async ({ clicEn, moverEn }) => {
  await moverEn(page.getByPlaceholder('750123456789'), 'código');
  await clicEn(page.getByPlaceholder('750123456789'), 'vacío', { evento: 'campo-barras' });
});

await parte('tipo', async ({ moverEn, cuando }) => {
  await moverEn(page.getByRole('checkbox').first(), 'vende');
  await moverEn(page.getByText('Comprar', { exact: true }), 'compra');
  const tipo = page.locator('select').first();
  await moverEn(tipo, 'Tipo');
  await cuando('Insumo', { antes: 0.2 });
  await tipo.selectOption('goods');
});

await parte('precio', async ({ clicEn }) => {
  await clicEn(page.getByPlaceholder('0.00').first(), 'precio', { evento: 'campo-precio' });
  await teclear('2.75', 100);
  await clicEn(page.getByPlaceholder('0.00').nth(1), 'costo', { evento: 'campo-costo' });
  await teclear('0.90', 100);
  await clicEn(page.getByPlaceholder('Sin categoría'), 'categoría', { evento: 'campo-categoria' });
  await page.keyboard.type('Bebidas fr', { delay: 55 });
  await wait(350);
  await clic(page.getByRole('option', { name: /Bebidas frías/ }).first());
});

await parte('guardar', async ({ clicEn, cuando }) => {
  // Con el módulo de Inventario la unidad de medida vive en su pestaña; sin él, en General.
  const tabInv = page.getByRole('tab', { name: 'Inventario' });
  if (await tabInv.isVisible()) { await clicEn(tabInv, 'Inventario', { evento: 'pestana-inventario' }); await wait(400); }
  await clicEn(page.getByPlaceholder('Seleccionar unidad...'), 'unidad', { evento: 'campo-unidad' });
  await page.keyboard.type('Unidad', { delay: 55 });
  await wait(350);
  await clic(page.getByRole('option', { name: /^Unidad \(/ }).first());
  await cuando('Control', { antes: 0.55 });
  await tecla('Control+s', 'Ctrl + S', { evento: 'ctrl-s', palabra: 'Control' });
  await page.waitForURL((u) => !/\/create/.test(u.pathname), { timeout: 15000 });
});

// ── Ordenar ──
await parte('ordenar', async ({ clicEn }) => {
  // Una categoría con varios productos, ya en la primera página: Acompañamientos.
  const f = fila('Plátanos fritos');
  await clicEn(flecha(f, 'Subir'), 'sube', { evento: 'subir' });
  // Tras la primera flecha la tabla se vuelve a cargar (2-3 s): la segunda va con "bajas", varias palabras después.
  await clicEn(flecha(fila('Plátanos fritos'), 'Bajar'), 'bajas', { evento: 'bajar' });
}, 0.6, {
  // Al guardar, Greener abre el detalle del producto: Esc lo cierra y vuelve al listado (en cuadrícula) y de ahí se pasa
  // a la tabla, fuera del video: el clic de "vista de tabla" ya se vio en la parte del listado, y la tabla tarda en dibujarse.
  preparar: async () => {
    await page.keyboard.press('Escape');
    // Si el detalle no se cerró (la pantalla tardó en guardar), se vuelve al listado por la dirección.
    if (!(await buscador().waitFor({ timeout: 8000 }).then(() => true, () => false))) {
      await page.goto(FRONT + '/sales/products', { waitUntil: 'networkidle' });
      await buscador().waitFor();
    }
    await wait(500);
    await clic(vistaTabla());
    await fila('Plátanos fritos').waitFor({ timeout: 15000 });
    await wait(1000);
  },
});

// ── Desactivar ──
await parte('desactivar', async ({ clicEn }) => {
  await clicEn(fila(SKU).locator('button[aria-label="Desactivar"]'), 'botón', { evento: 'desactivar' });
}, 0.6, {
  // Con Estado = Activos (lo normal) el producto desaparece al desactivarlo: se pasa a Todos para verlo atenuado.
  // La búsqueda deja solo el producto de la toma (con Todos saldrían también los productos ocultos para el video).
  preparar: async () => {
    await clic(page.getByRole('button', { name: 'Filtros avanzados' }));
    await wait(500);
    await clic(page.getByRole('menuitem', { name: 'Todos', exact: true }));
    await wait(400);
    await page.keyboard.press('Escape');
    await wait(300);
    await clic(buscador());
    await page.keyboard.type('Licuado', { delay: 60 });
    await fila(SKU).waitFor({ timeout: 15000 });
    await wait(700);
  },
});

await parte('activar', async ({ clicEn }) => {
  await clicEn(fila(SKU).locator('button[aria-label="Activar"]'), 'botón', { evento: 'activar' });
});

// ── Categorías ──
await parte('categorias', async (h) => {
  await irAlMenu(h, 'Ventas', 'Categorías', { menu: 'menú', grupo: 'Ventas', opcion: ['Categorías', 1] });
});

await parte('nueva-categoria', async ({ clicEn, moverEn }) => {
  await clicEn(page.getByRole('link', { name: /Nueva categoría/ }), 'Nueva', { evento: 'nueva-categoria' });
  await page.getByText('Crear Categoría').waitFor();
  await clicEn(page.getByPlaceholder('Ej. Bebidas, Alimentos...'), 'nombre', { evento: 'campo-nombre-cat' });
  await teclear(CATEGORIA, 40);
  // El color es un <input type="color"> invisible sobre el círculo: se elige por valor.
  await moverEn(page.locator('input[type="color"]'), 'color', { antes: 0.15 });
  await page.locator('input[type="color"]').fill('#e67e22');
}, 0.6, {
  preparar: async () => {
    await page.getByRole('columnheader', { name: /Nombre/ }).waitFor();
    await wait(1200);
  },
});

await parte('padre', async ({ clicEn, cuando }) => {
  await clicEn(page.getByPlaceholder('Ninguna (Principal)'), 'padre', { evento: 'campo-padre' });
  await page.keyboard.type('Bebidas fr', { delay: 55 });
  await wait(400);
  await clic(page.getByRole('option', { name: /Bebidas frías/ }).first());
  await cuando('Control', { antes: 0.55 });
  await tecla('Control+s', 'Ctrl + S', { evento: 'ctrl-s-cat', palabra: 'Control' });
  await page.getByText('Detalle de Categoría').waitFor({ timeout: 15000 });
});

await parte('orden-categorias', async ({ clicEn, moverEn }) => {
  // Una categoría nueva entra de primera (orden 0), así que no tiene a dónde subir: se sube otra.
  const f = fila('Bebidas calientes');
  await f.waitFor({ timeout: 15000 });
  await moverEn(flecha(f, 'Subir'), 'flechas');
  await clicEn(flecha(f, 'Subir'), 'ordenan', { evento: 'subir-cat' });
  await clicEn(flecha(fila('Bebidas calientes'), 'Bajar'), 'orden', { evento: 'bajar-cat' });
}, 0.6, {
  // Recarga la lista (con la categoría nueva ya guardada) fuera del video.
  preparar: async () => {
    await page.goto(FRONT + '/sales/categories', { waitUntil: 'networkidle' });
    await fila('Bebidas calientes').waitFor({ timeout: 15000 });
    await wait(1500);
  },
});

await parte('cierre', async ({ moverEn }) => {
  await moverEn(page.locator('a[aria-label="Ayuda: productos y categorías"]'), 'signo');
}, 1.5);

await g.terminar();
demo('limpiar');
