// Ayudas de SQL sobre la demo LOCAL durante la grabación de Facturación.
// En local el backend corre en modo simulado (DTE_SIMULATE): no hay Hacienda, así que un documento emitido
// queda "pendiente". Para que el video muestre lo que el usuario ve de verdad, se le pone un sello de prueba.
// Solo toca documentos de la empresa demo y solo en una BD local.
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { EMPRESA_DEMO } from './demo-db.mjs';

const BACK = 'C:/Users/URBAN/Documents/Greener/greener/';
const require = createRequire(BACK + 'package.json');
require('dotenv').config({ path: BACK + '.env' });
const { Client } = require('pg');

async function conBd(fn) {
  if (!/^(localhost|127\.0\.0\.1)$/.test(process.env.DB_HOST)) throw new Error('La BD no es local: no se toca.');
  const c = new Client({ host: process.env.DB_HOST, port: +process.env.DB_PORT, database: process.env.DB_NAME, user: process.env.DB_USER, password: process.env.DB_PASSWORD });
  await c.connect();
  try { return await fn(c); } finally { await c.end(); }
}

/** Sello de prueba (40 caracteres, como el del MH) a un documento emitido de la demo. */
export const sellar = (id) => conBd(async (c) => {
  const sello = `2026${randomBytes(18).toString('hex').toUpperCase()}`;
  const r = await c.query(
    `update fiscal_documents set hacienda_status = 'accepted', sello_recibido = $3, fh_procesamiento = now(), mh_last_error = null
     where id = $1 and company_id = $2 and internal_status = 'issued'`, [id, EMPRESA_DEMO, sello]);
  if (!r.rowCount) throw new Error(`No se pudo sellar ${id}`);
});

/** La última venta EMITIDA desde el punto de venta de la demo (para ponerle su sello de prueba). */
export const ultimaVentaPos = () => conBd(async (c) => {
  const r = await c.query(
    `select id from fiscal_documents where company_id = $1 and pos_session_id is not null and internal_status = 'issued'
     order by created_at desc limit 1`, [EMPRESA_DEMO]);
  return r.rows[0]?.id ?? null;
});
