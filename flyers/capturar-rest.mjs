// Capturas del módulo de restaurante (empresa demo local «Restaurante El Roble») para los flyers r-*.
// Solo lectura: abre la orden y el mapa, no toca botones. Uso: node flyers/capturar-rest.mjs
import fs from 'node:fs';
import { chromium } from 'playwright';
import { FRONT } from '../scripts/sesion.mjs';
const { clave } = JSON.parse(fs.readFileSync('research/demo-pyme-estado.json', 'utf8'));
const { cuentas } = JSON.parse(fs.readFileSync('research/demo-restaurante-estado.json', 'utf8'));
const idOrden = cuentas[Number(process.argv[2] ?? 1)];
const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'es-SV', timezoneId: 'America/El_Salvador', colorScheme: 'light' });
await ctx.addInitScript(() => {
  const st = document.createElement('style');
  st.textContent = '.tsqd-open-btn-container,.tsqd-parent-container{display:none!important}';
  document.addEventListener('DOMContentLoaded', () => document.head.appendChild(st));
});
const page = await ctx.newPage();
await page.goto(FRONT + '/login', { waitUntil: 'networkidle' });
await page.locator('input[name="email"]').fill('mario@elroble.example.com');
await page.locator('input[name="password"]').fill(clave);
await page.locator('button[type="submit"]').click();
await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30000 });
await page.waitForLoadState('networkidle');
await page.goto(`${FRONT}/restaurant/orders/${idOrden}`, { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
await page.screenshot({ path: 'flyers/img/r-orden.png' });
await page.goto(`${FRONT}/restaurant/map`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
const t = page.getByText('Terraza', { exact: true }).first();
if (await t.count()) await t.click().catch(() => {});
await page.waitForTimeout(1500);
await page.screenshot({ path: 'flyers/img/r-mapa.png' });
await browser.close();
