// Sesión de Playwright contra Greener LOCAL (front en :5173, API en :3000) con el usuario del seed.
// La clave se lee del seed del backend; nunca se escribe en este repo ni en consola.
import { chromium } from 'playwright';
import fs from 'node:fs';

// GREENER_FRONT permite grabar contra otro Vite (p. ej. :5174) si el de :5173 está ocupado o trabado.
export const FRONT = process.env.GREENER_FRONT ?? 'http://localhost:5173';
const SEED = 'C:/Users/URBAN/Documents/Greener/greener/src/seed/seed.service.ts';
const clave = () => fs.readFileSync(SEED, 'utf8').match(/DEFAULT_USER = \{[\s\S]*?bcrypt\.hash\('([^']+)'/)[1];

// 1440×810 CSS a escala 4/3 → frames de 1920×1080 exactos, con texto del tamaño de una laptop.
// GREENER_VIEW=1280x800@2 cambia el tamaño (el anuncio de 18 s graba a 2x para recortar en vertical sin perder nitidez).
const vista = process.env.GREENER_VIEW?.match(/^(\d+)x(\d+)@([\d.]+)$/);
export const VIEW = vista ? { width: +vista[1], height: +vista[2] } : { width: 1440, height: 810 };
export const ESCALA = vista ? +vista[3] : 4 / 3;

/**
 * `usuario`/`clave` opcionales: sin ellos entra el admin del seed. Los videos de campaña entran con un usuario
 * demo propio (ver demo-contador.mjs) para que no aparezcan las cuentas ni empresas de prueba del servidor local.
 */
export async function abrirSesion({ headless = true, usuario, clave: claveUsuario } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', headless, args: [`--force-device-scale-factor=${ESCALA}`] });
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: ESCALA, locale: 'es-SV', timezoneId: 'America/El_Salvador', colorScheme: 'light' });
  const page = await ctx.newPage();
  await page.goto(FRONT + '/login', { waitUntil: 'networkidle' });
  await page.locator('input[name="email"]').fill(usuario ?? 'admin@greener.com');
  await page.locator('input[name="password"]').fill(claveUsuario ?? clave());
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
  await page.waitForLoadState('networkidle');
  return { browser, ctx, page };
}
