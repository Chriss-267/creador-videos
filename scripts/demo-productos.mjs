// Deja la empresa demo LOCAL ("Restaurante El Roble") como antes de grabar Productos y categorías.
// Solo toca la BD local del .env del backend (se niega si DB_HOST no es local) y solo esa empresa.
//
//   node scripts/demo-productos.mjs limpiar    → borra el producto y la categoría que crea la toma, reactiva lo que
//                                                 desactiva y restaura el orden (sort_order) de productos y categorías
//   node scripts/demo-productos.mjs preparar   → limpiar + oculta (is_active = false) todo producto que no sea DEMO-REST-*
//                                                 (abarrotes, limpieza, QA…): el listado del video muestra solo platillos.
//                                                 `limpiar` lo vuelve a dejar como estaba (is_active exacto de la foto)
//   node scripts/demo-productos.mjs revertir   → limpiar + borra la foto del estado (la siguiente toma toma otra)
//
// La foto del estado (research/demo-productos-estado.json) se guarda en la PRIMERA llamada, antes de que
// una toma toque nada; las demás la usan para restaurar. Las flechas de la pantalla solo cambian sort_order.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { EMPRESA_DEMO as E } from './demo-db.mjs';

const BACK = 'C:/Users/URBAN/Documents/Greener/greener/';
const require = createRequire(BACK + 'package.json');
require('dotenv').config({ path: BACK + '.env' });
const { Client } = require('pg');

const ESTADO = 'research/demo-productos-estado.json';
// Lo que crea la toma (ver grabar-productos.mjs): se busca por SKU y por nombre exacto, nunca por patrón.
const SKU_TOMA = 'VID-LIC-01';
const PRODUCTO_TOMA = 'Licuado de fresa';
const CATEGORIA_TOMA = 'Jugos naturales';

const accion = process.argv[2];
if (!['limpiar', 'revertir', 'preparar'].includes(accion)) throw new Error('Uso: limpiar | revertir | preparar');
if (!/^(localhost|127\.0\.0\.1)$/.test(process.env.DB_HOST)) throw new Error('La BD no es local: no se toca.');

const c = new Client({ host: process.env.DB_HOST, port: +process.env.DB_PORT, database: process.env.DB_NAME, user: process.env.DB_USER, password: process.env.DB_PASSWORD });
await c.connect();
await c.query('BEGIN');
try {
  await limpiar();
  if (accion === 'preparar') await ocultarNoPlatillos();
  if (accion === 'revertir' && fs.existsSync(ESTADO)) { fs.rmSync(ESTADO); console.log('foto del estado borrada'); }
  await c.query('COMMIT');
} catch (e) {
  await c.query('ROLLBACK');
  throw e;
} finally {
  await c.end();
}

async function limpiar() {
  // 1) Lo que creó la toma, ANTES de la foto: así el producto de una toma interrumpida no entra al estado.
  const prods = (await c.query('select id from products where company_id = $1 and (sku = $2 or name = $3)', [E, SKU_TOMA, PRODUCTO_TOMA])).rows.map((r) => r.id);
  if (prods.length) {
    // Filas hijas por FK sin cascada (a = no action, r = restrict): se borran SOLO las de estos productos.
    const fks = (await c.query(`select conrelid::regclass::text t, a.attname col from pg_constraint k
      join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
      where k.contype = 'f' and k.confrelid = 'products'::regclass and k.confdeltype in ('a', 'r')`)).rows;
    for (const { t, col } of fks) {
      const r = await c.query(`delete from ${t} where ${col} = any($1::uuid[])`, [prods]);
      if (r.rowCount) console.log(`  hijas borradas en ${t}: ${r.rowCount}`);
    }
    // Estas se limpian solas (cascade / set null): precios, surtido por sucursal, rutas de impresión, etc.
    await c.query('delete from products where id = any($1::uuid[])', [prods]);
  }
  const cats = (await c.query('select id from product_categories where company_id = $1 and name = $2', [E, CATEGORIA_TOMA])).rows.map((r) => r.id);
  if (cats.length) {
    // Subcategorías de la toma (parent_id sin cascada) y productos que la usaran: no debería haber, pero no se asume.
    await c.query('update products set category_id = null where category_id = any($1::uuid[])', [cats]);
    await c.query('delete from product_categories where parent_id = any($1::uuid[])', [cats]);
    await c.query('delete from product_categories where id = any($1::uuid[])', [cats]);
  }

  // 2) La foto del estado, solo la primera vez.
  if (!fs.existsSync(ESTADO)) {
    const productos = (await c.query('select id, sort_order, is_active from products where company_id = $1', [E])).rows;
    const categorias = (await c.query('select id, sort_order, is_active from product_categories where company_id = $1', [E])).rows;
    fs.mkdirSync('research', { recursive: true });
    fs.writeFileSync(ESTADO, JSON.stringify({ productos, categorias }, null, 1));
    console.log(`foto del estado: ${productos.length} productos, ${categorias.length} categorías`);
  }

  // 3) Restaurar orden y estado desde la foto (deshace las flechas y el desactivar).
  const { productos, categorias } = JSON.parse(fs.readFileSync(ESTADO, 'utf8'));
  let cambios = 0;
  for (const p of productos) {
    cambios += (await c.query('update products set sort_order = $2, is_active = $3 where id = $1 and company_id = $4 and (sort_order is distinct from $2 or is_active is distinct from $3)', [p.id, p.sort_order, p.is_active, E])).rowCount;
  }
  for (const k of categorias) {
    cambios += (await c.query('update product_categories set sort_order = $2, is_active = $3 where id = $1 and company_id = $4 and (sort_order is distinct from $2 or is_active is distinct from $3)', [k.id, k.sort_order, k.is_active, E])).rowCount;
  }
  console.log(`demo limpia (productos borrados ${prods.length}, categorías borradas ${cats.length}, filas restauradas ${cambios})`);
}

// Solo para la toma: lo que no es un platillo de la demo se desactiva. Va DESPUÉS de limpiar() (que ya guardó la foto
// del estado), así que limpiar() lo deshace con el is_active original de cada producto.
async function ocultarNoPlatillos() {
  const r = await c.query("update products set is_active = false where company_id = $1 and is_active and sku not like 'DEMO-REST-%'", [E]);
  console.log(`ocultos para la toma: ${r.rowCount} productos que no son platillos`);
}
