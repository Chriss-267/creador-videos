import React from 'react';
import {
  AbsoluteFill, Audio, Easing, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig,
} from 'remotion';
import { FONT } from './theme';
import rec from './data/anuncio-negocios/rec.json';
import cajasData from './data/anuncio-negocios/cajas.json';

/**
 * Anuncio de 18 s para Meta: "De tocar a sellado" (guion 1 · Negocios).
 * La grabación real (scripts/grabar-anuncio.mjs, 1280×800 CSS a 2x) se corta en tramos y se muestra en tarjetas
 * que recortan la parte que importa de la pantalla. El dedo y la onda de cada toque se dibujan aquí, con las
 * posiciones y los clics que registró el grabador.
 *
 *   0–2   catálogo: tocar un producto → entra al carrito           «Tocás el producto.»
 *   2–5   dos toques más, el total sube                            «El total se arma solo.»
 *   5–8   Factura → Cobrar → Venta cobrada
 *   8–13  el DTE con número de control, código y sello            «Sellado por Hacienda.»
 *   13–16 Descargar PDF → el PDF con QR, código y sello            «Y le llega a tu cliente.»
 *   16–18 cierre navy: logo + «Greener · 7011-2835»
 */
export type Formato = '9x16' | '4x5' | '1x1';
export const TAMANOS: Record<Formato, { w: number; h: number }> = {
  '9x16': { w: 1080, h: 1920 },
  '4x5': { w: 1080, h: 1350 },
  '1x1': { w: 1080, h: 1080 },
};
export const FPS = 30;
export const DURACION = 18;

const NAVY = '#0E1B30';
const NAVY2 = '#16284A';
const LIMA = '#8BC94B';
const VIDEO = 'rec/anuncio-negocios.mp4';
const ESCALA_REC = 2; // la grabación está a 2x: 1 px CSS = 2 px de video
const VIEW = { w: 1280, h: 800 };

type Rect = { x: number; y: number; w: number; h: number };
const cajas = cajasData.cajas as Record<string, Rect>;
const marca = (id: string) => {
  const m = rec.marcas.find((x) => x.id === id);
  if (!m) throw new Error(`Falta la marca ${id}`);
  return m.t;
};
// Clics en orden: pupusa, capuchino, concha, Factura, Cobrar, Cobrar (diálogo), Descargar PDF.
// La pantalla reacciona ~0.55 s después del clic registrado (latencia de la app + de la captura a 2x): la onda y
// el "apretón" del dedo se dibujan cuando la pantalla responde, y los cortes se miden desde ahí.
const LATENCIA = 0.55;
const C = rec.clics.map((c) => c + LATENCIA);

// ───────────────────────── Tramos (salida → grabación) ─────────────────────────
type Escena = 'toques' | 'factura' | 'dialogo' | 'cobrada' | 'doc' | 'pdfBtn';
interface Tramo { escena: Escena; desde: number; hasta: number; src0: number; src1: number; dedo: boolean }
const TRAMOS: Tramo[] = [
  { escena: 'toques', desde: 0, hasta: 2, src0: C[0] - 0.1, src1: C[1] - 0.32, dedo: true },
  { escena: 'toques', desde: 2, hasta: 5, src0: C[1] - 0.32, src1: Math.max(marca('factura') + 0.05, C[2] + 0.9), dedo: true },
  { escena: 'factura', desde: 5, hasta: 5.8, src0: C[3] - 0.4, src1: C[3] + 0.4, dedo: true },
  { escena: 'factura', desde: 5.8, hasta: 6.15, src0: C[4] - 0.3, src1: C[4] + 0.08, dedo: true },
  { escena: 'dialogo', desde: 6.15, hasta: 7.3, src0: C[5] - 0.85, src1: C[5] + 0.35, dedo: true },
  { escena: 'cobrada', desde: 7.3, hasta: 8, src0: marca('cobrada'), src1: marca('cobrada') + 0.8, dedo: false },
  { escena: 'doc', desde: 8, hasta: 13, src0: marca('sellado') + 0.1, src1: marca('pdf') - 0.1, dedo: false },
  { escena: 'pdfBtn', desde: 13, hasta: 14.1, src0: C[6] - 0.7, src1: C[6] + 0.45, dedo: true },
];
// Momento de la salida en que llega el PDF y el del cierre.
const PDF_DESDE = 13.85;
const CIERRE = 16;

// ───────────────────────── Recortes de la pantalla (px CSS) ─────────────────────────
const t0 = cajas.tile0;
const GRID = (filas: number): Rect => ({ x: t0.x - 7, y: t0.y - 7, w: 3 * 133 + 2 * 10 + 14, h: filas });
const LINEAS: Rect = { x: 66, y: 100, w: 589, h: 250 };
const TOTAL: Rect = { x: cajas.total.x - 7, y: cajas.total.y - 7, w: cajas.total.w + 14, h: cajas.total.h + 14 };
const FACTURA: Rect = { x: 66, y: 470, w: 344, h: 330 };
const DIALOGO: Rect = { x: 430, y: cajas.dialogo.y, w: cajas.dialogo.x + cajas.dialogo.w - 430, h: cajas.dialogo.h };
const COBRADA: Rect = { x: cajas.cobrada.x - 8, y: cajas.cobrada.y - 8, w: cajas.cobrada.w + 16, h: cajas.cobrada.h + 16 };
const TITULO: Rect = { x: cajas.titulo.x - 10, y: cajas.titulo.y - 10, w: cajas.titulo.w + 20, h: cajas.titulo.h + 20 };
const CAMPOS: Rect = { x: cajas.codigo.x - 12, y: cajas.codigo.y - 12, w: VIEW.w - 30 - (cajas.codigo.x - 12), h: cajas.estado.y + 70 - (cajas.codigo.y - 12) };
const SELLADO: Rect = { x: cajas.portal.x - 18, y: cajas.selladoTit.y - 24, w: 480, h: cajas.portal.y + cajas.portal.h + 16 - (cajas.selladoTit.y - 24) };
const PDF_BTN: Rect = { x: cajas.pdfBtn.x - 22, y: cajas.pdfBtn.y - 22, w: 430, h: cajas.titulo.y + cajas.titulo.h + 14 - (cajas.pdfBtn.y - 22) };

// El PDF (scripts/pdf-a-png.mjs → public/anuncio/factura.png, 2200×2848): la hoja y el recuadro del DTE.
const PDF_IMG = { w: 2200, h: 2848 };
const PDF_HOJA: Rect = { x: 30, y: 10, w: 2140, h: 1680 };
const PDF_DTE: Rect = { x: 985, y: 92, w: 1120, h: 352 };

// ───────────────────────── Disposición por formato ─────────────────────────
interface Disp {
  texto: { y: number; size: number; ancho: number };
  zonaY: number;           // dónde empiezan las tarjetas
  ancho: number;           // ancho de las tarjetas
  filasGrid: number;       // alto (px CSS) del recorte de la rejilla
  gap: number;
  radio: number;
}
const DISP: Record<Formato, Disp> = {
  '9x16': { texto: { y: 205, size: 92, ancho: 980 }, zonaY: 360, ancho: 1000, filasGrid: 360, gap: 30, radio: 34 },
  '4x5': { texto: { y: 128, size: 76, ancho: 1000 }, zonaY: 245, ancho: 780, filasGrid: 290, gap: 22, radio: 28 },
  '1x1': { texto: { y: 92, size: 62, ancho: 1000 }, zonaY: 178, ancho: 660, filasGrid: 290, gap: 18, radio: 24 },
};

// ───────────────────────── Utilidades ─────────────────────────
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
/** Posición del cursor (px CSS) en un instante de la grabación. */
function cursorEn(t: number): { x: number; y: number } {
  const c = rec.cursor;
  if (t <= c[0].t) return c[0];
  for (let i = 1; i < c.length; i++) {
    if (c[i].t >= t) {
      const a = c[i - 1], b = c[i];
      const p = (t - a.t) / Math.max(1e-6, b.t - a.t);
      return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p };
    }
  }
  return c[c.length - 1];
}

/** Contexto de un tramo: en qué instante de la grabación va cada cuadro de la salida. */
interface Ctx { src0: number; rate: number; dedo: boolean; desde: number }
const srcEn = (ctx: Ctx, frame: number) => ctx.src0 + (frame / FPS) * ctx.rate;

/** Una tarjeta que muestra el recorte `r` (px CSS) de la grabación, escalado a `ancho` px. */
const Recorte: React.FC<{ ctx: Ctx; r: Rect; ancho: number; style?: React.CSSProperties; radio?: number; sombra?: boolean; dedo?: boolean }> = ({ ctx, r, ancho, style, radio = 0, sombra = true, dedo = true }) => {
  const frame = useCurrentFrame();
  const k = ancho / r.w;
  const alto = r.h * k;
  const t = srcEn(ctx, frame);
  const cur = cursorEn(t);
  // Clics de este tramo (en la grabación) que ya pasaron: su onda dura 0.45 s de salida.
  const ondas = C.filter((c) => c <= t && (t - c) / ctx.rate < 0.45);
  const presionando = C.some((c) => Math.abs(t - c) / ctx.rate < 0.09);
  const dx = (cur.x - r.x) * k, dy = (cur.y - r.y) * k;
  const verDedo = ctx.dedo && dedo && dx > -40 && dy > -40 && dx < ancho + 40 && dy < alto + 40;
  return (
    <div style={{
      position: 'relative', width: ancho, height: alto, overflow: 'hidden', borderRadius: radio, background: '#fff',
      boxShadow: sombra ? '0 28px 70px rgba(0,0,0,.42), 0 0 0 1px rgba(255,255,255,.06)' : undefined, ...style,
    }}>
      <OffthreadVideo
        src={staticFile(VIDEO)} muted
        trimBefore={Math.round(ctx.src0 * FPS)} playbackRate={ctx.rate}
        style={{ position: 'absolute', left: -r.x * k, top: -r.y * k, width: VIEW.w * k, height: VIEW.h * k, maxWidth: 'none' }}
      />
      {ctx.dedo && dedo && ondas.map((c) => {
        const p = (t - c) / ctx.rate / 0.45;
        const o = cursorEn(c);
        return (
          <div key={c} style={{
            position: 'absolute', left: (o.x - r.x) * k, top: (o.y - r.y) * k, width: 120, height: 120, marginLeft: -60, marginTop: -60,
            borderRadius: '50%', border: `${6 * (1 - p) + 2}px solid ${LIMA}`, opacity: 1 - p,
            transform: `scale(${0.35 + p * 0.9})`,
          }} />
        );
      })}
      {verDedo && (
        <div style={{
          position: 'absolute', left: dx, top: dy, width: 74, height: 74, marginLeft: -37, marginTop: -37, borderRadius: '50%',
          background: 'radial-gradient(circle at 38% 32%, rgba(255,255,255,.75), rgba(255,255,255,.28) 70%)',
          border: '3px solid rgba(255,255,255,.95)', boxShadow: '0 8px 22px rgba(14,27,48,.35), inset 0 0 0 2px rgba(14,27,48,.12)',
          transform: `scale(${presionando ? 0.82 : 1})`,
        }} />
      )}
    </div>
  );
};

/** Entrada de una tarjeta: sube y aparece con resorte. */
const Entra: React.FC<{ delay?: number; children: React.ReactNode; desde?: number; style?: React.CSSProperties }> = ({ delay = 0, children, desde = 40, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // Sin retraso = la tarjeta del corte: visible desde el primer cuadro (un anuncio no puede tener cuadros vacíos),
  // solo se asienta con un pequeño "pop". Con retraso, entra subiendo.
  if (delay <= 0) {
    const s = spring({ frame: frame - delay, fps, config: { damping: 14, stiffness: 260, mass: 0.6 } });
    return <div style={{ transform: `scale(${0.955 + 0.045 * s})`, ...style }}>{children}</div>;
  }
  const s = spring({ frame: frame - delay, fps, config: { damping: 18, stiffness: 170, mass: 0.7 } });
  return <div style={{ opacity: Math.min(1, s * 1.4), transform: `translateY(${(1 - s) * desde}px) scale(${0.94 + 0.06 * s})`, ...style }}>{children}</div>;
};

// ───────────────────────── Texto de arriba ─────────────────────────
const Titular: React.FC<{ texto: string; resaltar: string; d: Disp; dur: number; inmediato?: boolean }> = ({ texto, resaltar, d, dur, inmediato }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palabras = texto.split(' ');
  return (
    <div style={{
      position: 'absolute', left: (1080 - d.texto.ancho) / 2, width: d.texto.ancho, top: d.texto.y, transform: 'translateY(-50%)',
      textAlign: 'center', fontFamily: FONT, fontWeight: 700, fontSize: d.texto.size, lineHeight: 1.06, color: '#fff',
      letterSpacing: -1, textShadow: '0 4px 24px rgba(0,0,0,.25)',
    }}>
      {palabras.map((p, i) => {
        // El primero (segundo 0) ya está escrito: los primeros cuadros deciden si lo ven.
        const s = inmediato ? 1 : spring({ frame: frame + 2 - i * 2, fps, config: { damping: 14, stiffness: 220, mass: 0.6 } });
        const limpio = p.replace(/[.,]/g, '');
        return (
          <span key={i} style={{
            display: 'inline-block', marginRight: '0.24em', color: limpio === resaltar ? LIMA : '#fff',
            transform: `translateY(${(1 - s) * 30}px)`, opacity: Math.min(1, s * 1.6),
          }}>{p}</span>
        );
      })}
    </div>
  );
};

// ───────────────────────── Escenas ─────────────────────────
const Toques: React.FC<{ ctx: Ctx; d: Disp }> = ({ ctx, d }) => {
  const grid = GRID(d.filasGrid);
  const k = d.ancho / LINEAS.w;
  const left = (1080 - d.ancho) / 2;
  return (
    <div style={{ position: 'absolute', left, top: d.zonaY }}>
      <Recorte ctx={ctx} r={grid} ancho={d.ancho} radio={d.radio} />
      {/* Carrito: las líneas y, debajo, el total (los dos de la misma pantalla, a la misma escala). */}
      <div style={{ marginTop: d.gap, width: d.ancho, borderRadius: d.radio, overflow: 'hidden', background: '#fff', boxShadow: '0 28px 70px rgba(0,0,0,.42)' }}>
        <Recorte ctx={ctx} r={LINEAS} ancho={d.ancho} sombra={false} dedo={false} />
        <div style={{ padding: `${6 * k}px 0 ${8 * k}px 0` }}>
          <Recorte ctx={ctx} r={TOTAL} ancho={TOTAL.w * k} sombra={false} dedo={false} />
        </div>
      </div>
    </div>
  );
};

/** Una tarjeta centrada en la zona de abajo del texto (o en todo el cuadro si no hay texto). */
const Centrada: React.FC<{ alto: number; d: Disp; centroY?: number; children: React.ReactNode; ancho: number }> = ({ alto, d, centroY, children, ancho }) => {
  const { height } = useVideoConfig();
  const cy = centroY === -1 ? height / 2 : centroY ?? (d.zonaY + height) / 2;
  return <div style={{ position: 'absolute', left: (1080 - ancho) / 2, top: cy - alto / 2 }}>{children}</div>;
};

const Doc: React.FC<{ ctx: Ctx; d: Disp }> = ({ ctx, d }) => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const a = d.ancho;
  const h1 = a * TITULO.h / TITULO.w, h2 = a * CAMPOS.h / CAMPOS.w, h3Ancho = a, h3 = h3Ancho * SELLADO.h / SELLADO.w;
  const total = h1 + h2 + h3 + 2 * d.gap;
  const top = Math.max(d.zonaY + 10, (d.zonaY + height) / 2 - total / 2);
  const zoom = interpolate(frame, [0, 5 * fps], [1, 1.035], clamp);
  // El recuadro verde "Sellado por Hacienda" se marca con un anillo lima cuando entra.
  const anillo = spring({ frame: frame - 0.75 * fps, fps, config: { damping: 12, stiffness: 120 } });
  return (
    <div style={{ position: 'absolute', left: (1080 - a) / 2, top, transform: `scale(${zoom})`, transformOrigin: '50% 60%' }}>
      <Entra delay={0}><Recorte ctx={ctx} r={TITULO} ancho={a} radio={d.radio * 0.6} /></Entra>
      <Entra delay={0} style={{ marginTop: d.gap }}><Recorte ctx={ctx} r={CAMPOS} ancho={a} radio={d.radio} /></Entra>
      <Entra delay={7} style={{ marginTop: d.gap }}>
        <div style={{ borderRadius: d.radio, boxShadow: `0 0 0 ${anillo * 6}px ${LIMA}, 0 0 ${anillo * 60}px rgba(139,201,75,.55)` }}>
          <Recorte ctx={ctx} r={SELLADO} ancho={h3Ancho} radio={d.radio} />
        </div>
      </Entra>
    </div>
  );
};

const Pdf: React.FC<{ d: Disp }> = ({ d }) => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const a = Math.min(1040, d.ancho + 40);
  const k = a / PDF_HOJA.w;
  const alto = PDF_HOJA.h * k;
  const sube = spring({ frame, fps, config: { damping: 18, stiffness: 120, mass: 0.8 } });
  // La hoja arriba (debajo del texto) y la lupa sobre su mitad de abajo: llena el cuadro y se lee grande.
  const top = d.zonaY + 30;
  // La lupa sobre el recuadro del DTE: QR, código de generación y sello.
  const lupa = spring({ frame: frame - 0.55 * fps, fps, config: { damping: 15, stiffness: 140, mass: 0.7 } });
  const la = Math.min(1060, a + 30);
  const lk = la / PDF_DTE.w;
  return (
    <>
      <div style={{
        position: 'absolute', left: (1080 - a) / 2, top: top + (1 - sube) * (height - top + 40), width: a, height: alto, overflow: 'hidden',
        borderRadius: 10, background: '#fff', boxShadow: '0 30px 80px rgba(0,0,0,.5)',
      }}>
        <Img src={staticFile('anuncio/factura.png')} style={{ position: 'absolute', left: -PDF_HOJA.x * k, top: -PDF_HOJA.y * k, width: PDF_IMG.w * k, maxWidth: 'none' }} />
      </div>
      <div style={{
        position: 'absolute', left: (1080 - la) / 2, top: top + alto * 0.58, width: la, height: PDF_DTE.h * lk, overflow: 'hidden',
        borderRadius: 18, background: '#fff', border: `5px solid ${LIMA}`, boxShadow: '0 30px 80px rgba(0,0,0,.55)',
        opacity: Math.min(1, lupa * 1.5), transform: `scale(${0.85 + 0.15 * lupa})`,
      }}>
        <Img src={staticFile('anuncio/factura.png')} style={{ position: 'absolute', left: -PDF_DTE.x * lk, top: -PDF_DTE.y * lk, width: PDF_IMG.w * lk, maxWidth: 'none' }} />
      </div>
    </>
  );
};

const Cierre: React.FC<{ formato: Formato }> = ({ formato }) => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  // Empieza 4 cuadros antes del segundo 16: el navy sube y tapa el PDF; el logo ya está entrando en el 16.
  const fondo = interpolate(frame, [0, 5], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const s = spring({ frame: frame + 1, fps, config: { damping: 12, stiffness: 120, mass: 0.7 } });
  const t = spring({ frame: frame - 10, fps, config: { damping: 16, stiffness: 150 } });
  const logo = formato === '1x1' ? 260 : 330;
  const size = formato === '1x1' ? 78 : 88;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 42%, ${NAVY2} 0%, ${NAVY} 70%)`, alignItems: 'center', justifyContent: 'center', clipPath: `inset(${(1 - fondo) * 100}% 0 0 0)` }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: height * 0.035 }}>
        <Img src={staticFile('anuncio/logo-mark.svg')} style={{ width: logo, transform: `scale(${s})`, opacity: Math.min(1, s * 1.5) }} />
        <div style={{
          fontFamily: FONT, fontWeight: 700, fontSize: size, color: '#fff', letterSpacing: -0.5,
          opacity: Math.min(1, t * 1.4), transform: `translateY(${(1 - t) * 26}px)`,
        }}>
          Greener <span style={{ color: LIMA }}>·</span> <span style={{ color: LIMA }}>7011-2835</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ───────────────────────── Composición ─────────────────────────
const TEXTOS: { desde: number; hasta: number; texto: string; resaltar: string }[] = [
  { desde: 0, hasta: 2, texto: 'Tocás el producto.', resaltar: 'producto' },
  { desde: 2, hasta: 5, texto: 'El total se arma solo.', resaltar: 'solo' },
  { desde: 8, hasta: 13, texto: 'Sellado por Hacienda.', resaltar: 'Hacienda' },
  { desde: 13, hasta: 16, texto: 'Y le llega a tu cliente.', resaltar: 'cliente' },
];

export const Anuncio: React.FC<{ formato: Formato }> = ({ formato }) => {
  const d = DISP[formato];
  const f = (s: number) => Math.round(s * FPS);
  const ctxDe = (t: Tramo): Ctx => {
    const tb = Math.round(t.src0 * FPS) / FPS;
    return { src0: tb, rate: (t.src1 - tb) / (t.hasta - t.desde), dedo: t.dedo, desde: t.desde };
  };
  const clicsSalida = TRAMOS.flatMap((t) => {
    const ctx = ctxDe(t);
    return C.filter((c) => c >= ctx.src0 && c < t.src1).map((c) => t.desde + (c - ctx.src0) / ctx.rate);
  });
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 30%, ${NAVY2} 0%, ${NAVY} 65%)`, fontFamily: FONT }}>
      {TRAMOS.map((t, i) => {
        const ctx = ctxDe(t);
        const dur = f(t.hasta) - f(t.desde);
        const ancho = formato === '9x16' ? 1020 : formato === '4x5' ? 900 : 760;
        let cont: React.ReactNode = null;
        if (t.escena === 'toques') cont = <Toques ctx={ctx} d={d} />;
        else if (t.escena === 'factura') cont = <Centrada d={d} ancho={ancho} alto={ancho * FACTURA.h / FACTURA.w} centroY={-1}><Entra delay={i === 2 ? 0 : -30}><Recorte ctx={ctx} r={FACTURA} ancho={ancho} radio={d.radio} /></Entra></Centrada>;
        else if (t.escena === 'dialogo') cont = <Centrada d={d} ancho={ancho} alto={ancho * DIALOGO.h / DIALOGO.w} centroY={-1}><Entra><Recorte ctx={ctx} r={DIALOGO} ancho={ancho} radio={d.radio} /></Entra></Centrada>;
        else if (t.escena === 'cobrada') cont = <Centrada d={d} ancho={ancho} alto={ancho * COBRADA.h / COBRADA.w} centroY={-1}><Entra><Recorte ctx={ctx} r={COBRADA} ancho={ancho} radio={d.radio} /></Entra></Centrada>;
        else if (t.escena === 'doc') cont = <Doc ctx={ctx} d={d} />;
        else if (t.escena === 'pdfBtn') {
          const a = Math.min(1000, d.ancho);
          cont = <Centrada d={d} ancho={a} alto={a * PDF_BTN.h / PDF_BTN.w}><Entra><Recorte ctx={ctx} r={PDF_BTN} ancho={a} radio={d.radio} /></Entra></Centrada>;
        }
        return <Sequence key={i} from={f(t.desde)} durationInFrames={dur} layout="none">{cont}</Sequence>;
      })}
      <Sequence from={f(PDF_DESDE)} durationInFrames={f(CIERRE) - f(PDF_DESDE)} layout="none"><Pdf d={d} /></Sequence>
      {TEXTOS.map((x) => (
        <Sequence key={x.texto} from={f(x.desde)} durationInFrames={f(x.hasta) - f(x.desde)} layout="none">
          <Titular texto={x.texto} resaltar={x.resaltar} d={d} dur={x.hasta - x.desde} inmediato={x.desde === 0} />
        </Sequence>
      ))}
      <Sequence from={f(CIERRE) - 4}><Cierre formato={formato} /></Sequence>

      {/* ── Audio ── */}
      <Audio src={staticFile('music/solucion-driving-ambition.mp3')}
        volume={(fr) => interpolate(fr, [0, 6, f(DURACION) - 18, f(DURACION)], [0.0, 0.42, 0.42, 0], clamp)} />
      {clicsSalida.map((t) => (
        <Sequence key={t} from={Math.max(0, f(t) - 1)} layout="none"><Audio src={staticFile('sfx/tap.mp3')} volume={0.55} /></Sequence>
      ))}
      {[5, 8, 13, CIERRE].map((t) => (
        <Sequence key={t} from={f(t) - 3} layout="none"><Audio src={staticFile('sfx/whoosh2.mp3')} volume={0.22} /></Sequence>
      ))}
      <Sequence from={f(7.3)} layout="none"><Audio src={staticFile('sfx/pop.mp3')} volume={0.4} /></Sequence>
      <Sequence from={f(8.8)} layout="none"><Audio src={staticFile('sfx/exito.mp3')} volume={0.4} /></Sequence>
      <Sequence from={f(PDF_DESDE + 0.5)} layout="none"><Audio src={staticFile('sfx/brillo.mp3')} volume={0.3} /></Sequence>
    </AbsoluteFill>
  );
};
