// Datos del ANUNCIO DE BOUTIQUE en la empresa demo LOCAL (la de El Roble). Solo toca la BD local.
//
//   node scripts/demo-boutique.mjs preparar  → la empresa se ve como "Boutique Isabella" mientras se graba:
//        prendas BO-… (una por talla, como se maneja en boutique), con foto, código de barras y EXISTENCIAS
//        en Bodega A; se APAGAN los productos/categorías activos anotando sus ids. Descontar inventario al
//        emitir = sí y bodega por defecto = Bodega A, para que el POS pinte cuántas quedan de cada talla.
//   node scripts/demo-boutique.mjs fotos     → sube research/productos-foto/BO-*.jpg (API local)
//   node scripts/demo-boutique.mjs limpiar   → borra las ventas anotadas, sus movimientos y deja el stock como al inicio
//   node scripts/demo-boutique.mjs revertir  → limpiar + borra BO-… (stock incluido) y categorías; reactiva lo apagado
//
// La empresa demo la comparten otras pruebas: nada se borra "por empresa", solo por id. Revertir al terminar.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EMPRESA_DEMO as E } from './demo-db.mjs';
import { conBd, LOGO_URL } from './demo-anuncio.mjs';

export const ESTADO = 'research/demo-boutique-estado.json';
const BRANCH = '74dc97a0-50b0-4e67-9e3d-6dea18a00071';   // Casa Matriz
const BODEGA = '8e1b2a80-af73-49fd-8c17-32bc9bca4699';   // Bodega A
const ESTANTE = '182d03d6-661e-4e97-8552-5cc511db440b';  // Estante 1 (interna) de Bodega A
const UND = '6cf4e973-1266-4bdc-b21d-753c9f5a32bd';
export const NOMBRE = 'Boutique Isabella';
export const EQUIPO = 'Caja boutique';
const FOTOS = path.resolve('research/productos-foto');

function ean13(base12) {
  const s = [...base12].reduce((a, d, i) => a + (+d) * (i % 2 ? 3 : 1), 0);
  return base12 + ((10 - (s % 10)) % 10);
}

export const CATEGORIAS = ['Blusas', 'Vestidos', 'Jeans', 'Calzado', 'Accesorios'];

// Orden de la rejilla (lo más nuevo primero). Precio CON IVA; stock en Bodega A.
export const PRODUCTOS = [
  { sku: 'BO-VEST', name: 'Vestido satinado floral', precio: 39.95, cat: 'Vestidos', stock: 4, ean: '741820100010' },
  { sku: 'BO-BLUS-S', name: 'Blusa de lino blanca · Talla S', precio: 24.95, cat: 'Blusas', stock: 2, ean: '741820200011' },
  { sku: 'BO-JEAN28', name: 'Jeans tiro alto · Talla 28', precio: 34.95, cat: 'Jeans', stock: 3, ean: '741820300028' },
  { sku: 'BO-BLAZ', name: 'Blazer beige', precio: 44.95, cat: 'Blusas', stock: 2, ean: '741820100027' },
  { sku: 'BO-BLUS-M', name: 'Blusa de lino blanca · Talla M', precio: 24.95, cat: 'Blusas', stock: 1, ean: '741820200012' },
  { sku: 'BO-SAND', name: 'Sandalias de cuero negras', precio: 29.95, cat: 'Calzado', stock: 5, ean: '741820400016' },
  { sku: 'BO-FALDA', name: 'Falda plisada negra', precio: 22.95, cat: 'Vestidos', stock: 6, ean: '741820100034' },
  { sku: 'BO-BOLSO', name: 'Bolso tote floral', precio: 32.50, cat: 'Accesorios', stock: 3, ean: '741820500013' },
  { sku: 'BO-BLUS-L', name: 'Blusa de lino blanca · Talla L', precio: 24.95, cat: 'Blusas', stock: 0, ean: '741820200013' },
  { sku: 'BO-ARET', name: 'Aretes dorados', precio: 8.95, cat: 'Accesorios', stock: 12, ean: '741820500020' },
  { sku: 'BO-CAMIS', name: 'Camiseta básica blanca', precio: 9.95, cat: 'Blusas', stock: 15, ean: '741820200029' },
  { sku: 'BO-CINT', name: 'Cinturón de cuero', precio: 14.95, cat: 'Accesorios', stock: 7, ean: '741820500037' },
  { sku: 'BO-SUET', name: 'Suéter tejido crema', precio: 26.95, cat: 'Blusas', stock: 4, ean: '741820200036' },
].map((p) => ({ ...p, barcode: ean13(p.ean) }));

const AJUSTES = [
  { key: 'pos.internalTicket', branch: null, value: 'off' },
  { key: 'sales.deductInventoryOnIssue', branch: null, value: true },
  { key: 'sales.defaultWarehouseId', branch: null, value: BODEGA },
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

async function idsBO(c) { return (await c.query('select id from products where company_id = $1 and sku = any($2)', [E, PRODUCTOS.map((p) => p.sku)])).rows.map((r) => r.id); }

/** Deja las existencias de las prendas BO-… como al inicio (borra y vuelve a poner). */
async function sembrarStock(c) {
  const ids = await idsBO(c);
  await c.query('delete from stock_reservations where product_id = any($1::uuid[])', [ids]);
  await c.query('delete from stock_movements where product_id = any($1::uuid[])', [ids]);
  await c.query('delete from stock_quantities where product_id = any($1::uuid[])', [ids]);
  for (const p of PRODUCTOS) {
    if (!p.stock) continue;
    const costo = +(p.precio / 1.13 * 0.5).toFixed(4);
    await c.query(`insert into stock_quantities (quantity, average_cost, valuation, product_id, location_id, warehouse_id, company_id, branch_id, uom_id)
      select $1::numeric, $2::numeric, $1::numeric * $2::numeric, id, $3, $4, $5, $6, $7 from products where company_id = $5 and sku = $8`,
      [p.stock, costo, ESTANTE, BODEGA, E, BRANCH, UND, p.sku]);
  }
}

async function preparar(c) {
  if (fs.existsSync(ESTADO)) throw new Error(`Ya está preparado (${ESTADO}). Usa "limpiar" entre tomas o "revertir".`);
  for (const f of ['research/demo-anuncio-estado.json', 'research/demo-ferreteria-estado.json']) {
    if (fs.existsSync(f)) throw new Error(`Hay otro anuncio preparado (${f}): revierte ese primero.`);
  }
  const antes = [];
  for (const a of AJUSTES) {
    const r = await c.query('select value from settings where company_id = $1 and key = $2 and branch_id is not distinct from $3', [E, a.key, a.branch]);
    antes.push({ ...a, value: r.rows.length ? r.rows[0].value : undefined, existia: r.rows.length > 0 });
  }
  const empresa = (await c.query('select name, legal_name, logo, logo_public_id from companies where id = $1', [E])).rows[0];
  const equiposAntes = (await c.query('select id from pos_devices where company_id = $1', [E])).rows.map((r) => r.id);
  await c.query('BEGIN');
  try {
    const prodApagados = (await c.query(`update products set is_active = false where company_id = $1 and is_active and sku not like 'BO-%' returning id`, [E])).rows.map((r) => r.id);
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
        values ($1, $2, 'goods', 'storable', 'none', true, true, false, $3, $4, $5, $6, $7, $8, $9, $9)`,
        [p.sku, p.name, +(p.precio / 1.13).toFixed(6), +(p.precio / 1.13 * 0.5).toFixed(4), UND, E, catId[p.cat], p.barcode, new Date(ahora - i * 60000)]);
    }
    await sembrarStock(c);
    await c.query('COMMIT');
    guardarEstado({ ajustes: antes, empresa, equiposAntes, prodApagados, catApagadas, categorias: Object.values(catId), ventas: [] });
    console.log(`boutique preparada: ${PRODUCTOS.length} prendas, ${CATEGORIAS.length} categorías; apagados ${prodApagados.length} productos y ${catApagadas.length} categorías`);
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
    await sembrarStock(c);
    await c.query('COMMIT');
    e.ventas = [];
    guardarEstado(e);
    console.log(`limpio: ${docs.rowCount} ventas, ${mov.rowCount} movimientos de caja, ${ops.rowCount} operaciones, ${eq.rowCount} equipos; stock como al inicio`);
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
    const ids = await idsBO(c);
    await c.query('delete from stock_reservations where product_id = any($1::uuid[])', [ids]);
    await c.query('delete from stock_movements where product_id = any($1::uuid[])', [ids]);
    await c.query('delete from stock_quantities where product_id = any($1::uuid[])', [ids]);
    const p = await c.query('delete from products where company_id = $1 and id = any($2::uuid[])', [E, ids]);
    const k = await c.query('delete from product_categories where company_id = $1 and id = any($2::uuid[])', [E, e.categorias]);
    await c.query('update products set is_active = true where company_id = $1 and id = any($2::uuid[])', [E, e.prodApagados]);
    await c.query('update product_categories set is_active = true where company_id = $1 and id = any($2::uuid[])', [E, e.catApagadas]);
    await c.query('COMMIT');
    fs.rmSync(ESTADO);
    console.log(`revertido: ${p.rowCount} prendas y ${k.rowCount} categorías borradas; ${e.prodApagados.length} productos y ${e.catApagadas.length} categorías reactivados`);
  } catch (err) { await c.query('ROLLBACK'); throw err; }
}
