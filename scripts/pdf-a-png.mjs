// Primera página de un PDF → PNG nítido, con el visor de PDF de Chrome (sin barra, a lo ancho).
// Uso: node scripts/pdf-a-png.mjs <entrada.pdf> <salida.png>
import path from 'node:path';
import { chromium } from 'playwright';
const [entrada, salida] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 1100, height: 1424 }, deviceScaleFactor: 2 });
await p.goto('file:///' + path.resolve(entrada).split(path.sep).join('/') + '#toolbar=0&navpanes=0&view=FitH');
await p.waitForTimeout(3500);
await p.screenshot({ path: salida });
await b.close();
console.log('->', salida);
