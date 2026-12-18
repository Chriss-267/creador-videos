// Herramientas de grabación compartidas por los recorridos (screencast de Chrome + cursor dibujado en la
// página + marcas por parte del guion). Sacadas de grabar-clientes.mjs para que cada módulo nuevo no las
// copie; Clientes sigue con su copia propia porque su toma ya está publicada.
import fs from 'node:fs';
import path from 'node:path';
import { abrirSesion, FRONT, VIEW, ESCALA } from './sesion.mjs';

/**
 * Abre la sesión y devuelve el grabador. `ocultar` = textos de elementos que no deben salir en el video
 * (avisos de desarrollo): se esconden apenas aparecen, en cualquier pantalla. `usuario`/`clave`: entrar con
 * otro usuario que el admin del seed (los videos de campaña usan uno demo).
 */
export async function crearGrabador({ outDir, guion, voz, prueba, ocultar = [], usuario, clave, movimientoPreciso = false }) {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(outDir, 'frames'), { recursive: true });
  const duracionFrase = (id) => voz?.partes?.[id]?.duracion ?? guion.partes.find((p) => p.id === id).texto.split(/\s+/).length / 2.6;

  const { browser, ctx, page } = await abrirSesion({ usuario, clave });
  await ctx.addInitScript((textos) => {
    const montar = () => {
      if (document.getElementById('__rec')) return;
      const st = document.createElement('style');
      st.id = '__rec';
      st.textContent = `
        .tsqd-parent-container{display:none!important}
        *{cursor:none!important}
        #__cur{position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483647;pointer-events:none;
          transform:translate(-3px,-2px);filter:drop-shadow(0 2px 3px rgba(0,0,0,.35));transition:scale .12s}
        #__cur.down{scale:.85}
        .__rip{position:fixed;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;z-index:2147483646;
          pointer-events:none;border:3px solid rgba(46,160,67,.9);animation:__rip .55s ease-out forwards}
        @keyframes __rip{from{transform:scale(.3);opacity:1}to{transform:scale(1.4);opacity:0}}`;
      document.head.appendChild(st);
      const cur = document.createElement('div');
      cur.id = '__cur';
      cur.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M3 2l7.5 19 2.6-7.9L21 10.5z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
      document.body.appendChild(cur);
      const pos = window.__curPos || { x: -50, y: -50 };
      cur.style.left = pos.x + 'px'; cur.style.top = pos.y + 'px';
      addEventListener('mousemove', (e) => { cur.style.left = e.clientX + 'px'; cur.style.top = e.clientY + 'px'; window.__curPos = { x: e.clientX, y: e.clientY }; }, true);
      addEventListener('mousedown', (e) => {
        cur.classList.add('down');
        const r = document.createElement('div'); r.className = '__rip';
        r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px';
        document.body.appendChild(r); setTimeout(() => r.remove(), 600);
      }, true);
      addEventListener('mouseup', () => cur.classList.remove('down'), true);
      // Avisos de desarrollo fuera del video. Del elemento que empieza con el texto se oculta su botón, o la caja
      // más cercana con borde o fondo de color (el recuadro del aviso), a lo sumo 5 niveles arriba.
      if (textos.length) {
        const cajaDe = (el) => {
          const boton = el.closest('button');
          if (boton) return boton;
          for (let n = el, i = 0; n && i < 5; n = n.parentElement, i++) {
            const cs = getComputedStyle(n);
            if (parseFloat(cs.borderLeftWidth) >= 3 || (n !== el && cs.backgroundColor !== 'rgba(0, 0, 0, 0)')) return n;
          }
          return el.parentElement ?? el;
        };
        const esconder = () => {
          for (const el of document.querySelectorAll('b, strong, span, p, button')) {
            if (!textos.some((x) => (el.textContent || '').trim().startsWith(x))) continue;
            const caja = cajaDe(el);
            if (caja.style.display !== 'none') caja.style.display = 'none';
          }
        };
        esconder();
        new MutationObserver(esconder).observe(document.body, { childList: true, subtree: true });
      }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
  }, ocultar);

  const frames = [], marcas = [], cursor = [], clics = [], teclas = [], eventos = [];
  // Mismo valor que timing.mjs: la voz de cada parte entra VOZ_DESDE s después de su marca (con el tramo a 1×).
  const VOZ_DESDE = 0.2;
  const sinAcentos = (x) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9ñ]/g, '');
  let t0 = Date.now() / 1000;
  const now = () => Date.now() / 1000 - t0;
  const wait = (ms) => page.waitForTimeout(ms);
  let mouse = { x: VIEW.width * 0.55, y: VIEW.height * 0.55 };
  const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

  async function moverXY(x, y, ms) {
    const d = Math.hypot(x - mouse.x, y - mouse.y);
    if (d < 2) return;   // ya está ahí: no gastar 320 ms quieto
    const dur = ms ?? Math.min(900, Math.max(320, d * 0.9));
    const from = { ...mouse };
    if (movimientoPreciso) {
      // Por reloj y no por número de pasos: cada page.mouse.move tarda unos ms, y con pasos fijos el recorrido duraba
      // 30-50 % más de lo calculado (la sincronía con la voz depende de que llegue cuando se dijo que llegaría).
      const ini = performance.now();
      for (;;) {
        const e = Math.min(1, (performance.now() - ini) / dur);
        const px = from.x + (x - from.x) * ease(e), py = from.y + (y - from.y) * ease(e);
        await page.mouse.move(px, py);
        cursor.push({ t: +now().toFixed(3), x: Math.round(px), y: Math.round(py) });
        if (e >= 1) break;
        await wait(6);
      }
      mouse = { x, y };
      return;
    }
    const n = Math.max(2, Math.round(dur / 16));
    for (let i = 1; i <= n; i++) {
      const p = ease(i / n);
      const px = from.x + (x - from.x) * p, py = from.y + (y - from.y) * p;
      await page.mouse.move(px, py);
      cursor.push({ t: +now().toFixed(3), x: Math.round(px), y: Math.round(py) });
      await wait(dur / n);
    }
    mouse = { x, y };
  }
  async function centro(locator) {
    await locator.waitFor({ state: 'visible', timeout: 15000 });
    await locator.scrollIntoViewIfNeeded();
    const b = await locator.boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  }
  const mover = async (locator, ms) => { const c = await centro(locator); await moverXY(c.x, c.y, ms); };
  // `evento`: nombre con el que queda anotado el instante exacto de la acción (para comprobar la sincronía con la voz).
  // `palabra`/`n`: la palabra de la frase a la que se amarró la acción (research/sync-productos.mjs compara ambos instantes).
  const anotar = (nombre, palabra, n = 0) => { if (nombre) eventos.push({ nombre, t: +now().toFixed(3), parte: marcaActual?.id ?? null, palabra: palabra ?? null, n }); };
  async function clic(locator, { antes = 120, evento, palabra, n } = {}) {
    await mover(locator);
    await wait(antes);
    clics.push(+now().toFixed(3));
    anotar(evento, palabra, n);
    await page.mouse.down(); await wait(70); await page.mouse.up();
  }
  async function tecla(combo, etiqueta, { evento, palabra, n } = {}) {
    teclas.push({ t: +now().toFixed(3), label: etiqueta ?? combo.replace('Control', 'Ctrl') });
    await wait(250);
    anotar(evento, palabra, n);
    await page.keyboard.press(combo);
  }
  async function escribir(locator, texto, delay = 75) {
    await clic(locator);
    await wait(150);
    await page.keyboard.press('Control+a');
    await page.keyboard.type(texto, { delay });
  }
  async function elegir(campo, buscar, opcion) {
    await clic(campo);
    await wait(200);
    if (buscar) await page.keyboard.type(buscar, { delay: 60 });
    await wait(600);
    await clic(page.getByRole('option', { name: opcion }).first());
    await wait(300);
  }
  async function scrollMain(dy, ms = 900) {
    await page.evaluate(([dy, ms]) => new Promise((res) => {
      const el = [...document.querySelectorAll('main, [class*="MuiBox-root"]')].find((e) => e.scrollHeight > e.clientHeight + 10 && getComputedStyle(e).overflowY !== 'visible') || document.scrollingElement;
      const y0 = el.scrollTop; const start = performance.now();
      const step = (n) => { const p = Math.min(1, (n - start) / ms); const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; el.scrollTop = y0 + dy * e; if (p < 1) requestAnimationFrame(step); else res(); };
      requestAnimationFrame(step);
    }), [dy, ms]);
  }
  /**
   * Una parte del guion: su marca y sus acciones, que duran al menos lo que dura su frase.
   * `preparar` (opcional) corre ANTES de la marca y queda FUERA del video: una marca `__corte` cierra el tramo
   * anterior, y lo que pasa entre esa y la marca de esta parte no pertenece a ningún tramo. Sirve para no
   * mostrar una pantalla cargando (timing.mjs toma como fin de cada tramo la marca siguiente, sea cual sea).
   */
  let marcaActual = null;
  /**
   * Segundo (de la grabación) en que la voz de la parte actual dice la palabra `palabra` (o varias seguidas:
   * "Control B"). `n` = cuál repetición (0 = la primera). Sin tiempos por palabra en voz.json (motor Azure) se
   * reparte la duración de la frase en proporción a los caracteres.
   */
  function tiempoDePalabra(palabra, { n = 0 } = {}) {
    const id = marcaActual.id;
    const p = voz?.partes?.[id];
    const texto = guion.partes.find((x) => x.id === id).texto;
    let lista = p?.palabras;
    if (!lista) {
      const ws = texto.split(/\s+/).filter(Boolean), total = ws.join(' ').length;
      let pos = 0;
      lista = ws.map((w) => { const t = (pos / total) * (p?.duracion ?? duracionFrase(id)); pos += w.length + 1; return { t, w }; });
    }
    const buscado = palabra.split(/\s+/).map(sinAcentos).filter(Boolean);
    const norm = lista.map((x) => sinAcentos(x.w));
    const hallazgos = [];
    for (let i = 0; i + buscado.length <= norm.length; i++) if (buscado.every((b, j) => norm[i + j] === b)) hallazgos.push(i);
    if (hallazgos[n] === undefined) throw new Error(`La parte "${id}" no tiene la palabra "${palabra}" (repetición ${n}). Palabras: ${lista.map((x) => x.w).join(' ')}`);
    return marcaActual.t + VOZ_DESDE + lista[hallazgos[n]].t;
  }
  // Desfase de lo que acaba de pasar respecto de la palabra (s; + = después de la palabra). Se imprime si pasa de 0.3 s.
  const desfase = (palabra, n, que) => {
    const d = now() - tiempoDePalabra(palabra, { n });
    if (Math.abs(d) > 0.3) console.log(`    ${que} "${palabra}" (${marcaActual.id}): ${d > 0 ? '+' : ''}${d.toFixed(2)}s`);
  };
  /** Espera hasta que la voz diga la palabra (menos `antes` s de anticipación: el ojo ve la acción un pelín antes). */
  async function cuando(palabra, { n = 0, antes = 0.25 } = {}) {
    const objetivo = tiempoDePalabra(palabra, { n }) - antes;
    const falta = objetivo - now();
    if (falta > 0) await wait(falta * 1000);
    else if (falta < -0.4) console.log(`    tarde ${(-falta).toFixed(2)}s para "${palabra}" en ${marcaActual.id}`);
  }
  /**
   * Clic en `locator` que cae cuando la voz dice `palabra`: calcula cuánto tarda el cursor en llegar y sale a tiempo.
   * El clic queda anotado como evento `evento` (por defecto, la propia palabra).
   */
  async function clicEn(locator, palabra, { n = 0, antes = 0.25, evento, ms } = {}) {
    const c = await centro(locator);
    const d = Math.hypot(c.x - mouse.x, c.y - mouse.y);
    const dur = ms ?? (d < 2 ? 0 : Math.min(900, Math.max(320, d * 0.9)));
    const objetivo = tiempoDePalabra(palabra, { n }) - antes - (dur + 120) / 1000;
    const falta = objetivo - now();
    if (falta > 0) await wait(falta * 1000);
    const salida = now();
    // Mismo recorrido que clic(), pero con el centro ya calculado: cada ida y vuelta a Playwright cuesta decenas de ms.
    await moverXY(c.x, c.y, ms);
    await wait(120);
    clics.push(+now().toFixed(3));
    anotar(evento ?? palabra, palabra, n);
    await page.mouse.down(); await wait(70); await page.mouse.up();
    if (process.env.DEBUG_SYNC) console.log(`      [clic ${palabra}] previsto ${((dur + 120) / 1000).toFixed(2)}s, real ${(eventos.at(-1).t - salida).toFixed(2)}s (d=${d.toFixed(0)}px)`);
    desfase(palabra, n, 'clic en');
  }
  /** Lleva el cursor a `locator` de modo que llegue cuando la voz dice `palabra` (sin clic). */
  async function moverEn(locator, palabra, { n = 0, antes = 0.25, ms } = {}) {
    const c = await centro(locator);
    const d = Math.hypot(c.x - mouse.x, c.y - mouse.y);
    const dur = ms ?? (d < 2 ? 0 : Math.min(900, Math.max(320, d * 0.9)));
    const objetivo = tiempoDePalabra(palabra, { n }) - antes - dur / 1000;
    const falta = objetivo - now();
    if (falta > 0) await wait(falta * 1000);
    await moverXY(c.x, c.y, ms);
    desfase(palabra, n, 'llegó a');
  }
  async function parte(id, acciones, respiro = 0.6, { preparar } = {}) {
    if (preparar) {
      marcas.push({ id: '__corte', t: now() });
      await preparar();
    }
    marcas.push({ id, t: now() });
    marcaActual = { id, t: now() };
    console.log(id.padEnd(11), now().toFixed(1) + 's');
    const minimo = (duracionFrase(id) + respiro) * 1000;
    await Promise.all([acciones({ cuando, clicEn, moverEn }), wait(minimo)]);
    if (prueba) await page.screenshot({ path: path.join(outDir, `${String(marcas.length).padStart(2, '0')}-${id}.png`) });
  }

  let cdp;
  async function empezar() {
    await page.mouse.move(mouse.x, mouse.y);
    if (!prueba) {
      cdp = await ctx.newCDPSession(page);
      cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
        const file = `f${String(frames.length).padStart(5, '0')}.jpg`;
        frames.push({ file, t: metadata.timestamp - t0 });
        fs.writeFileSync(path.join(outDir, 'frames', file), Buffer.from(data, 'base64'));
        await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
      });
    }
    t0 = Date.now() / 1000;
    // Lo que se movió antes de empezar no es de la grabación (sus tiempos van con otro origen): solo queda
    // la posición de partida, en t = 0.
    cursor.length = 0;
    cursor.push({ t: 0, x: Math.round(mouse.x), y: Math.round(mouse.y) });
    if (cdp) await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1, maxWidth: Math.round(VIEW.width * ESCALA), maxHeight: Math.round(VIEW.height * ESCALA) });
    await wait(400);
  }
  async function terminar() {
    const fin = now();
    if (cdp) await cdp.send('Page.stopScreencast');
    fs.writeFileSync(path.join(outDir, 'timeline.json'), JSON.stringify({ viewport: VIEW, escala: ESCALA, duration: fin, frames, marcas, cursor, clics, teclas, eventos }, null, 1));
    console.log('fin', fin.toFixed(1) + 's', 'frames:', frames.length);
    await browser.close();
  }

  return { browser, ctx, page, FRONT, wait, mover, moverXY, clic, clicEn, moverEn, cuando, evento: anotar, tecla, escribir, elegir, scrollMain, parte, empezar, terminar };
}
