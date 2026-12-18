// Usuario demo para el video de campaña de PYMES: "Mario Hernández", dueño de Comercial El Roble (la empresa demo
// local que ya factura y tiene punto de venta). Solo ve su empresa: nada del modo contador ni de administración.
//
//   node scripts/demo-pyme.mjs preparar   → crea el usuario con rol Administrador en El Roble
//   node scripts/demo-pyme.mjs revertir   → lo borra
//
// La clave se genera y se guarda en research/demo-pyme-estado.json (research/ no va a git).
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { EMPRESA_DEMO as ROBLE } from './demo-db.mjs';

const BACK = 'C:/Users/URBAN/Documents/Greener/greener/';
const require = createRequire(BACK + 'package.json');
require('dotenv').config({ path: BACK + '.env' });
const { Client } = require('pg');

const API = 'http://localhost:3000/api';
const ESTADO = 'research/demo-pyme-estado.json';
export const DUENO = { email: 'mario@elroble.example.com', username: 'mario.hernandez', firstName: 'Mario', lastName: 'Hernández' };

const claveAdmin = () => fs.readFileSync(BACK + 'src/seed/seed.service.ts', 'utf8').match(/DEFAULT_USER = \{[\s\S]*?bcrypt\.hash\('([^']+)'/)[1];
async function api(method, ruta, body, token) {
  const r = await fetch(API + ruta, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status >= 300) throw new Error(`${method} ${ruta} → ${r.status}: ${JSON.stringify(j.message ?? j)}`);
  return j;
}

const accion = process.argv[2];
if (!['preparar', 'revertir'].includes(accion)) throw new Error('Uso: preparar | revertir');
if (!/^(localhost|127\.0\.0\.1)$/.test(process.env.DB_HOST)) throw new Error('La BD no es local: no se toca.');
const db = new Client({ host: process.env.DB_HOST, port: +process.env.DB_PORT, database: process.env.DB_NAME, user: process.env.DB_USER, password: process.env.DB_PASSWORD });
await db.connect();
try {
  if (accion === 'preparar') {
    if (fs.existsSync(ESTADO)) throw new Error(`Ya está preparado (${ESTADO}).`);
    const token = (await api('POST', '/auth/login', { emailOrUsername: 'admin@greener.com', password: claveAdmin() })).token;
    const clave = `Demo${randomBytes(4).toString('hex')}A1`;
    const user = await api('POST', '/users', { ...DUENO, password: clave, isActive: true, isVerified: true }, token);
    const rol = (await db.query(`select id from roles where company_id = $1 and name = 'administrador'`, [ROBLE])).rows[0];
    const suc = (await db.query('select id from branches where company_id = $1 order by created_at limit 1', [ROBLE])).rows[0];
    await db.query('insert into user_companies (user_id, company_id) values ($1, $2)', [user.id, ROBLE]);
    await db.query('insert into user_roles (user_id, role_id) values ($1, $2)', [user.id, rol.id]);
    await db.query('insert into user_branches (user_id, branch_id) values ($1, $2)', [user.id, suc.id]);
    await db.query('update users set default_company_id = $2, default_branch_id = $3 where id = $1', [user.id, ROBLE, suc.id]);
    fs.writeFileSync(ESTADO, JSON.stringify({ userId: user.id, clave }, null, 1));
    console.log('dueño demo preparado:', DUENO.email);
  } else {
    const { userId } = JSON.parse(fs.readFileSync(ESTADO, 'utf8'));
    for (const t of ['user_roles', 'user_branches', 'user_companies']) await db.query(`delete from ${t} where user_id = $1`, [userId]);
    await db.query('delete from pos_devices where last_user_id = $1', [userId]).catch(() => {});
    await db.query('delete from users where id = $1', [userId]);
    fs.rmSync(ESTADO);
    console.log('dueño demo revertido');
  }
} finally {
  await db.end();
}
