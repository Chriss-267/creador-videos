// Deja la empresa demo LOCAL ("Comercial El Roble") como antes de grabar, para poder repetir la toma:
// borra el cliente que crea el video y reactiva el que desactiva. Solo toca la BD local del .env del backend.
import { createRequire } from 'node:module';

const BACK = 'C:/Users/URBAN/Documents/Greener/greener/';
const require = createRequire(BACK + 'package.json');
require('dotenv').config({ path: BACK + '.env' });
const { Client } = require('pg');

export const EMPRESA_DEMO = '8551b675-aac9-4141-80a3-7301e998daa1';

export async function limpiarDemo() {
  if (!/^(localhost|127\.0\.0\.1)$/.test(process.env.DB_HOST)) throw new Error('La BD no es local: no se toca.');
  const c = new Client({ host: process.env.DB_HOST, port: +process.env.DB_PORT, database: process.env.DB_NAME, user: process.env.DB_USER, password: process.env.DB_PASSWORD });
  await c.connect();
  const borrados = await c.query(`delete from customers where company_id = $1 and name = 'Comercial Los Pinos, S.A. de C.V.'`, [EMPRESA_DEMO]);
  const reactivados = await c.query(`update customers set "isActive" = true where company_id = $1 and name = 'Ferretería San Miguel, S.A. de C.V.' and "isActive" = false`, [EMPRESA_DEMO]);
  await c.end();
  console.log(`demo limpia (borrados ${borrados.rowCount}, reactivados ${reactivados.rowCount})`);
}
