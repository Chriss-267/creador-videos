// Datos del VIDEO EXPLICATIVO del módulo Restaurante en la empresa demo LOCAL (Restaurante El Roble).
// Va ENCIMA de demo-restaurante.mjs preparar (empresa vestida de restaurante y platillos con foto): ese estado
// NO se toca. Solo BD local (se niega si DB_HOST no es local) y solo esa empresa; nada se borra "por empresa",
// solo lo anotado en research/demo-restaurante-video-estado.json.
//
//   node scripts/demo-restaurante-video.mjs preparar  → foto del estado (solo la 1.ª vez) + limpiar + oculta los productos
//                                                       QA-TMP-* del catálogo + abre cuentas con platillos en T5, T8 y T9
//                                                       (el mapa se ve con vida y hay de dónde anular)
//   node scripts/demo-restaurante-video.mjs limpiar   → anula las cuentas anotadas que sigan abiertas y quita los equipos
//                                                       "Equipo video" que registró la toma (las ventas cobradas se quedan)
//   node scripts/demo-restaurante-video.mjs revertir  → limpiar + deja el catálogo como estaba + borra la foto del estado
//
// El turno de caja que ya estaba abierto en la demo se usa tal cual: no se abre ni se cierra nada.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { conBd } from './demo-anuncio.mjs';
import { EMPRESA_DEMO as E } from './demo-db.mjs';

export const ESTADO = 'research/demo-restaurante-video-estado.json';
export const EQUIPO = 'Equipo video';
const API = 'http://localhost:3000/api';
const MOTIVO = 'Datos de grabación del video';

// Cuentas que dejan el mapa con vida: mesa → platillos (SKU, cantidad). Todas se envían a cocina.
const MESAS = {
  T5: [['DEMO-REST-PUPUSA-REVUELTA', 4], ['DEMO-REST-HORCHATA', 2]],
  T8: [['DEMO-REST-HAMBURGUESA-SENCILLA', 2], ['DEMO-REST-PAPAS-FRITAS', 2], ['DEMO-REST-CERVEZA-NACIONAL', 2]],
  T9: [['DEMO-REST-CAFE-NEGRO', 2], ['DEMO-REST-EMPANADAS-DE-LECHE', 2], ['DEMO-REST-FLAN-DE-CARAMELO', 2]],
};

const leer = () => JSON.parse(fs.readFileSync(ESTADO, 'utf8'));
const guardar = (e) => fs.writeFileSync(ESTADO, JSON.stringify(e, null, 1));

/** La grabación anota cada cuenta que abre (id) para que `limpiar` anule las que queden abiertas. */
export function anotar(tipo, id) {
  const e = leer();
  e[tipo] = [...new Set([...(e[tipo] ?? []), id])];
  guardar(e);
}

/** Token de Mario (dueño demo) para llamar a la API como lo hace el front. */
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
  const req = async (metodo, ruta, data) => {
    const r = await page.request.fetch(API + ruta, { method: metodo, headers: { Authorization: `Bearer ${token}` }, ...(data ? { data } : {}) });
    if (!r.ok()) throw new Error(`${metodo} ${ruta} → ${r.status()} ${(await r.text()).slice(0, 200)}`);
    return r.json().catch(() => null);
  };
  return { browser, req };
}

async function limpiar() {
  const e = leer();
  const ids = e.cuentas ?? [];
  if (ids.length) {
    const { browser, req } = await sesionApi();
    for (const id of ids) {
      try {
        const o = await req('GET', `/restaurant/orders/${id}`);
        if (o.status !== 'abierta') continue;   // las cobradas se quedan: son ventas de la demo
        await req('POST', `/restaurant/orders/${id}/cancel`, { version: o.version, motivo: MOTIVO });
        console.log('anulada', '#' + o.orderNumber);
      } catch (err) { console.log('no se pudo anular', id, err.message.slice(0, 120)); }
    }
    await browser.close();
  }
  // Equipos que registró la toma (nombre exacto). Si alguna venta los referencia no se pueden borrar: se desactivan.
  await conBd(async (c) => {
    const r = await c.query('select id from pos_devices where company_id = $1 and name = $2', [E, EQUIPO]);
    let borrados = 0, desactivados = 0;
    for (const { id } of r.rows) {
      try { await c.query('delete from pos_devices where id = $1 and company_id = $2', [id, E]); borrados++; }
      catch { await c.query('update pos_devices set is_active = false where id = $1 and company_id = $2', [id, E]); desactivados++; }
    }
    console.log(`equipos "${EQUIPO}": borrados ${borrados}, desactivados ${desactivados}`);
  });
}

async function preparar() {
  if (!fs.existsSync(ESTADO)) {
    // Foto ANTES de tocar nada: qué productos con QA-TMP estaban a la venta.
    const ocultos = await conBd(async (c) => (await c.query("select id from products where company_id = $1 and can_be_sold and sku like 'QA-TMP-%'", [E])).rows.map((r) => r.id));
    // La cuenta de mostrador vacía que dejó la exploración previa de la pantalla (la abre al entrar) también se anula.
    guardar({ ocultos, cuentas: ['9cf45b22-fb13-41cb-a122-52ccb8957bf9'] });
    console.log(`foto del estado: ${ocultos.length} productos QA-TMP a la venta`);
  }
  await limpiar();
  const e = leer();
  await conBd(async (c) => {
    const r = await c.query('update products set can_be_sold = false where company_id = $1 and id = any($2::uuid[])', [E, e.ocultos]);
    console.log(`ocultos del catálogo para la toma: ${r.rowCount}`);
  });

  const { browser, req } = await sesionApi();
  const mesasApi = await req('GET', '/restaurant/tables');
  const lista = Array.isArray(mesasApi) ? mesasApi : mesasApi.items ?? mesasApi.data;
  const productos = await conBd(async (c) => (await c.query("select id, sku from products where company_id = $1 and sku like 'DEMO-REST-%'", [E])).rows);
  const idDe = Object.fromEntries(productos.map((p) => [p.sku, p.id]));
  for (const [mesa, platos] of Object.entries(MESAS)) {
    const t = lista.find((x) => x.name === mesa);
    if (!t) throw new Error(`No existe la mesa ${mesa}`);
    const orden = await req('POST', '/restaurant/orders', { id: randomUUID(), type: 'mesa', tableIds: [t.id] });
    anotar('cuentas', orden.id);
    await req('POST', `/restaurant/orders/${orden.id}/items`, { items: platos.map(([sku, q]) => ({ id: randomUUID(), productId: idDe[sku], quantity: q, modifierIds: [] })) });
    await req('POST', `/restaurant/orders/${orden.id}/send`).catch((err) => console.log('enviar', mesa, err.message.slice(0, 100)));
    console.log('cuenta abierta en', mesa, '#' + orden.orderNumber);
  }
  await browser.close();
}

async function revertir() {
  if (!fs.existsSync(ESTADO)) { console.log('no hay estado: nada que revertir'); return; }
  await limpiar();
  const e = leer();
  await conBd(async (c) => {
    const r = await c.query('update products set can_be_sold = true where company_id = $1 and id = any($2::uuid[])', [E, e.ocultos]);
    console.log(`catálogo restaurado: ${r.rowCount} productos QA-TMP a la venta otra vez`);
  });
  fs.rmSync(ESTADO);
  console.log('revertido: foto del estado borrada');
}

const accion = process.argv[2];
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve('scripts/demo-restaurante-video.mjs')) {
  if (accion === 'preparar') await preparar();
  else if (accion === 'limpiar') { if (fs.existsSync(ESTADO)) await limpiar(); }
  else if (accion === 'revertir') await revertir();
  else throw new Error('Uso: preparar | limpiar | revertir');
}
