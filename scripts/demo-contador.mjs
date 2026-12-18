// Prepara en la BD LOCAL un DESPACHO CONTABLE demo para los videos de campaña (modo contador), y lo deshace.
//
//   node scripts/demo-contador.mjs preparar   → cuenta "Despacho Contable Rivas & Asociados" con tres clientes:
//                                               · Comercial El Roble (ya existe; emite con Greener: "le facturas")
//                                               · Ferretería San Jacinto (solo libros: se le cargan ventas y compras)
//                                               · Restaurante La Ceiba (solo libros, con su octubre ya cargado)
//                                               + la contadora demo "Andrea Rivas" y los JSON a importar.
//   node scripts/demo-contador.mjs limpiar    → borra lo que importó la grabación en la Ferretería (otra toma)
//   node scripts/demo-contador.mjs revertir   → deshace todo lo de `preparar`
//
// Todo es ficticio (nombres, NIT, NRC, sellos). La cuenta y las empresas se crean por la API —el mismo camino
// que usa el panel de administración—; el acceso de la contadora y los permisos, por SQL (no hay pantalla
// para asignar un usuario a varias empresas de golpe). Lo creado se anota en research/demo-contador-estado.json.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { factura, ccf } from './dte-demo.mjs';
import { EMPRESA_DEMO as ROBLE } from './demo-db.mjs';

const BACK = 'C:/Users/URBAN/Documents/Greener/greener/';
const require = createRequire(BACK + 'package.json');
require('dotenv').config({ path: BACK + '.env' });
const { Client } = require('pg');

const API = 'http://localhost:3000/api';
const ESTADO = 'research/demo-contador-estado.json';
/** Carpeta "del contador" de donde la grabación elige los archivos. */
export const CARPETA_DTE = path.resolve('research', 'demo-contador', 'Ferreteria San Jacinto - Octubre 2026');

export const CUENTA = 'Despacho Contable Rivas & Asociados';
export const CONTADORA = { email: 'andrea@despachorivas.example.com', username: 'andrea.rivas', firstName: 'Andrea', lastName: 'Rivas' };

const FERRE = {
  name: 'Ferretería San Jacinto', legalName: 'Ferretería San Jacinto, S.A. de C.V.', taxId: '06142809151033', secondaryTaxId: '2789456',
  email: 'contabilidad@ferresanjacinto.example.com', phoneCountryCode: '+503', phoneNational: '22704512',
  address: 'Barrio San Jacinto, Avenida Cuscatlán #1520, San Salvador', fiscalMode: 'solo_libros',
};
const CEIBA = {
  name: 'Restaurante La Ceiba', legalName: 'Restaurante La Ceiba, S.A. de C.V.', taxId: '06141904181024', secondaryTaxId: '3012899',
  email: 'administracion@laceiba.example.com', phoneCountryCode: '+503', phoneNational: '22638877',
  address: 'Colonia Escalón, Calle La Ceiba #45, San Salvador', fiscalMode: 'solo_libros',
};
// Cómo aparece cada empresa como EMISOR en sus propios DTE (mismo NIT/NRC que su ficha).
const comoEmisor = (e, act) => ({
  nit: e.taxId, nrc: e.secondaryTaxId, nombre: e.legalName, nombreComercial: e.name, correo: e.email, telefono: e.phoneNational,
  direccion: e.address, codActividad: act.cod, descActividad: act.desc,
});
const ACT_FERRE = { cod: '46632', desc: 'Venta al por mayor de artículos de ferretería y materiales eléctricos' };
const ACT_CEIBA = { cod: '56101', desc: 'Restaurantes' };

// Contrapartes ficticias.
const CLIENTES_CCF = [
  { nombre: 'Constructora Los Almendros, S.A. de C.V.', nit: '06143107121045', nrc: '1956321', correo: 'compras@losalmendros.example.com', direccion: 'Santa Tecla, La Libertad', codActividad: '41001', descActividad: 'Construcción de edificios residenciales', retiene: true },
  { nombre: 'Taller Eléctrico Hermanos Pineda', nit: '06140511951012', nrc: '845632', correo: 'pineda@taller.example.com', direccion: 'Soyapango, San Salvador', codActividad: '43210', descActividad: 'Instalaciones eléctricas' },
  { nombre: 'Colegio Santa Inés', nit: '06142002981031', nrc: '1123456', correo: 'admin@colegiosantaines.example.com', direccion: 'Mejicanos, San Salvador', codActividad: '85211', descActividad: 'Enseñanza secundaria' },
];
const PROVEEDORES = [
  { nombre: 'Distribuidora de Materiales El Volcán, S.A. de C.V.', nombreComercial: 'Materiales El Volcán', nit: '06141204101027', nrc: '2234567', correo: 'ventas@elvolcan.example.com', telefono: '22501010', direccion: 'Antiguo Cuscatlán, La Libertad', codActividad: '46632', descActividad: 'Venta al por mayor de materiales de construcción' },
  { nombre: 'Aceros y Tubos de Centroamérica, S.A. de C.V.', nombreComercial: 'Aceros CA', nit: '06142308091018', nrc: '1678902', correo: 'facturacion@acerosca.example.com', telefono: '22785500', direccion: 'Ilopango, San Salvador', codActividad: '24100', descActividad: 'Industrias básicas de hierro y acero' },
  { nombre: 'Pinturas del Pacífico, S.A. de C.V.', nombreComercial: 'Pinturas del Pacífico', nit: '06141609111044', nrc: '1987650', correo: 'cxc@pinturaspacifico.example.com', telefono: '22646060', direccion: 'San Salvador Centro', codActividad: '20221', descActividad: 'Fabricación de pinturas' },
];
const PRODUCTOS_FERRE = [
  { descripcion: 'Cemento gris 42.5 kg', precio: 9.75 }, { descripcion: 'Varilla de hierro 3/8"', precio: 4.25 },
  { descripcion: 'Pintura látex blanca 1 galón', precio: 14.5 }, { descripcion: 'Tubo PVC 1/2" x 6 m', precio: 3.6 },
  { descripcion: 'Clavos de 2" (libra)', precio: 1.35 }, { descripcion: 'Cable eléctrico THHN #12 (metro)', precio: 0.85 },
  { descripcion: 'Martillo de uña 16 oz', precio: 8.9 }, { descripcion: 'Cinta métrica 5 m', precio: 4.75 },
  { descripcion: 'Brocha de 3"', precio: 2.4 }, { descripcion: 'Candado de 40 mm', precio: 6.25 },
];
const PLATOS_CEIBA = [
  { descripcion: 'Desayuno típico', precio: 4.5 }, { descripcion: 'Almuerzo ejecutivo', precio: 5.75 }, { descripcion: 'Pupusas (orden de 3)', precio: 2.75 },
  { descripcion: 'Café de olla', precio: 1.25 }, { descripcion: 'Licuado de fruta', precio: 2.25 }, { descripcion: 'Carne asada con guarnición', precio: 9.5 },
];

const fechaOct = (dia) => `2026-10-${String(dia).padStart(2, '0')}`;
const elegir = (arr, i) => arr[i % arr.length];

/** Ventas de octubre de una empresa: facturas a consumidor final + algunos CCF. */
function ventas(emisor, productos, { facturas, ccfs, inicio }) {
  const docs = [];
  for (let i = 0; i < facturas; i++) {
    const n = 1 + (i % 3);
    const lineas = Array.from({ length: n }, (_, k) => ({ ...elegir(productos, i * 3 + k), cantidad: 1 + ((i + k) % 4) }));
    docs.push({ tipo: 'factura', json: factura({ emisor, correlativo: inicio + i, fecha: fechaOct(1 + Math.floor((i * 28) / facturas)), lineas }) });
  }
  for (let i = 0; i < ccfs; i++) {
    const lineas = [0, 1, 2].map((k) => ({ ...elegir(productos, i * 2 + k), precio: +(elegir(productos, i * 2 + k).precio / 1.13).toFixed(4), cantidad: 10 + 5 * k + i * 3 }));
    docs.push({ tipo: 'ccf', json: ccf({ emisor, receptor: elegir(CLIENTES_CCF, i), correlativo: inicio + i, fecha: fechaOct(5 + i * 7), lineas, credito: i % 2 === 0 }) });
  }
  return docs;
}

/** Compras de octubre: CCF de proveedores con la empresa como RECEPTOR. */
function compras(empresa, act, productos, cuantas, inicio) {
  const receptor = { nombre: empresa.legalName, nit: empresa.taxId, nrc: empresa.secondaryTaxId, correo: empresa.email, telefono: empresa.phoneNational, direccion: empresa.address, codActividad: act.cod, descActividad: act.desc, nombreComercial: empresa.name };
  return Array.from({ length: cuantas }, (_, i) => {
    const prov = elegir(PROVEEDORES, i);
    const lineas = [0, 1].map((k) => ({ ...elegir(productos, i * 2 + k), precio: +(elegir(productos, i * 2 + k).precio * 0.7 / 1.13).toFixed(4), cantidad: 20 + 10 * k + 5 * i }));
    return ccf({ emisor: prov, receptor, correlativo: inicio + i, fecha: fechaOct(3 + i * 4), lineas, credito: i % 2 === 1 });
  });
}

// ── API (admin del seed) ──
const SEED = BACK + 'src/seed/seed.service.ts';
const claveAdmin = () => fs.readFileSync(SEED, 'utf8').match(/DEFAULT_USER = \{[\s\S]*?bcrypt\.hash\('([^']+)'/)[1];
let token = null;
async function api(method, ruta, body) {
  const r = await fetch(API + ruta, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  if (r.status >= 300) throw new Error(`${method} ${ruta} → ${r.status}: ${typeof j === 'string' ? j : JSON.stringify(j.message ?? j)}`);
  return j;
}
async function login(usuario = 'admin@greener.com', clave = claveAdmin()) {
  token = null;
  token = (await api('POST', '/auth/login', { emailOrUsername: usuario, password: clave })).token;
}

const accion = process.argv[2];
if (!['preparar', 'limpiar', 'revertir', 'cargar-ceiba', 'archivos'].includes(accion)) throw new Error('Uso: preparar | limpiar | revertir');
if (!/^(localhost|127\.0\.0\.1)$/.test(process.env.DB_HOST)) throw new Error('La BD no es local: no se toca.');
const db = new Client({ host: process.env.DB_HOST, port: +process.env.DB_PORT, database: process.env.DB_NAME, user: process.env.DB_USER, password: process.env.DB_PASSWORD });
await db.connect();
try {
  if (accion === 'preparar') await preparar();
  else if (accion === 'limpiar') await limpiar();
  else if (accion === 'archivos') generarArchivos();
  // Reintento de la carga del Restaurante si la preparación quedó a medias en ese paso.
  else if (accion === 'cargar-ceiba') { const e = JSON.parse(fs.readFileSync(ESTADO, 'utf8')); e.ceibaCarga = await cargarCeiba(e, e.clave); fs.writeFileSync(ESTADO, JSON.stringify(e, null, 1)); console.log(e.ceibaCarga); }
  else await revertir();
} finally {
  await db.end();
}

async function preparar() {
  if (fs.existsSync(ESTADO)) throw new Error(`Ya está preparado (${ESTADO}). Usa "limpiar" entre tomas o "revertir".`);
  await login();
  const plan = (await db.query(`select p.id from account_subscriptions s join plans p on p.id = s.plan_id join accounts a on a.id = s.account_id
    join companies c on c.account_id = a.id where c.id = $1 limit 1`, [ROBLE])).rows[0]?.id ?? null;
  const cuenta = await api('POST', '/admin/accounts', { name: CUENTA, notes: 'Demo para videos de campaña (local)', planId: plan });
  const estado = { cuentaId: cuenta.id, robleCuentaAntes: (await db.query('select account_id from companies where id = $1', [ROBLE])).rows[0].account_id };
  fs.writeFileSync(ESTADO, JSON.stringify(estado, null, 1));

  estado.ferreId = (await api('POST', '/company', { ...FERRE, accountId: cuenta.id })).id;
  estado.ceibaId = (await api('POST', '/company', { ...CEIBA, accountId: cuenta.id })).id;
  await db.query('update companies set account_id = $2 where id = $1', [ROBLE, cuenta.id]);
  // Casa Matriz con código M001 y caja P001, como los DTE cargados: si no, cada venta avisa que no encuentra su
  // establecimiento (y el Libro de Consumidor Final agrupa por máquina registradora).
  await db.query("update branches set establishment_code = 'M001' where company_id = any($1::uuid[])", [[estado.ferreId, estado.ceibaId]]);
  fs.writeFileSync(ESTADO, JSON.stringify(estado, null, 1));

  // La contadora: usuario propio con rol Administrador en las tres empresas del despacho.
  const clave = `Demo${randomBytes(4).toString('hex')}A1`;
  const user = await api('POST', '/users', { ...CONTADORA, password: clave, isActive: true, isVerified: true });
  estado.userId = user.id; estado.clave = clave;
  const empresas = [estado.ferreId, estado.ceibaId, ROBLE];
  const permisosAgregados = {};
  for (const companyId of empresas) {
    const rol = (await db.query(`select id from roles where company_id = $1 and name = 'administrador'`, [companyId])).rows[0];
    const sucursal = (await db.query(`select id from branches where company_id = $1 order by created_at limit 1`, [companyId])).rows[0];
    await db.query('insert into user_companies (user_id, company_id) values ($1, $2)', [user.id, companyId]);
    await db.query('insert into user_roles (user_id, role_id) values ($1, $2)', [user.id, rol.id]);
    await db.query('insert into user_branches (user_id, branch_id) values ($1, $2)', [user.id, sucursal.id]);
    // Permisos nuevos (p. ej. cargar ventas) que el rol no tenía porque se creó antes de que existieran.
    const nuevos = await db.query(`insert into role_permissions (role_id, permission_id)
      select $1, p.id from permissions p where not exists (select 1 from role_permissions rp where rp.role_id = $1 and rp.permission_id = p.id)
      returning permission_id`, [rol.id]);
    permisosAgregados[rol.id] = nuevos.rows.map((r) => r.permission_id);
  }
  estado.permisosAgregados = permisosAgregados;
  const sucFerre = (await db.query(`select id from branches where company_id = $1 order by created_at limit 1`, [estado.ferreId])).rows[0].id;
  await db.query('update users set default_company_id = $2, default_branch_id = $3 where id = $1', [user.id, estado.ferreId, sucFerre]);
  fs.writeFileSync(ESTADO, JSON.stringify(estado, null, 1));

  generarArchivos();

  // El Restaurante ya tiene su octubre cargado: así, al cambiar de cliente, sus libros se ven llenos.
  estado.ceibaCarga = await cargarCeiba(estado, clave);
  fs.writeFileSync(ESTADO, JSON.stringify(estado, null, 1));
  console.log('despacho demo preparado:', { cuenta: CUENTA, contadora: CONTADORA.email, carpeta: CARPETA_DTE, ceiba: estado.ceibaCarga });
}

/** Carga el octubre del Restaurante como la contadora. La empresa activa viaja en el token: tras cambiarla
 *  hay que usar el token NUEVO que devuelve el cambio, o la carga se valida contra la empresa anterior. */
async function cargarCeiba(estado, clave) {
  await login(CONTADORA.email, clave);
  token = (await api('POST', '/auth/switch-selection', { companyId: estado.ceibaId })).token;
  const files = ventas(comoEmisor(CEIBA, ACT_CEIBA), PLATOS_CEIBA, { facturas: 22, ccfs: 2, inicio: 5101 })
    .map((d) => ({ fileName: `${d.json.identificacion.codigoGeneracion}.json`, json: d.json }));
  const r = await api('POST', '/invoicing/import', { files });
  const filas = Array.isArray(r) ? r : (r.resultados ?? r.files ?? []);
  const errores = filas.filter((f) => f.status === 'error');
  if (errores.length) throw new Error(`La carga del Restaurante rechazó ${errores.length}: ${errores[0].motivo}`);
  return `${files.length} ventas cargadas`;
}

/** Archivos de la Ferretería: los que la grabación carga en vivo (se pueden regenerar con "archivos"). */
function generarArchivos() {
  fs.rmSync(CARPETA_DTE, { recursive: true, force: true });
  fs.mkdirSync(path.join(CARPETA_DTE, 'Ventas'), { recursive: true });
  fs.mkdirSync(path.join(CARPETA_DTE, 'Compras'), { recursive: true });
  for (const d of ventas(comoEmisor(FERRE, ACT_FERRE), PRODUCTOS_FERRE, { facturas: 14, ccfs: 4, inicio: 2301 })) {
    fs.writeFileSync(path.join(CARPETA_DTE, 'Ventas', `${d.json.identificacion.codigoGeneracion}.json`), JSON.stringify(d.json, null, 2));
  }
  for (const j of compras(FERRE, ACT_FERRE, PRODUCTOS_FERRE, 6, 880)) {
    fs.writeFileSync(path.join(CARPETA_DTE, 'Compras', `${j.identificacion.codigoGeneracion}.json`), JSON.stringify(j, null, 2));
  }

}

async function limpiar() {
  const estado = JSON.parse(fs.readFileSync(ESTADO, 'utf8'));
  // Lo que cargó la grabación en la Ferretería: ventas importadas y compras importadas.
  const docs = await db.query('delete from fiscal_documents where company_id = $1', [estado.ferreId]);
  const comp = await db.query('delete from purchases where company_id = $1', [estado.ferreId]).catch(() => ({ rowCount: 0 }));
  const prov = await db.query('delete from suppliers where company_id = $1', [estado.ferreId]).catch(() => ({ rowCount: 0 }));
  // La toma arranca en el Restaurante: así en el video se ve cómo se elige a la Ferretería.
  const sucCeiba = (await db.query('select id from branches where company_id = $1 order by created_at limit 1', [estado.ceibaId])).rows[0].id;
  await db.query('update users set default_company_id = $2, default_branch_id = $3 where id = $1', [estado.userId, estado.ceibaId, sucCeiba]);
  console.log(`limpia: ${docs.rowCount} ventas, ${comp.rowCount} compras, ${prov.rowCount} proveedores (Ferretería)`);
}

async function revertir() {
  const estado = JSON.parse(fs.readFileSync(ESTADO, 'utf8'));
  const empresas = [estado.ferreId, estado.ceibaId].filter(Boolean);
  if (estado.userId) {
    for (const t of ['user_roles', 'user_branches', 'user_companies']) await db.query(`delete from ${t} where user_id = $1`, [estado.userId]);
    await db.query('delete from users where id = $1', [estado.userId]);
  }
  for (const [rol, permisos] of Object.entries(estado.permisosAgregados ?? {})) {
    await db.query('delete from role_permissions where role_id = $1 and permission_id = any($2::uuid[])', [rol, permisos]);
  }
  await db.query('update companies set account_id = $2 where id = $1', [ROBLE, estado.robleCuentaAntes]);
  // Las dos empresas demo con todo lo que cuelga de ellas: cada tabla con company_id, hasta que no quede nada.
  const tablas = (await db.query(`select table_name from information_schema.columns where column_name = 'company_id' and table_schema = 'public' and table_name <> 'companies'`)).rows.map((r) => r.table_name);
  for (let vuelta = 0; vuelta < 6; vuelta++) {
    for (const t of tablas) await db.query(`delete from ${t} where company_id = any($1::uuid[])`, [empresas]).catch(() => {});
  }
  await db.query('delete from companies where id = any($1::uuid[])', [empresas]);
  if (estado.cuentaId) {
    await db.query('delete from account_subscriptions where account_id = $1', [estado.cuentaId]).catch(() => {});
    await db.query('delete from accounts where id = $1', [estado.cuentaId]);
  }
  fs.rmSync(ESTADO);
  fs.rmSync(path.dirname(CARPETA_DTE), { recursive: true, force: true });
  console.log('despacho demo revertido');
}
