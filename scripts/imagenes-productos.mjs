// Imágenes de los productos de la demo LOCAL, para que la cuadrícula del Punto de venta se vea como la de una
// tienda real. Son ilustraciones generadas aquí (degradado + emoji), sin fotos de terceros.
//
//   node scripts/imagenes-productos.mjs generar  → research/productos-img/<sku>.png (600×600)
//   node scripts/imagenes-productos.mjs subir    → sube cada imagen a su producto por la API del backend local
//                                                   (PATCH /api/products/:id con `image`, como el formulario)
//   node scripts/imagenes-productos.mjs quitar   → deja los productos sin imagen (reversa de "subir")
//
// Requiere la demo preparada (demo-facturacion.mjs y demo-pos.mjs) y, para subir, el back y el front locales.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { EMPRESA_DEMO as E } from './demo-db.mjs';

const BACK = 'C:/Users/URBAN/Documents/Greener/greener/';
const require = createRequire(BACK + 'package.json');
require('dotenv').config({ path: BACK + '.env' });
const OUT = path.resolve('research/productos-img');

// Una imagen por SKU de la demo: emoji y dos tonos del degradado (claro → un poco más oscuro).
const IMAGENES = {
  'DEMO-CAFE400': ['☕', '#f6e7d8', '#d9b99b'],
  'DEMO-AZUCAR1': ['🍬', '#fdf2f8', '#f9c8de'],
  'DEMO-ACEITE1': ['🫒', '#f2f7df', '#c9dc8a'],
  'DEMO-ARROZ5': ['🍚', '#f7f7f2', '#dcdcd0'],
  'DEMO-ENTREGA': ['🛵', '#e3f2fd', '#9cc9f0'],
  'DEMO-PAN10': ['🥖', '#fbefe0', '#e8c08f'],
  'DEMO-PANDULCE': ['🥐', '#fff3e0', '#f2c58a'],
  'DEMO-LECHE1': ['🥛', '#eef6ff', '#bcd8f5'],
  'DEMO-GASEOSA2': ['🥤', '#ffebee', '#f4a1a8'],
  'DEMO-AGUA600': ['💧', '#e0f7fa', '#8fd8e4'],
  'DEMO-HUEVOS30': ['🥚', '#fff8e1', '#ffe08a'],
  'DEMO-FRIJOL2': ['🫘', '#fbe9e7', '#e3a397'],
  'DEMO-JABON': ['🧼', '#ede7f6', '#c4b2e8'],
  'DEMO-DETERG1': ['🧺', '#e8f5e9', '#a5d6a7'],
};

const accion = process.argv[2];
if (!['generar', 'subir', 'quitar'].includes(accion)) throw new Error('Uso: generar | subir | quitar');
if (accion === 'generar') await generar();
else await conBd(accion === 'subir' ? subir : quitar);

async function generar() {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ channel: 'chrome' });
  const p = await b.newPage({ viewport: { width: 600, height: 600 } });
  for (const [sku, [emoji, c1, c2]] of Object.entries(IMAGENES)) {
    await p.setContent(`<body style="margin:0"><div style="width:600px;height:600px;display:flex;align-items:center;
      justify-content:center;background:radial-gradient(circle at 30% 25%, ${c1} 0%, ${c2} 100%)">
      <div style="font-size:330px;line-height:1;font-family:'Segoe UI Emoji','Noto Color Emoji',sans-serif;
      filter:drop-shadow(0 18px 24px rgba(0,0,0,.22))">${emoji}</div></div></body>`);
    await p.waitForTimeout(120);
    await p.screenshot({ path: path.join(OUT, `${sku}.png`) });
  }
  await b.close();
  console.log(`${Object.keys(IMAGENES).length} imágenes en ${OUT}`);
}

async function conBd(fn) {
  if (!/^(localhost|127\.0\.0\.1)$/.test(process.env.DB_HOST)) throw new Error('La BD no es local: no se toca.');
  const { Client } = require('pg');
  const c = new Client({ host: process.env.DB_HOST, port: +process.env.DB_PORT, database: process.env.DB_NAME, user: process.env.DB_USER, password: process.env.DB_PASSWORD });
  await c.connect();
  try { await fn(c); } finally { await c.end(); }
}

async function subir(c) {
  const productos = (await c.query('select id, sku from products where company_id = $1 and sku = any($2)', [E, Object.keys(IMAGENES)])).rows;
  const { abrirSesion } = await import('./sesion.mjs');
  const { browser, page } = await abrirSesion();
  // El JWT vive en el store persistido del front: localStorage con "recordarme", sessionStorage sin él.
  const token = await page.evaluate(() => {
    for (const st of [localStorage, sessionStorage]) {
      try { const v = JSON.parse(st.getItem('greener-auth-storage')); if (typeof v?.state?.token === 'string') return v.state.token; } catch { /* vacío */ }
    }
    return null;
  });
  if (!token) throw new Error('No encontré el token de la sesión en el front');
  for (const { id, sku } of productos) {
    const r = await page.request.patch(`http://localhost:3000/api/products/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
      multipart: { image: { name: `${sku.toLowerCase()}.png`, mimeType: 'image/png', buffer: fs.readFileSync(path.join(OUT, `${sku}.png`)) } },
    });
    console.log(sku.padEnd(15), r.status(), r.ok() ? '' : (await r.text()).slice(0, 200));
  }
  await browser.close();
}

async function quitar(c) {
  const r = await c.query(`update products set image = null, "publicIdImage" = null where company_id = $1 and sku = any($2)`, [E, Object.keys(IMAGENES)]);
  console.log(`${r.rowCount} productos sin imagen (los archivos subidos quedan en el almacenamiento)`);
}
