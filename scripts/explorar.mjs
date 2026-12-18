// Capturas de referencia para planear la grabación. Uso: node scripts/explorar.mjs
import { abrirSesion, FRONT } from './sesion.mjs';
import fs from 'node:fs';
fs.mkdirSync('research/explorar', { recursive: true });
const { browser, page } = await abrirSesion();
await page.screenshot({ path: 'research/explorar/01-inicio.png' });
await page.goto(FRONT + '/directory/customers', { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
await page.screenshot({ path: 'research/explorar/02-clientes.png' });
await page.goto(FRONT + '/directory/customers/create', { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
await page.screenshot({ path: 'research/explorar/03-crear.png', fullPage: true });
console.log('url', page.url());
await browser.close();
