// Prepara la empresa demo LOCAL ("Comercial El Roble") para grabar el Punto de venta, y la deja como estaba.
// Va ENCIMA de la preparación de Facturación (usa su caja P001 y sus productos DEMO-…): córrela primero.
// Solo toca la BD local del .env del backend (se niega si DB_HOST no es local).
//
//   node scripts/demo-pos.mjs preparar   → turnos activados, formas de pago, categorías y más productos
//   node scripts/demo-pos.mjs limpiar    → borra lo que creó la grabación (turnos, gastos, ventas del POS,
//                                          equipos registrados); deja la preparación para otra toma
//   node scripts/demo-pos.mjs revertir   → limpiar + deshace la preparación
//
// La preparación anota lo que había antes en research/demo-pos-estado.json; `revertir` lo usa.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { EMPRESA_DEMO as E } from './demo-db.mjs';

const BACK = 'C:/Users/URBAN/Documents/Greener/greener/';
const require = createRequire(BACK + 'package.json');
require('dotenv').config({ path: BACK + '.env' });
const { Client } = require('pg');

const ESTADO = 'research/demo-pos-estado.json';
const UNIDAD = '6cf4e973-1266-4bdc-b21d-753c9f5a32bd';   // CAT-014 59 Unidad (catálogo global)

// Turnos con arqueo. La tolerancia de $0.25 deja ver el caso "cuadró" sin que un centavo pida explicación.
const SETTINGS = {
  'pos.requireSession': true,
  'pos.cashDifferenceTolerance': 0.25,
};
// Las formas de pago de una tienda típica. Las terminales con nombre genérico: el video no anuncia bancos.
const FORMAS = [
  { name: 'Efectivo', codigo: '01', terminal: null, cash: true, color: '#2E7D32', orden: 0 },
  { name: 'Terminal mostrador', codigo: '03', terminal: 'TERM-1', cash: false, color: '#1565C0', orden: 1 },
  { name: 'Terminal 2', codigo: '03', terminal: 'TERM-2', cash: false, color: '#6A1B9A', orden: 2 },
  { name: 'Tarjeta débito', codigo: '02', terminal: 'TERM-1', cash: false, color: '#00838F', orden: 3 },
  { name: 'Transferencia', codigo: '05', terminal: null, cash: false, color: '#EF6C00', orden: 4 },
];
const CATEGORIAS = ['Abarrotes', 'Bebidas', 'Panadería', 'Limpieza'];
// Precio de referencia NETO (sin IVA): el POS lo muestra con IVA. Así quedan precios redondos en pantalla.
const PRODUCTOS = [
  { sku: 'DEMO-PAN10', name: 'Pan francés (10 unidades)', cat: 'Panadería', price: 1.327434 },        // $1.50
  { sku: 'DEMO-PANDULCE', name: 'Pan dulce surtido', cat: 'Panadería', price: 0.442478 },             // $0.50
  { sku: 'DEMO-LECHE1', name: 'Leche entera 1 L', cat: 'Bebidas', price: 1.150442 },                  // $1.30
  { sku: 'DEMO-GASEOSA2', name: 'Gaseosa 2 L', cat: 'Bebidas', price: 1.769912 },                     // $2.00
  { sku: 'DEMO-AGUA600', name: 'Agua purificada 600 ml', cat: 'Bebidas', price: 0.530973 },           // $0.60
  { sku: 'DEMO-HUEVOS30', name: 'Huevos (cartón de 30)', cat: 'Abarrotes', price: 4.646018 },        // $5.25
  { sku: 'DEMO-FRIJOL2', name: 'Frijol rojo 2 lb', cat: 'Abarrotes', price: 2.212389 },               // $2.50
  { sku: 'DEMO-JABON', name: 'Jabón de lavar barra', cat: 'Limpieza', price: 0.796460 },              // $0.90
  { sku: 'DEMO-DETERG1', name: 'Detergente en polvo 1 kg', cat: 'Limpieza', price: 2.876106 },        // $3.25
];
// Los productos de la demo de Facturación también entran al catálogo, con su categoría.
const CATEGORIA_EXISTENTES = { 'DEMO-CAFE400': 'Abarrotes', 'DEMO-AZUCAR1': 'Abarrotes', 'DEMO-ACEITE1': 'Abarrotes', 'DEMO-ARROZ5': 'Abarrotes' };

const accion = process.argv[2];
if (!['preparar', 'limpiar', 'revertir'].includes(accion)) throw new Error('Uso: preparar | limpiar | revertir');
if (!/^(localhost|127\.0\.0\.1)$/.test(process.env.DB_HOST)) throw new Error('La BD no es local: no se toca.');

const c = new Client({ host: process.env.DB_HOST, port: +process.env.DB_PORT, database: process.env.DB_NAME, user: process.env.DB_USER, password: process.env.DB_PASSWORD });
await c.connect();
await c.query('BEGIN');
try {
  if (accion === 'preparar') await preparar();
  else { await limpiar(); if (accion === 'revertir') await revertir(); }
  await c.query('COMMIT');
} catch (e) {
  await c.query('ROLLBACK');
  throw e;
} finally {
  await c.end();
}

async function preparar() {
  if (fs.existsSync(ESTADO)) throw new Error(`Ya está preparada (${ESTADO}). Usa "limpiar" entre tomas o "revertir".`);
  const caja = (await c.query(`select id from pos_registers where company_id = $1 and pos_code = 'P001'`, [E])).rows[0];
  if (!caja) throw new Error('Falta la caja P001: corre antes "node scripts/demo-facturacion.mjs preparar".');
  const settings = (await c.query('select key, value from settings where company_id = $1 and key = any($2)', [E, Object.keys(SETTINGS)])).rows;
  const formas = (await c.query('select count(*)::int n from pos_payment_methods where company_id = $1', [E])).rows[0].n;
  if (formas) throw new Error('La demo ya tiene formas de pago: revisa antes de preparar.');
  const secuencias = (await c.query('select id from core_sequences where company_id = $1', [E])).rows.map((r) => r.id);
  fs.writeFileSync(ESTADO, JSON.stringify({ settings, secuencias }, null, 1));

  for (const [key, value] of Object.entries(SETTINGS)) {
    await c.query('delete from settings where company_id = $1 and branch_id is null and key = $2', [E, key]);
    await c.query('insert into settings (company_id, key, value) values ($1, $2, $3::jsonb)', [E, key, JSON.stringify(value)]);
  }
  for (const f of FORMAS) {
    await c.query(`insert into pos_payment_methods (name, codigo_forma_pago, terminal, is_cash, is_active, sort_order, color, company_id)
      values ($1, $2, $3, $4, true, $5, $6, $7)`, [f.name, f.codigo, f.terminal, f.cash, f.orden, f.color, E]);
  }
  const idCat = {};
  for (const nombre of CATEGORIAS) {
    idCat[nombre] = (await c.query(`insert into product_categories (name, description, company_id) values ($1, 'demo-pos', $2) returning id`, [nombre, E])).rows[0].id;
  }
  for (const p of PRODUCTOS) {
    await c.query(`insert into products (sku, name, type, inventory_method, tracking, is_active, can_be_sold, can_be_purchased, reference_price, reference_cost, uom_id, category_id, company_id)
      values ($1, $2, 'goods', 'consumable', 'none', true, true, false, $3, 0, $4, $5, $6)`, [p.sku, p.name, p.price, UNIDAD, idCat[p.cat], E]);
  }
  for (const [sku, cat] of Object.entries(CATEGORIA_EXISTENTES)) {
    await c.query('update products set category_id = $3 where company_id = $1 and sku = $2', [E, sku, idCat[cat]]);
  }
  console.log('demo preparada para el Punto de venta');
}

async function limpiar() {
  const estado = fs.existsSync(ESTADO) ? JSON.parse(fs.readFileSync(ESTADO, 'utf8')) : null;
  // Antes de preparar, la demo no tenía turnos ni equipos: todo lo que hay es de las grabaciones.
  const mov = await c.query(`delete from pos_cash_movements where session_id in (select id from pos_sessions where company_id = $1)`, [E]);
  // Las ventas del POS cuelgan del turno: se borran sus documentos antes que el turno.
  const docs = await c.query(`delete from fiscal_documents where company_id = $1 and pos_session_id is not null`, [E]);
  const tur = await c.query(`delete from pos_sessions where company_id = $1`, [E]);
  const eq = await c.query(`delete from pos_devices where company_id = $1`, [E]);
  const seq = estado
    ? await c.query('delete from core_sequences where company_id = $1 and not (id = any($2::uuid[]))', [E, estado.secuencias])
    : { rowCount: 0 };
  console.log(`limpia: ${tur.rowCount} turnos, ${mov.rowCount} movimientos, ${docs.rowCount} ventas, ${eq.rowCount} equipos, ${seq.rowCount} correlativos`);
}

async function revertir() {
  if (!fs.existsSync(ESTADO)) throw new Error('No hay estado guardado: la demo no se preparó con este script.');
  const { settings } = JSON.parse(fs.readFileSync(ESTADO, 'utf8'));
  await c.query(`update products set category_id = null where company_id = $1 and sku = any($2)`, [E, Object.keys(CATEGORIA_EXISTENTES)]);
  await c.query(`delete from products where company_id = $1 and sku = any($2)`, [E, PRODUCTOS.map((p) => p.sku)]);
  await c.query(`delete from product_categories where company_id = $1 and description = 'demo-pos'`, [E]);
  await c.query('delete from pos_payment_methods where company_id = $1', [E]);
  await c.query('delete from settings where company_id = $1 and key = any($2)', [E, Object.keys(SETTINGS)]);
  for (const s of settings) await c.query('insert into settings (company_id, key, value) values ($1, $2, $3::jsonb)', [E, s.key, JSON.stringify(s.value)]);
  fs.rmSync(ESTADO);
  console.log('demo revertida (Punto de venta)');
}
