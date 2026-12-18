// Prepara la empresa demo LOCAL ("Comercial El Roble") para grabar Facturación, y la deja como estaba.
// Solo toca la BD local del .env del backend (se niega si DB_HOST no es local).
//
//   node scripts/demo-facturacion.mjs preparar   → datos fiscales, establecimiento, caja, productos y tipos de DTE
//   node scripts/demo-facturacion.mjs limpiar    → borra lo que creó la grabación (documentos, retornos,
//                                                  correlativos nuevos); deja la preparación para otra toma
//   node scripts/demo-facturacion.mjs revertir   → limpiar + deshace la preparación (la demo queda como antes)
//
// La preparación anota lo que había antes en research/demo-facturacion-estado.json; `revertir` lo usa para
// devolver exactamente esos valores.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { EMPRESA_DEMO as E } from './demo-db.mjs';

const BACK = 'C:/Users/URBAN/Documents/Greener/greener/';
const require = createRequire(BACK + 'package.json');
require('dotenv').config({ path: BACK + '.env' });
const { Client } = require('pg');

const ESTADO = 'research/demo-facturacion-estado.json';
const BRANCH = '74dc97a0-50b0-4e67-9e3d-6dea18a00071';                 // Casa Matriz de la demo
const UNIDAD = '6cf4e973-1266-4bdc-b21d-753c9f5a32bd';                 // CAT-014 59 Unidad (catálogo global)
const ACTIVIDAD = '868c2c92-1f45-4d8c-9db0-1dcaac3169eb';              // 47190 Venta al por menor (no especializados)
// San Salvador / San Salvador Centro / San Salvador: los mismos códigos que usa la empresa local que ya emite.
const DIRECCION = { department_id: '8f4fd253-afa4-4cef-991f-ab74a1feef33', municipality_id: '39eb57d2-fefc-424e-8d1d-fa995c3d6fcc', district_id: 'a540e026-0767-4726-bb22-f9d8ea1aec87' };

const PRODUCTOS = [
  { sku: 'DEMO-CAFE400', name: 'Café molido Montaña 400 g', type: 'goods', price: 4.425 },
  { sku: 'DEMO-AZUCAR1', name: 'Azúcar blanca 1 kg', type: 'goods', price: 1.150442 },
  { sku: 'DEMO-ACEITE1', name: 'Aceite vegetal 1 L', type: 'goods', price: 2.876106 },
  { sku: 'DEMO-ARROZ5', name: 'Arroz blanco 5 lb', type: 'goods', price: 3.495575 },
  { sku: 'DEMO-ENTREGA', name: 'Servicio de entrega a domicilio', type: 'service', price: 2.654867 },
];
const SETTINGS = {
  // Estos dos se guardan como TEXTO con el JSON adentro (así los guarda Configuraciones), no como arreglo.
  'invoicing.enabledDteTypes': JSON.stringify(['01', '03', '05', '11']),
  'invoicing.enabledEventTypes': JSON.stringify(['EI', 'ER']),
  'invoicing.ambiente': '00',
  'sales.priceCaptureIncludesTax': true,
};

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
  const empresa = (await c.query('select mh_economic_activity_id from companies where id = $1', [E])).rows[0];
  const sucursal = (await c.query('select establishment_code, address_complement, department_id, municipality_id, district_id from branches where id = $1', [BRANCH])).rows[0];
  const settings = (await c.query('select key, value from settings where company_id = $1 and key = any($2)', [E, Object.keys(SETTINGS)])).rows;
  const secuencias = (await c.query('select id from core_sequences where company_id = $1', [E])).rows.map((r) => r.id);
  fs.writeFileSync(ESTADO, JSON.stringify({ empresa, sucursal, settings, secuencias }, null, 1));

  await c.query('update companies set mh_economic_activity_id = $2 where id = $1', [E, ACTIVIDAD]);
  await c.query(`update branches set establishment_code = 'M001', address_complement = 'Calle La Mascota #24, Colonia Maquilishuat',
    department_id = $2, municipality_id = $3, district_id = $4 where id = $1`, [BRANCH, DIRECCION.department_id, DIRECCION.municipality_id, DIRECCION.district_id]);
  await c.query(`insert into pos_registers (name, pos_code, is_active, is_default, branch_id, company_id) values ('Caja 1', 'P001', true, true, $1, $2)`, [BRANCH, E]);
  for (const p of PRODUCTOS) {
    await c.query(`insert into products (sku, name, type, inventory_method, tracking, is_active, can_be_sold, can_be_purchased, reference_price, reference_cost, uom_id, company_id)
      values ($1, $2, $3, 'consumable', 'none', true, true, false, $4, 0, $5, $6)`, [p.sku, p.name, p.type, p.price, UNIDAD, E]);
  }
  for (const [key, value] of Object.entries(SETTINGS)) {
    await c.query('delete from settings where company_id = $1 and branch_id is null and key = $2', [E, key]);
    await c.query('insert into settings (company_id, key, value) values ($1, $2, $3::jsonb)', [E, key, JSON.stringify(value)]);
  }
  console.log('demo preparada para Facturación');
}

async function limpiar() {
  const estado = fs.existsSync(ESTADO) ? JSON.parse(fs.readFileSync(ESTADO, 'utf8')) : null;
  // Documentos y eventos de la demo: antes de prepararla no tenía ninguno, así que todos son de la grabación.
  const ret = await c.query(`delete from fiscal_retorno_events where company_id = $1`, [E]);
  const docs = await c.query(`delete from fiscal_documents where company_id = $1`, [E]);
  // Correlativos que nacieron con la grabación (número de control, códigos internos). Los que ya existían
  // —como el de códigos de cliente— no se tocan.
  const seq = estado
    ? await c.query('delete from core_sequences where company_id = $1 and not (id = any($2::uuid[]))', [E, estado.secuencias])
    : { rowCount: 0 };
  console.log(`limpia: ${docs.rowCount} documentos, ${ret.rowCount} retornos, ${seq.rowCount} correlativos`);
}

async function revertir() {
  if (!fs.existsSync(ESTADO)) throw new Error('No hay estado guardado: la demo no se preparó con este script.');
  const { empresa, sucursal, settings } = JSON.parse(fs.readFileSync(ESTADO, 'utf8'));
  await c.query('update companies set mh_economic_activity_id = $2 where id = $1', [E, empresa.mh_economic_activity_id]);
  await c.query(`update branches set establishment_code = $2, address_complement = $3, department_id = $4, municipality_id = $5, district_id = $6 where id = $1`,
    [BRANCH, sucursal.establishment_code, sucursal.address_complement, sucursal.department_id, sucursal.municipality_id, sucursal.district_id]);
  await c.query(`delete from pos_registers where company_id = $1 and pos_code = 'P001'`, [E]);
  await c.query(`delete from products where company_id = $1 and sku like 'DEMO-%'`, [E]);
  await c.query('delete from settings where company_id = $1 and key = any($2)', [E, Object.keys(SETTINGS)]);
  for (const s of settings) await c.query('insert into settings (company_id, key, value) values ($1, $2, $3::jsonb)', [E, s.key, JSON.stringify(s.value)]);
  fs.rmSync(ESTADO);
  console.log('demo revertida');
}
