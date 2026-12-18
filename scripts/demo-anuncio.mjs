// Datos del ANUNCIO de 18 s ("De tocar a sellado") en la empresa demo LOCAL Comercial El Roble.
// Va encima de demo-facturacion/demo-pos/demo-pyme (ya preparadas). Solo toca la BD local (se niega si no).
//
//   node scripts/demo-anuncio.mjs preparar  → productos de cafetería AD-… con FOTO real (research/productos-foto/<sku>.jpg),
//                                             y ajustes de la pantalla limpia: sin ticket interno, sin vendedor,
//                                             sin elegir bodega (se anota lo que había)
//   node scripts/demo-anuncio.mjs limpiar   → borra solo lo que creó la grabación: sus ventas (ids en el estado) y
//                                             los equipos del POS que registró
//   node scripts/demo-anuncio.mjs revertir  → limpiar + borra los productos AD-… y deja los ajustes como estaban
//
// La empresa demo la usan otras pruebas (restaurante, QA): por eso aquí nada se borra "por empresa", solo por id.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { EMPRESA_DEMO as E } from './demo-db.mjs';

const BACK = 'C:/Users/URBAN/Documents/Greener/greener/';
const require = createRequire(BACK + 'package.json');
require('dotenv').config({ path: BACK + '.env' });
const { Client } = require('pg');

export const ESTADO = 'research/demo-anuncio-estado.json';
const BRANCH = '74dc97a0-50b0-4e67-9e3d-6dea18a00071';   // Casa Matriz
const UNIDAD = '6cf4e973-1266-4bdc-b21d-753c9f5a32bd';   // CAT-014 59 Unidad
export const EQUIPO = 'Mostrador';
export const LOGO_URL = 'http://localhost:3199/greener-logo.png';
const FOTOS = path.resolve('research/productos-foto');

// En el orden en que se ven en la rejilla (el POS muestra primero lo más nuevo). Precio CON IVA.
export const PRODUCTOS = [
  { sku: 'AD-PUPUSA', name: 'Pupusa revuelta', precio: 1.25 },
  { sku: 'AD-CAPUCHINO', name: 'Capuchino', precio: 2.75 },
  { sku: 'AD-HORCHATA', name: 'Horchata', precio: 1.75 },
  { sku: 'AD-CONCHA', name: 'Concha', precio: 0.85 },
  { sku: 'AD-CAFE', name: 'Café americano', precio: 1.50 },
  { sku: 'AD-LICUADO', name: 'Licuado de fresa', precio: 2.75 },
  { sku: 'AD-EMPANADA', name: 'Empanada de plátano', precio: 1.00 },
  { sku: 'AD-CROISSANT', name: 'Cuernito', precio: 1.25 },
  { sku: 'AD-PASTEL', name: 'Pastel tres leches', precio: 3.25 },
  { sku: 'AD-JUGO', name: 'Jugo de naranja', precio: 2.25 },
];
// Ajustes que se apagan para que la caja se vea limpia (y la venta sea Factura, sin ticket interno).
const AJUSTES = [
  { key: 'pos.internalTicket', branch: null, value: 'off' },
  { key: 'sales.deductInventoryOnIssue', branch: null, value: false },
  { key: 'pos.askSalesperson', branch: BRANCH, value: false },
];

export async function conBd(fn) {
  if (!/^(localhost|127\.0\.0\.1)$/.test(process.env.DB_HOST)) throw new Error('La BD no es local: no se toca.');
  const c = new Client({ host: process.env.DB_HOST, port: +process.env.DB_PORT, database: process.env.DB_NAME, user: process.env.DB_USER, password: process.env.DB_PASSWORD });
  await c.connect();
  try { return await fn(c); } finally { await c.end(); }
}
const leerEstado = () => JSON.parse(fs.readFileSync(ESTADO, 'utf8'));
const guardarEstado = (e) => fs.writeFileSync(ESTADO, JSON.stringify(e, null, 1));

/** La grabación anota cada venta que emite, para que `limpiar` borre solo esas. */
export function anotarVenta(id) {
  const e = leerEstado();
  e.ventas = [...new Set([...(e.ventas ?? []), id])];
  guardarEstado(e);
}

const accion = process.argv[2];
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!['preparar', 'limpiar', 'revertir', 'fotos', 'logo'].includes(accion)) throw new Error('Uso: preparar | limpiar | revertir | fotos | logo');
  if (accion === 'preparar') { await conBd(preparar); await conBd(ponerLogo); await subirFotos(); }
  else if (accion === 'logo') await conBd(ponerLogo);
  else if (accion === 'fotos') await subirFotos();
  else await conBd(async (c) => { await limpiar(c); if (accion === 'revertir') await revertir(c); });
}

/**
 * El PDF del anuncio sale con el logo de GREENER (verde), no con el de prueba que tenga la empresa demo.
 * La columna es varchar(255): va una URL local que sirve el PNG (servirLogo, la levanta grabar-anuncio.mjs mientras
 * graba; el backend la descarga al armar el PDF). Se anota el logo anterior para revertir.
 */
export function servirLogo() {
  const png = fs.readFileSync(path.resolve('public/img/greener-logo.png'));
  return new Promise((res) => {
    const srv = http.createServer((req, r) => { r.writeHead(200, { 'content-type': 'image/png', 'content-length': png.length }); r.end(png); });
    srv.listen(3199, '127.0.0.1', () => res(srv));
  });
}
async function ponerLogo(c) {
  const e = leerEstado();
  if (!('logoAntes' in e)) {
    const r = (await c.query('select logo, logo_public_id from companies where id = $1', [E])).rows[0];
    e.logoAntes = r;
    guardarEstado(e);
  }
  await c.query('update companies set logo = $2, logo_public_id = null where id = $1', [E, LOGO_URL]);
  console.log('logo de Greener puesto en la empresa demo');
}

async function preparar(c) {
  if (fs.existsSync(ESTADO)) throw new Error(`Ya está preparado (${ESTADO}). Usa "limpiar" entre tomas o "revertir".`);
  const antes = [];
  for (const a of AJUSTES) {
    const r = await c.query('select value from settings where company_id = $1 and key = $2 and branch_id is not distinct from $3', [E, a.key, a.branch]);
    antes.push({ ...a, value: r.rows.length ? r.rows[0].value : undefined, existia: r.rows.length > 0 });
  }
  const equiposAntes = (await c.query('select id from pos_devices where company_id = $1', [E])).rows.map((r) => r.id);
  await c.query('BEGIN');
  try {
    for (const a of AJUSTES) {
      await c.query('delete from settings where company_id = $1 and key = $2 and branch_id is not distinct from $3', [E, a.key, a.branch]);
      await c.query('insert into settings (company_id, branch_id, key, value) values ($1, $2, $3, $4::jsonb)', [E, a.branch, a.key, JSON.stringify(a.value)]);
    }
    // created_at escalonado: el POS ordena por más nuevo primero, así la rejilla sale en el orden de PRODUCTOS.
    const ahora = Date.now();
    for (const [i, p] of PRODUCTOS.entries()) {
      await c.query(`insert into products (sku, name, type, inventory_method, tracking, is_active, can_be_sold, can_be_purchased,
          reference_price, reference_cost, uom_id, company_id, created_at, updated_at)
        values ($1, $2, 'goods', 'consumable', 'none', true, true, false, $3, 0, $4, $5, $6, $6)`,
        [p.sku, p.name, +(p.precio / 1.13).toFixed(6), UNIDAD, E, new Date(ahora - i * 60000)]);
    }
    await c.query('COMMIT');
  } catch (e) { await c.query('ROLLBACK'); throw e; }
  guardarEstado({ ajustes: antes, equiposAntes, ventas: [] });
  console.log(`anuncio preparado: ${PRODUCTOS.length} productos y ${AJUSTES.length} ajustes`);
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
    if (!fs.existsSync(archivo)) { console.log(sku.padEnd(14), 'SIN FOTO'); continue; }
    const r = await page.request.patch(`http://localhost:3000/api/products/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
      multipart: { image: { name: `${sku.toLowerCase()}.jpg`, mimeType: 'image/jpeg', buffer: fs.readFileSync(archivo) } },
    });
    console.log(sku.padEnd(14), r.status(), r.ok() ? '' : (await r.text()).slice(0, 200));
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
    if (e.logoAntes) await c.query('update companies set logo = $2, logo_public_id = $3 where id = $1', [E, e.logoAntes.logo, e.logoAntes.logo_public_id]);
    for (const a of e.ajustes) {
      await c.query('delete from settings where company_id = $1 and key = $2 and branch_id is not distinct from $3', [E, a.key, a.branch]);
      if (a.existia) await c.query('insert into settings (company_id, branch_id, key, value) values ($1, $2, $3, $4::jsonb)', [E, a.branch, a.key, JSON.stringify(a.value)]);
    }
    const p = await c.query('delete from products where company_id = $1 and sku = any($2)', [E, PRODUCTOS.map((x) => x.sku)]);
    await c.query('COMMIT');
    fs.rmSync(ESTADO);
    console.log(`revertido: ${p.rowCount} productos borrados, ajustes como antes`);
  } catch (err) { await c.query('ROLLBACK'); throw err; }
}
