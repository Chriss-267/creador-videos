// Datos del ANUNCIO DE RESTAURANTE en la empresa demo LOCAL (Comercial El Roble). Solo toca la BD local.
//
//   node scripts/demo-restaurante.mjs preparar  → empresa con nombre de restaurante y el VERDE de Greener, FOTO real
//                                                 en 13 platillos y el resto del catálogo oculto (can_be_sold=false)
//   node scripts/demo-restaurante.mjs mesas     → abre cuentas con platillos en algunas mesas de la Terraza (el mapa
//                                                 tiene que verse con vida); anota sus ids
//   node scripts/demo-restaurante.mjs revertir  → anula las cuentas que creó y siguen abiertas, y
//                                                 deja empresa, fotos y catálogo como estaban (las ventas de la toma quedan)
//
// La empresa demo la comparten otras pruebas: aquí nada se borra "por empresa", solo lo anotado en el estado.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { conBd } from './demo-anuncio.mjs';
import { EMPRESA_DEMO as E } from './demo-db.mjs';

export const ESTADO_REST = 'research/demo-restaurante-estado.json';
const API = 'http://localhost:3000/api';
const NOMBRE = 'Restaurante El Roble';
const VERDE = '#3E9B35'; // verde de Greener un tono más oscuro, para que el texto blanco de los botones se lea

// SKU del platillo → foto (licencias en research/productos-foto/creditos.json y research/anuncio-rest/creditos.json).
const F1 = 'research/productos-foto/';
const F2 = 'research/anuncio-rest/fotos/';
export const FOTOS = {
  'DEMO-REST-PUPUSA-REVUELTA': F1 + 'AD-PUPUSA.jpg',
  'DEMO-REST-HAMBURGUESA-SENCILLA': F2 + 'REST-HAMBURGUESA.jpg',
  'DEMO-REST-CHURRASCO': F2 + 'REST-CARNE.jpg',
  'DEMO-REST-ENSALADA-DE-POLLO': F2 + 'REST-ENSALADA.jpg',
  'DEMO-REST-PAPAS-FRITAS': F2 + 'REST-PAPAS.jpg',
  'DEMO-REST-EMPANADAS-DE-LECHE': F1 + 'AD-EMPANADA.jpg',
  'DEMO-REST-CAFE-NEGRO': F1 + 'AD-CAFE.jpg',
  'DEMO-REST-CAPUCHINO': F1 + 'AD-CAPUCHINO.jpg',
  'DEMO-REST-HORCHATA': F1 + 'AD-HORCHATA.jpg',
  'DEMO-REST-LIMONADA': F2 + 'REST-LIMONADA.jpg',
  'DEMO-REST-CERVEZA-NACIONAL': F2 + 'REST-CERVEZA.jpg',
  'DEMO-REST-FLAN-DE-CARAMELO': F2 + 'REST-FLAN.jpg',
  'DEMO-REST-PASTEL-DE-CHOCOLATE': F1 + 'AD-PASTEL.jpg',
};

// Cuentas que dejan el mapa "con vida" antes de grabar: mesa → platillos (SKU, cantidad).
const MESAS = {
  T2: [['DEMO-REST-CAFE-NEGRO', 2], ['DEMO-REST-EMPANADAS-DE-LECHE', 1]],
  T5: [['DEMO-REST-PUPUSA-REVUELTA', 4], ['DEMO-REST-HORCHATA', 2]],
  T8: [['DEMO-REST-HAMBURGUESA-SENCILLA', 2], ['DEMO-REST-PAPAS-FRITAS', 2], ['DEMO-REST-CERVEZA-NACIONAL', 2]],
  T9: [['DEMO-REST-CHURRASCO', 2], ['DEMO-REST-ENSALADA-DE-POLLO', 1], ['DEMO-REST-LIMONADA', 3], ['DEMO-REST-FLAN-DE-CARAMELO', 2]],
  // La que se cobra en la toma (solo con «mesas T10»): queda anotada como cuentaCobro.
  T10: [['DEMO-REST-CHURRASCO', 2], ['DEMO-REST-ENSALADA-DE-POLLO', 1], ['DEMO-REST-LIMONADA', 3], ['DEMO-REST-FLAN-DE-CARAMELO', 2]],
};
const POR_DEFECTO = ['T2', 'T5', 'T8', 'T9'];

const leer = () => JSON.parse(fs.readFileSync(ESTADO_REST, 'utf8'));
const guardar = (e) => fs.writeFileSync(ESTADO_REST, JSON.stringify(e, null, 1));

/** La grabación anota las ventas que emite y las cuentas que abre, para que `revertir` las quite. */
export function anotar(tipo, id) {
  const e = leer();
  e[tipo] = [...new Set([...(e[tipo] ?? []), id])];
  guardar(e);
}

/** Token de Mario (dueño demo) para llamar a la API como lo hace el front. */
async function sesionApi() {
  const { abrirSesion } = await import('./sesion.mjs');
  const { clave } = JSON.parse(fs.readFileSync('research/demo-pyme-estado.json', 'utf8'));
  const { browser, page } = await abrirSesion({ usuario: 'mario@elroble.example.com', clave });
  const token = await page.evaluate(() => {
    for (const st of [localStorage, sessionStorage]) {
      try { const v = JSON.parse(st.getItem('greener-auth-storage')); if (typeof v?.state?.token === 'string') return v.state.token; } catch { /* vacío */ }
    }
    return null;
  });
  if (!token) throw new Error('No encontré el token de la sesión en el front');
  const req = async (metodo, ruta, data, multipart) => {
    const r = await page.request.fetch(API + ruta, { method: metodo, headers: { Authorization: `Bearer ${token}` }, ...(multipart ? { multipart } : data ? { data } : {}) });
    if (!r.ok()) throw new Error(`${metodo} ${ruta} → ${r.status()} ${(await r.text()).slice(0, 200)}`);
    return r.json().catch(() => null);
  };
  return { browser, req };
}

async function preparar() {
  if (fs.existsSync(ESTADO_REST)) throw new Error(`Ya está preparado (${ESTADO_REST}). Usa "revertir" primero.`);
  const skus = Object.keys(FOTOS);
  const antes = await conBd(async (c) => {
    const emp = (await c.query('select name, primary_color from companies where id = $1', [E])).rows[0];
    const prods = (await c.query('select id, sku, image from products where company_id = $1 and sku = any($2)', [E, skus])).rows;
    const ocultos = (await c.query('select id from products where company_id = $1 and can_be_sold and is_active and not (sku = any($2))', [E, skus])).rows.map((r) => r.id);
    return { emp, prods, ocultos };
  });
  if (antes.prods.length !== skus.length) throw new Error(`Faltan platillos: ${skus.filter((s) => !antes.prods.some((p) => p.sku === s)).join(', ')}`);
  guardar({ empresa: antes.emp, imagenes: antes.prods.map((p) => ({ id: p.id, image: p.image })), ocultos: antes.ocultos, cuentas: [], ventas: [] });

  await conBd(async (c) => {
    await c.query('BEGIN');
    try {
      await c.query('update companies set name = $2, primary_color = $3 where id = $1', [E, NOMBRE, VERDE]);
      await c.query('update products set can_be_sold = false where id = any($1::uuid[])', [antes.ocultos]);
      await c.query('COMMIT');
    } catch (err) { await c.query('ROLLBACK'); throw err; }
  });

  const { browser, req } = await sesionApi();
  for (const p of antes.prods) {
    const archivo = path.resolve(FOTOS[p.sku]);
    await req('PATCH', `/products/${p.id}`, null, { image: { name: `${p.sku.toLowerCase()}.jpg`, mimeType: 'image/jpeg', buffer: fs.readFileSync(archivo) } });
    console.log('foto', p.sku);
  }
  await browser.close();
  console.log(`preparado: "${NOMBRE}" en verde, ${antes.prods.length} platillos con foto, ${antes.ocultos.length} productos ocultos`);
}

async function mesas() {
  const e = leer();
  const { browser, req } = await sesionApi();
  const mesasApi = await req('GET', '/restaurant/tables');
  const productos = await conBd(async (c) => (await c.query('select id, sku from products where company_id = $1 and sku = any($2)', [E, Object.keys(FOTOS)])).rows);
  const idDe = Object.fromEntries(productos.map((p) => [p.sku, p.id]));
  const elegidas = process.argv[3] ? process.argv[3].split(',') : POR_DEFECTO;
  for (const [mesa, platos] of Object.entries(MESAS).filter(([m]) => elegidas.includes(m))) {
    const t = (Array.isArray(mesasApi) ? mesasApi : mesasApi.items ?? mesasApi.data).find((x) => x.name === mesa);
    if (!t) throw new Error(`No existe la mesa ${mesa}`);
    const orden = await req('POST', '/restaurant/orders', { id: randomUUID(), type: 'mesa', tableIds: [t.id] });
    e.cuentas = [...new Set([...(e.cuentas ?? []), orden.id])];
    if (mesa === 'T10') e.cuentaCobro = orden.id;
    guardar(e);
    await req('POST', `/restaurant/orders/${orden.id}/items`, { items: platos.map(([sku, q]) => ({ id: randomUUID(), productId: idDe[sku], quantity: q, modifierIds: [] })) });
    await req('POST', `/restaurant/orders/${orden.id}/send`).catch((err) => console.log('enviar', mesa, err.message));
    console.log('cuenta abierta en', mesa, '#' + orden.orderNumber);
  }
  await browser.close();
}

async function revertir() {
  const e = leer();
  // Cuentas que siguen abiertas: se anulan con la API (deja bitácora); las cobradas quedan cerradas.
  if ((e.cuentas ?? []).length) {
    const { browser, req } = await sesionApi();
    for (const id of e.cuentas) {
      try {
        const o = await req('GET', `/restaurant/orders/${id}`);
        if (o.status !== 'abierta') continue;
        await req('POST', `/restaurant/orders/${id}/cancel`, { version: o.version, motivo: 'Datos de grabación del anuncio' });
        console.log('anulada', '#' + o.orderNumber);
      } catch (err) { console.log('no se pudo anular', id, err.message); }
    }
    await browser.close();
  }
  await conBd(async (c) => {
    await c.query('BEGIN');
    try {
      // Las ventas de la grabación (local, sello simulado) se dejan: son de la demo y borrarlas arrastra cuentas
      // cobradas, caja y bitácora. Quedan anotadas en el estado por si hay que ubicarlas.
      await c.query('update companies set name = $2, primary_color = $3 where id = $1', [E, e.empresa.name, e.empresa.primary_color]);
      for (const p of e.imagenes) await c.query('update products set image = $2 where id = $1', [p.id, p.image]);
      await c.query('update products set can_be_sold = true where id = any($1::uuid[])', [e.ocultos]);
      // El equipo del POS que registró la grabación (los que ya estaban se quedan).
      if (e.equiposAntes) await c.query('delete from pos_devices where company_id = $1 and not (id = any($2::uuid[]))', [E, e.equiposAntes]);
      await c.query('COMMIT');
    } catch (err) { await c.query('ROLLBACK'); throw err; }
  });
  fs.rmSync(ESTADO_REST);
  console.log('revertido: empresa, fotos y catálogo como estaban');
}

const accion = process.argv[2];
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve('scripts/demo-restaurante.mjs')) {
  if (accion === 'preparar') await preparar();
  else if (accion === 'mesas') await mesas();
  else if (accion === 'revertir') await revertir();
  else throw new Error('Uso: preparar | mesas | revertir');
}
