// Graba el MAPA DE MESAS de Greener LOCAL para el anuncio corto de mesas (una sola promesa:
// saber qué mesa está ocupada, quién la atiende y desde qué hora).
//
//   mapa    → el salón completo, mesas verdes libres y rojas ocupadas, con el contador de abajo
//   ocupada → toque en una mesa ocupada: «Ocupada · 4 personas · Mario Hernández · 16:05 · $7.85»
//   libre   → toque en una mesa libre: «Libre» y «Abrir cuenta nueva»
//   salon   → cambio de zona (Terraza → Salón): el local entero en la misma pantalla
//
// Antes: demo-restaurante.mjs "preparar" y "mesas"; back (:3000) y front (:5173) locales.
// Uso: GREENER_VIEW=1280x800@2 node scripts/grabar-mesas.mjs --modulo=anuncio-mesas [--prueba]
import fs from 'node:fs';
import { REC_DIR, escribir } from './modulo.mjs';
import { crearGrabador } from './grabador.mjs';

if (process.env.GREENER_VIEW !== '1280x800@2') throw new Error('Corre con GREENER_VIEW=1280x800@2');
const PRUEBA = process.argv.includes('--prueba');
const { clave } = JSON.parse(fs.readFileSync('research/demo-pyme-estado.json', 'utf8'));

const MESA_OCUPADA = process.env.MESA_OCUPADA ?? 'T10';
const MESA_LIBRE = process.env.MESA_LIBRE ?? 'T1';

// Duración mínima de cada toma (s): el montaje la acomoda a su frase.
const PARTES = { mapa: 3.2, ocupada: 3.6, libre: 3.0, salon: 2.6 };
const guion = { partes: Object.keys(PARTES).map((id) => ({ id, texto: '' })) };
const voz = { partes: Object.fromEntries(Object.entries(PARTES).map(([id, d]) => [id, { duracion: d }])) };

const g = await crearGrabador({
  outDir: REC_DIR, guion, voz, prueba: PRUEBA,
  usuario: 'mario@elroble.example.com', clave,
  ocultar: ['Modo simulado (desarrollo)', 'Simular rechazo (pruebas)'],
});
const { page, FRONT, wait, moverXY, clic, parte } = g;

const cajas = {};
const caja = async (id, locator) => {
  const b = await locator.boundingBox({ timeout: 4000 }).catch(() => (console.log('sin caja', id), null));
  if (b) cajas[id] = { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
};

// Avisos fuera y cursor invisible: el dedo lo dibuja el montaje (igual que en el anuncio de restaurante).
await page.addInitScript(() => {
  const st = document.createElement('style');
  st.textContent = '#__cur,.__rip{opacity:0!important} .MuiSnackbar-root,.tsqd-parent-container,.tsqd-open-btn-container{display:none!important}';
  const poner = () => document.head.appendChild(st);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', poner); else poner();
});

const mesa = (n) => page.getByText(n, { exact: true }).first();
const toque = async (loc, antes = 40) => {
  await loc.waitFor({ state: 'visible', timeout: 15000 });
  const b = await loc.boundingBox();
  await moverXY(b.x + b.width * 0.5, b.y + b.height * 0.45, 280);
  await clic(loc, { antes });
};
const cerrarPanel = async () => {
  await page.keyboard.press('Escape').catch(() => {});
  await wait(500);
};

// ── Preparación (no se graba) ──
await page.goto(FRONT + '/restaurant/map', { waitUntil: 'networkidle' });
await mesa(MESA_OCUPADA).waitFor({ timeout: 30000 });
await wait(1800);
await caja('mapa', page.locator('main').first());
await caja('ocupada', mesa(MESA_OCUPADA));
await caja('libre', mesa(MESA_LIBRE));
// El cursor arranca fuera de las mesas, para que el primer plano del mapa quede limpio.
await moverXY(640, 150, 300);
await g.empezar();

// ── Recorrido ──
// 1) El mapa quieto: es el plano que vende. Nada se toca.
await parte('mapa', async () => {
  await wait(3200);
}, 0.05);

// 2) Mesa ocupada: el panel con el mesero y la hora, que es la promesa del anuncio.
await parte('ocupada', async () => {
  await toque(mesa(MESA_OCUPADA));
  await wait(2400);
  await caja('panelOcupada', page.getByText(/Mesa /).first());
}, 0.05);

// 3) Mesa libre: el contraste (verde, «Abrir cuenta nueva»).
await parte('libre', async () => {
  await cerrarPanel();
  await toque(mesa(MESA_LIBRE));
  await wait(2000);
}, 0.05);

// 4) Otra zona: el local entero desde la misma pantalla.
await parte('salon', async () => {
  await cerrarPanel();
  const salon = page.getByText('Salón', { exact: true }).first();
  if (await salon.count()) { await toque(salon); await wait(2200); } else { await wait(2200); }
}, 0.05);

await g.terminar();
escribir('cajas.json', { viewport: { width: 1280, height: 800 }, escala: 2, cajas });
console.log('cajas:', Object.keys(cajas).join(', '));
