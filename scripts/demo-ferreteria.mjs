// Datos del ANUNCIO DE FERRETERÍA en la empresa demo LOCAL (la de El Roble). Solo toca la BD local (se niega si no).
//
//   node scripts/demo-ferreteria.mjs preparar  → la empresa se ve como "Ferretería La Esperanza" mientras se graba:
//        productos FE-… de ferretería salvadoreña (precios en USD con IVA, código de barras, foto real),
//        categorías de ferretería, y se APAGAN (is_active=false) los productos y categorías que estaban activos,
//        anotando sus ids para devolverlos tal cual. Ajustes de pantalla limpia: sin ticket interno, sin vendedor.
//   node scripts/demo-ferreteria.mjs fotos     → sube research/productos-foto/FE-*.jpg a cada producto (API local)
//   node scripts/demo-ferreteria.mjs limpiar   → borra solo las ventas que anotó la grabación y los equipos que registró
//   node scripts/demo-ferreteria.mjs revertir  → limpiar + borra FE-… y sus categorías, reactiva lo apagado,
//                                                nombre, logo y ajustes como estaban
//
// La empresa demo la comparten otras pruebas (restaurante, QA): nada se borra "por empresa", solo por id.
// Correr "revertir" apenas termine la grabación.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EMPRESA_DEMO as E } from './demo-db.mjs';
import { conBd, LOGO_URL } from './demo-anuncio.mjs';

export const ESTADO = 'research/demo-ferreteria-estado.json';
const BRANCH = '74dc97a0-50b0-4e67-9e3d-6dea18a00071';   // Casa Matriz
const U = {
  und: '6cf4e973-1266-4bdc-b21d-753c9f5a32bd',
  lb: '0e63d8d7-2e12-4835-b28d-8666bf9cc7be',
  gal: 'e221547a-8ad6-49d9-a1cd-25ee6ade3bc0',
};
export const NOMBRE = 'Ferretería La Esperanza';
export const EQUIPO = 'Mostrador';
const FOTOS = path.resolve('research/productos-foto');

/** EAN-13 con su dígito verificador. */
function ean13(base12) {
  const s = [...base12].reduce((a, d, i) => a + (+d) * (i % 2 ? 3 : 1), 0);
  return base12 + ((10 - (s % 10)) % 10);
}

export const CATEGORIAS = ['Construcción', 'Fontanería', 'Pintura', 'Electricidad', 'Herramientas'];

// En el orden en que se ven en la rejilla (el POS muestra primero lo más nuevo). Precio CON IVA.
export const PRODUCTOS = [
  { sku: 'FE-CEM42', name: 'Cemento gris 42.5 kg', precio: 9.25, cat: 'Construcción', uom: 'und', ean: '741100500142' },
  { sku: 'FE-PVC12', name: 'Tubo PVC ½" x 6 m', precio: 3.95, cat: 'Fontanería', uom: 'und', ean: '741230011201' },
  { sku: 'FE-VAR38', name: 'Varilla corrugada ⅜" x 6 m', precio: 4.60, cat: 'Construcción', uom: 'und', ean: '741100700380' },
  { sku: 'FE-CLAVO', name: 'Clavo de 2½" (libra)', precio: 0.90, cat: 'Construcción', uom: 'lb', ean: '741100902500' },
  { sku: 'FE-PINT', name: 'Pintura de agua blanca (galón)', precio: 15.95, cat: 'Pintura', uom: 'gal', ean: '741450100011' },
  { sku: 'FE-ALAMB', name: 'Alambre de amarre (libra)', precio: 1.10, cat: 'Construcción', uom: 'lb', ean: '741100901600' },
  { sku: 'FE-BROCHA', name: 'Brocha de 3"', precio: 2.25, cat: 'Pintura', uom: 'und', ean: '741450200303' },
  { sku: 'FE-SILIC', name: 'Silicón transparente 280 ml', precio: 4.50, cat: 'Pintura', uom: 'und', ean: '750102428003' },
  { sku: 'FE-LLAVE', name: 'Llave de chorro ½"', precio: 3.75, cat: 'Fontanería', uom: 'und', ean: '741230050120' },
  { sku: 'FE-FOCO', name: 'Foco LED 9 W', precio: 1.60, cat: 'Electricidad', uom: 'und', ean: '741560009090' },
  { sku: 'FE-CINTA', name: 'Cinta métrica 5 m', precio: 3.50, cat: 'Herramientas', uom: 'und', ean: '741670005005' },
  { sku: 'FE-MART', name: 'Martillo de uña 16 oz', precio: 6.95, cat: 'Herramientas', uom: 'und', ean: '741670016016' },
  { sku: 'FE-PVC34', name: 'Tubo PVC ¾" x 6 m', precio: 5.40, cat: 'Fontanería', uom: 'und', ean: '741230013401' },
  { sku: 'FE-PVC1', name: 'Tubo PVC 1" x 6 m', precio: 7.85, cat: 'Fontanería', uom: 'und', ean: '741230010101' },
].map((p) => ({ ...p, barcode: ean13(p.ean) }));

const AJUSTES = [
  { key: 'pos.internalTicket', branch: null, value: 'off' },
  { key: 'sales.deductInventoryOnIssue', branch: null, value: false },
  { key: 'pos.askSalesperson', branch: BRANCH, value: false },
];

const leerEstado = () => JSON.parse(fs.readFileSync(ESTADO, 'utf8'));
const guardarEstado = (e) => fs.writeFileSync(ESTADO, JSON.stringify(e, null, 1));

export function anotarVenta(id) {
  const e = leerEstado();
  e.ventas = [...new Set([...(e.ventas ?? []), id])];
  guardarEstado(e);
}

const accion = process.argv[2];
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!['preparar', 'limpiar', 'revertir', 'fotos'].includes(accion)) throw new Error('Uso: preparar | fotos | limpiar | revertir');
  if (accion === 'preparar') { await conBd(preparar); await subirFotos(); }
  else if (accion === 'fotos') await subirFotos();
  else await conBd(async (c) => { await limpiar(c); if (accion === 'revertir') await revertir(c); });
}

async function preparar(c) {
  if (fs.existsSync(ESTADO)) throw new Error(`Ya está preparado (${ESTADO}). Usa "limpiar" entre tomas o "revertir".`);
  if (fs.existsSync('research/demo-anuncio-estado.json')) throw new Error('El anuncio de cafetería está preparado: revierte ese primero.');
  const antes = [];
  for (const a of AJUSTES) {
    const r = await c.query('select value from settings where company_id = $1 and key = $2 and branch_id is not distinct from $3', [E, a.key, a.branch]);
    antes.push({ ...a, value: r.rows.length ? r.rows[0].value : undefined, existia: r.rows.length > 0 });
  }
  const empresa = (await c.query('select name, legal_name, logo, logo_public_id from companies where id = $1', [E])).rows[0];
  const equiposAntes = (await c.query('select id from pos_devices where company_id = $1', [E])).rows.map((r) => r.id);
  await c.query('BEGIN');
  try {
    const prodApagados = (await c.query(`update products set is_active = false where company_id = $1 and is_active and sku not like 'FE-%' returning id`, [E])).rows.map((r) => r.id);
    const catApagadas = (await c.query('update product_categories set is_active = false where company_id = $1 and is_active returning id', [E])).rows.map((r) => r.id);
    for (const a of AJUSTES) {
      await c.query('delete from settings where company_id = $1 and key = $2 and branch_id is not distinct from $3', [E, a.key, a.branch]);
      await c.query('insert into settings (company_id, branch_id, key, value) values ($1, $2, $3, $4::jsonb)', [E, a.branch, a.key, JSON.stringify(a.value)]);
    }
    await c.query('update companies set name = $2, legal_name = $3, logo = $4, logo_public_id = null where id = $1', [E, NOMBRE, NOMBRE + ', S.A. de C.V.', LOGO_URL]);
    const catId = {};
    for (const n of CATEGORIAS) {
      catId[n] = (await c.query(`insert into product_categories (name, company_id, is_active, created_at, updated_at)
        values ($1, $2, true, now(), now()) returning id`, [n, E])).rows[0].id;
    }
    const ahora = Date.now();
    for (const [i, p] of PRODUCTOS.entries()) {
      await c.query(`insert into products (sku, name, type, inventory_method, tracking, is_active, can_be_sold, can_be_purchased,
          reference_price, reference_cost, uom_id, company_id, category_id, barcode, created_at, updated_at)
        values ($1, $2, 'goods', 'consumable', 'none', true, true, false, $3, 0, $4, $5, $6, $7, $8, $8)`,
        [p.sku, p.name, +(p.precio / 1.13).toFixed(6), U[p.uom], E, catId[p.cat], p.barcode, new Date(ahora - i * 60000)]);
    }
    await c.query('COMMIT');
    guardarEstado({ ajustes: antes, empresa, equiposAntes, prodApagados, catApagadas, categorias: Object.values(catId), ventas: [] });
    console.log(`ferretería preparada: ${PRODUCTOS.length} productos, ${CATEGORIAS.length} categorías; apagados ${prodApagados.length} productos y ${catApagadas.length} categorías`);
  } catch (e) { await c.query('ROLLBACK'); throw e; }
}

async function subirFotos() {
  const ids = await conBd(async (c) => (await c.query('select id, sku from products where company_id = $1 and sku = any($2)', [E, PRODUCTOS.map((p) => p.sku)])).rows);
  const { abrirSesion } = await import('./sesion.mjs');
  const { browser, page } = await abrirSesion();
  const token = await page.evaluate(() => {
    for (const st of [localStorage, sessionStorage]) {
      try { const v = JSON.parse(st.getItem('greener-auth-storage')); if (typeof v?.state?.token === 'string') return v.state.token; } catch { /* vacío */ }
    }
    return null;
  });
  if (!token) throw new Error('No encontré el token de la sesión en el front');
  for (const { id, sku } of ids) {
    const archivo = path.join(FOTOS, `${sku}.jpg`);
    if (!fs.existsSync(archivo)) { console.log(sku.padEnd(12), 'SIN FOTO'); continue; }
    const r = await page.request.patch(`http://localhost:3000/api/products/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
      multipart: { image: { name: `${sku.toLowerCase()}.jpg`, mimeType: 'image/jpeg', buffer: fs.readFileSync(archivo) } },
    });
    console.log(sku.padEnd(12), r.status(), r.ok() ? '' : (await r.text()).slice(0, 200));
  }
  await browser.close();
}

async function limpiar(c) {
  if (!fs.existsSync(ESTADO)) { console.log('sin estado: nada que limpiar'); return; }
  const e = leerEstado();
  await c.query('BEGIN');
  try {
    const ids = e.ventas ?? [];
    const mov = await c.query('delete from pos_cash_movements where fiscal_document_id = any($1::uuid[])', [ids]);
    const ops = await c.query('delete from inventory_operations where fiscal_document_id = any($1::uuid[])', [ids]);
    const docs = await c.query('delete from fiscal_documents where company_id = $1 and id = any($2::uuid[])', [E, ids]);
    const eq = await c.query('delete from pos_devices where company_id = $1 and not (id = any($2::uuid[]))', [E, e.equiposAntes]);
    await c.query('COMMIT');
    e.ventas = [];
    guardarEstado(e);
    console.log(`limpio: ${docs.rowCount} ventas, ${mov.rowCount} movimientos de caja, ${ops.rowCount} operaciones, ${eq.rowCount} equipos`);
  } catch (err) { await c.query('ROLLBACK'); throw err; }
}

async function revertir(c) {
  const e = leerEstado();
  await c.query('BEGIN');
  try {
    const x = e.empresa;
    await c.query('update companies set name = $2, legal_name = $3, logo = $4, logo_public_id = $5 where id = $1', [E, x.name, x.legal_name, x.logo, x.logo_public_id]);
    for (const a of e.ajustes) {
      await c.query('delete from settings where company_id = $1 and key = $2 and branch_id is not distinct from $3', [E, a.key, a.branch]);
      if (a.existia) await c.query('insert into settings (company_id, branch_id, key, value) values ($1, $2, $3, $4::jsonb)', [E, a.branch, a.key, JSON.stringify(a.value)]);
    }
    const p = await c.query('delete from products where company_id = $1 and sku = any($2)', [E, PRODUCTOS.map((q) => q.sku)]);
    const k = await c.query('delete from product_categories where company_id = $1 and id = any($2::uuid[])', [E, e.categorias]);
    await c.query('update products set is_active = true where company_id = $1 and id = any($2::uuid[])', [E, e.prodApagados]);
    await c.query('update product_categories set is_active = true where company_id = $1 and id = any($2::uuid[])', [E, e.catApagadas]);
    await c.query('COMMIT');
    fs.rmSync(ESTADO);
    console.log(`revertido: ${p.rowCount} productos y ${k.rowCount} categorías borrados; ${e.prodApagados.length} productos y ${e.catApagadas.length} categorías reactivados`);
  } catch (err) { await c.query('ROLLBACK'); throw err; }
}
