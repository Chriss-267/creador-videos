// Datos del video NOVEDADES DEL RESTAURANTE (cobrar parte de una línea, mover parte de un platillo, tarjeta sin borrar
// el efectivo, dividir entre personas y abrir gaveta) en la empresa demo LOCAL (Restaurante El Roble).
// Solo BD local (conBd se niega si DB_HOST no es local) y solo esa empresa; nada se borra "por empresa": solo lo
// anotado en research/demo-novedades-restaurante-estado.json.
//
//   node scripts/demo-novedades-restaurante.mjs preparar  → foto del estado (1.ª vez) + limpiar + oculta QA-TMP-* del
//                                                          catálogo + abre las cuentas de cada escena (ver CUENTAS)
//   node scripts/demo-novedades-restaurante.mjs limpiar   → anula las cuentas anotadas que sigan abiertas, quita los equipos
//                                                          "Equipo video novedades" y borra los print_jobs de la empresa
//                                                          creados desde `inicio` (gaveta, comandas, tickets: nunca se imprimen)
//   node scripts/demo-novedades-restaurante.mjs revertir  → limpiar + catálogo como estaba + borra la foto del estado
//
// Las ventas cobradas en la toma se quedan (son ventas de la demo, como en el video de Restaurante).
// La ticketera de "Caja 1" es ficticia (192.168.1.50) y su agente nunca se conectó: lo encolado no sale en papel.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { conBd } from './demo-anuncio.mjs';
import { EMPRESA_DEMO as E } from './demo-db.mjs';

export const ESTADO = 'research/demo-novedades-restaurante-estado.json';
export const EQUIPO = 'Equipo video novedades';
const API = 'http://localhost:3000/api';
const MOTIVO = 'Datos de grabación del video';

// Cuenta por escena: mesa → platillos (SKU, cantidad). Todas se envían a cocina.
export const CUENTAS = {
  parcial: { mesa: 'T6', platos: [['DEMO-REST-CHURRASCO', 2], ['DEMO-REST-LIMONADA', 2]] },
  dividir: { mesa: 'T7', platos: [['DEMO-REST-PUPUSA-REVUELTA', 3], ['DEMO-REST-HORCHATA', 2], ['DEMO-REST-FLAN-DE-CARAMELO', 1]] },
  mover: { mesa: 'T2', platos: [['DEMO-REST-CERVEZA-NACIONAL', 3], ['DEMO-REST-PAPAS-FRITAS', 2]] },
  destino: { mesa: 'T3', platos: [['DEMO-REST-HAMBURGUESA-SENCILLA', 1]] },
  gaveta: { mesa: 'T9', platos: [['DEMO-REST-CAFE-NEGRO', 2], ['DEMO-REST-EMPANADAS-DE-LECHE', 1]] },
};

const leer = () => JSON.parse(fs.readFileSync(ESTADO, 'utf8'));
const guardar = (e) => fs.writeFileSync(ESTADO, JSON.stringify(e, null, 1));
export const estado = () => leer();

/** Token de Mario (dueño demo) para llamar a la API como lo hace el front. */
async function sesionApi() {
  const { abrirSesion } = await import('./sesion.mjs');
  const { clave } = JSON.parse(fs.readFileSync('research/demo-pyme-estado.json', 'utf8'));
  // El backend de desarrollo se reinicia solo (watch) y el login puede caer en ese momento: hasta 4 intentos.
  // Antes de entrar: el backend responde 3 veces seguidas (si se está reiniciando, el login queda colgado).
  for (let ok = 0, n = 0; ok < 3; n++) {
    const vivo = await fetch(API + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then((r) => r.status < 500, () => false);
    ok = vivo ? ok + 1 : 0;
    if (n > 90) throw new Error('El backend local (:3000) no responde');
    await new Promise((r) => setTimeout(r, 2000));
  }
  let sesion;
  for (let i = 0; !sesion; i++) {
    try { sesion = await abrirSesion({ usuario: 'mario@elroble.example.com', clave }); }
    catch (e) { if (i >= 3) throw e; console.log('login falló, reintento en 15 s'); await new Promise((r) => setTimeout(r, 15000)); }
  }
  const { browser, page } = sesion;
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
  const ids = [...new Set([...(e.previas ?? []), ...Object.values(e.cuentas ?? {})])];
  if (ids.length) {
    const { browser, req } = await sesionApi();
    for (const id of ids) {
      try {
        const o = await req('GET', `/restaurant/orders/${id}`);
        if (o.status !== 'abierta') continue;   // las cobradas se quedan: son ventas de la demo
        if (o.items.some((i) => i.checkoutId)) {
          // Con algo ya cobrado la cuenta no se anula: se quitan (con motivo) los platillos pendientes y se cierra sola.
          let actual = o;
          for (const it of o.items.filter((i) => !i.checkoutId && !i.cancelledAt)) {
            await req('DELETE', `/restaurant/orders/${id}/items/${it.id}`, { version: actual.version, motivo: MOTIVO });
            actual = await req('GET', `/restaurant/orders/${id}`);
          }
          console.log('pendientes quitados', '#' + o.orderNumber, '→', actual.status);
          continue;
        }
        await req('POST', `/restaurant/orders/${id}/cancel`, { version: o.version, motivo: MOTIVO });
        console.log('anulada', '#' + o.orderNumber);
      } catch (err) { console.log('no se pudo anular', id, err.message.slice(0, 120)); }
    }
    await browser.close();
  }
  await conBd(async (c) => {
    const r = await c.query('select id from pos_devices where company_id = $1 and name = $2', [E, EQUIPO]);
    let borrados = 0, desactivados = 0;
    for (const { id } of r.rows) {
      try { await c.query('delete from pos_devices where id = $1 and company_id = $2', [id, E]); borrados++; }
      catch { await c.query('update pos_devices set is_active = false where id = $1 and company_id = $2', [id, E]); desactivados++; }
    }
    console.log(`equipos "${EQUIPO}": borrados ${borrados}, desactivados ${desactivados}`);
    // Trabajos de impresión de la toma (comandas, gaveta, tickets): solo de esta empresa y desde que empezó la sesión.
    const pj = await c.query('delete from print_jobs where company_id = $1 and created_at > $2::timestamp', [E, e.inicio]);
    console.log(`print_jobs borrados: ${pj.rowCount}`);
  });
}

async function preparar() {
  if (!fs.existsSync(ESTADO)) {
    const ocultos = await conBd(async (c) => (await c.query("select id from products where company_id = $1 and can_be_sold and sku like 'QA-TMP-%'", [E])).rows.map((r) => r.id));
    // print_jobs.created_at es timestamp SIN zona, en hora local del servidor: el inicio se guarda igual (texto local).
    const inicio = await conBd(async (c) => (await c.query('select localtimestamp::text as t')).rows[0].t);
    guardar({ inicio, ocultos, cuentas: {} });
    console.log(`foto del estado: ${ocultos.length} productos QA-TMP a la venta; inicio ${inicio}`);
  }
  await limpiar();
  const e = leer();
  // Las de tomas anteriores quedan en `previas`: `limpiar` las vuelve a revisar (las cerradas se saltan).
  e.previas = [...new Set([...(e.previas ?? []), ...Object.values(e.cuentas ?? {})])];
  e.cuentas = {};
  guardar(e);
  await conBd(async (c) => {
    const r = await c.query('update products set can_be_sold = false where company_id = $1 and id = any($2::uuid[])', [E, e.ocultos]);
    console.log(`ocultos del catálogo para la toma: ${r.rowCount}`);
  });

  const { browser, req } = await sesionApi();
  const mesasApi = await req('GET', '/restaurant/tables');
  const lista = Array.isArray(mesasApi) ? mesasApi : mesasApi.items ?? mesasApi.data;
  const productos = await conBd(async (c) => (await c.query("select id, sku from products where company_id = $1 and sku like 'DEMO-REST-%'", [E])).rows);
  const idDe = Object.fromEntries(productos.map((p) => [p.sku, p.id]));
  const cuentas = {};
  for (const [escena, { mesa, platos }] of Object.entries(CUENTAS)) {
    const t = lista.find((x) => x.name === mesa);
    if (!t) throw new Error(`No existe la mesa ${mesa}`);
    for (const [sku] of platos) if (!idDe[sku]) throw new Error(`No existe el producto ${sku}`);
    const orden = await req('POST', '/restaurant/orders', { id: randomUUID(), type: 'mesa', tableIds: [t.id] });
    cuentas[escena] = orden.id;
    guardar({ ...leer(), cuentas });
    await req('POST', `/restaurant/orders/${orden.id}/items`, { items: platos.map(([sku, q]) => ({ id: randomUUID(), productId: idDe[sku], quantity: q, modifierIds: [] })) });
    await req('POST', `/restaurant/orders/${orden.id}/send`).catch((err) => console.log('enviar', mesa, err.message.slice(0, 100)));
    const o = await req('GET', `/restaurant/orders/${orden.id}`);
    console.log(`${escena.padEnd(8)} ${mesa} #${o.orderNumber} total ${o.total ?? '?'}`);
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
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve('scripts/demo-novedades-restaurante.mjs')) {
  if (accion === 'preparar') await preparar();
  else if (accion === 'limpiar') { if (fs.existsSync(ESTADO)) await limpiar(); }
  else if (accion === 'revertir') await revertir();
  else throw new Error('Uso: preparar | limpiar | revertir');
}
