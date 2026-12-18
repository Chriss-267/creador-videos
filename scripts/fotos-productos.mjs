// Fotos de los platillos DEMO-REST-* de la empresa demo LOCAL ("Restaurante El Roble"), para que la cuadrícula de
// Productos no salga con íconos grises. Solo toca la BD y la API LOCALES (se niega si DB_HOST no es local).
//
//   node scripts/fotos-productos.mjs subir   → sube cada foto (research/productos-foto/REST-*.jpg, ver
//                                              research/rest-elegidas.json) a su producto por la API, como lo hace el
//                                              front (PATCH /products/:id, multipart `image`, con la sesión de Mario).
//                                              Anota en el estado qué productos tocó y su `image` anterior.
//   node scripts/fotos-productos.mjs quitar  → devuelve cada producto a su `image` anterior (solo reversa: las fotos
//                                              SE QUEDAN puestas en la demo; esto es para deshacerlas).
//
// Licencias de las fotos: research/productos-foto/creditos-rest.json (todas CC0 / dominio público).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { EMPRESA_DEMO as E } from './demo-db.mjs';

const BACK = 'C:/Users/URBAN/Documents/Greener/greener/';
const require = createRequire(BACK + 'package.json');
require('dotenv').config({ path: BACK + '.env' });
const { Client } = require('pg');

const API = 'http://localhost:3000/api';
const ESTADO = 'research/fotos-productos-estado.json';
const ELEGIDAS = JSON.parse(fs.readFileSync('research/rest-elegidas.json', 'utf8'));

const accion = process.argv[2];
if (!['subir', 'quitar'].includes(accion)) throw new Error('Uso: subir | quitar');
if (!/^(localhost|127\.0\.0\.1)$/.test(process.env.DB_HOST)) throw new Error('La BD no es local: no se toca.');

const c = new Client({ host: process.env.DB_HOST, port: +process.env.DB_PORT, database: process.env.DB_NAME, user: process.env.DB_USER, password: process.env.DB_PASSWORD });
await c.connect();
const estado = fs.existsSync(ESTADO) ? JSON.parse(fs.readFileSync(ESTADO, 'utf8')) : { productos: [] };
const guardar = () => fs.writeFileSync(ESTADO, JSON.stringify(estado, null, 1));

try {
  if (accion === 'subir') await subir(); else await quitar();
} finally {
  await c.end();
}

/** Token de Mario (dueño demo), igual que demo-restaurante.mjs: se toma de la sesión del front local. */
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
  const req = async (metodo, ruta, multipart) => {
    const r = await page.request.fetch(API + ruta, { method: metodo, headers: { Authorization: `Bearer ${token}` }, multipart });
    if (!r.ok()) throw new Error(`${metodo} ${ruta} → ${r.status()} ${(await r.text()).slice(0, 200)}`);
    return r.json().catch(() => null);
  };
  return { browser, req };
}

async function subir() {
  const skus = ELEGIDAS.map((e) => e.sku);
  const prods = (await c.query('select id, sku, image from products where company_id = $1 and sku = any($2)', [E, skus])).rows;
  const faltan = skus.filter((s) => !prods.some((p) => p.sku === s));
  if (faltan.length) throw new Error('Faltan productos en la demo: ' + faltan.join(', '));
  // La `image` anterior se anota solo la PRIMERA vez que se toca el producto: una segunda subida no pisa el original.
  for (const p of prods) if (!estado.productos.some((x) => x.id === p.id)) estado.productos.push({ id: p.id, sku: p.sku, imageAntes: p.image });
  guardar();

  const { browser, req } = await sesionApi();
  try {
    for (const e of ELEGIDAS) {
      const p = prods.find((x) => x.sku === e.sku);
      const archivo = path.resolve(`research/productos-foto/REST-${e.clave}.jpg`);
      await req('PATCH', `/products/${p.id}`, { image: { name: `${e.clave.toLowerCase()}.jpg`, mimeType: 'image/jpeg', buffer: fs.readFileSync(archivo) } });
      console.log('foto', e.sku);
    }
  } finally {
    await browser.close();
  }
  const sin = (await c.query(`select sku from products where company_id = $1 and sku = any($2) and (image is null or image = '')`, [E, skus])).rows;
  console.log(`listo: ${prods.length} platillos con foto${sin.length ? ' · SIN foto: ' + sin.map((r) => r.sku).join(', ') : ''}`);
}

async function quitar() {
  if (!estado.productos.length) { console.log('no hay nada anotado: no se toca nada'); return; }
  await c.query('BEGIN');
  try {
    let n = 0;
    for (const p of estado.productos) n += (await c.query('update products set image = $2 where id = $1 and company_id = $3', [p.id, p.imageAntes, E])).rowCount;
    await c.query('COMMIT');
    console.log(`fotos quitadas: ${n} productos con su image anterior`);
  } catch (err) { await c.query('ROLLBACK'); throw err; }
  fs.rmSync(ESTADO);
}
