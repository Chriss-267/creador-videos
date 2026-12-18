import React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { C, FONT } from '../theme';

/**
 * Piezas de los videos de CAMPAÑA (anuncios para redes): el gancho del inicio, el cierre con la llamada a la
 * acción y los subtítulos grabados en la imagen —en redes la mayoría ve los videos sin sonido—.
 * Funcionan en horizontal (1920×1080) y en vertical (1080×1920): miden todo contra el lado corto.
 */

export interface Gancho {
  /** La pregunta, en renglones. */
  pregunta: string[];
  /** Lo que se "tacha": el problema del público (Excel, carpetas, correos…). */
  tachar: string[];
  /** La respuesta, al final, con el logo. */
  remate: string;
  /** Segundo en que la voz pasa de la pregunta a la respuesta. */
  remateDesde: number;
}

export interface Cta {
  titulo: string;
  detalle: string;
}

export interface Cue {
  desde: number;
  hasta: number;
  texto: string;
}

const useLado = () => {
  const { width, height } = useVideoConfig();
  return { u: Math.min(width, height) / 1080, vertical: height > width };
};

const LogoGreener: React.FC<{ size: number; delay?: number }> = ({ size, delay = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - delay, fps, config: { damping: 12, stiffness: 110, mass: 0.8 } });
  return (
    <Img src={staticFile('img/greener-logo.png')}
      style={{ width: size, transform: `scale(${s}) rotate(${(1 - s) * -25}deg)`, opacity: Math.min(1, s * 1.5) }} />
  );
};

/** Íconos dibujados (sin imágenes externas) para lo que se tacha: hoja de cálculo, carpeta, correo. */
const Icono: React.FC<{ tipo: string; size: number }> = ({ tipo, size }) => {
  const t = tipo.toLowerCase();
  if (t.includes('excel') || t.includes('hoja')) {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64">
        <rect x="8" y="6" width="48" height="52" rx="6" fill="#1D6F42" />
        <rect x="16" y="16" width="32" height="34" rx="2" fill="#fff" />
        {[0, 1, 2, 3].map((i) => <rect key={i} x="16" y={16 + i * 8.5} width="32" height="1.6" fill="#1D6F42" opacity={0.5} />)}
        <rect x="31" y="16" width="1.6" height="34" fill="#1D6F42" opacity={0.5} />
      </svg>
    );
  }
  if (t.includes('carpeta') || t.includes('papel')) {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64">
        <path d="M6 18a5 5 0 0 1 5-5h14l6 6h22a5 5 0 0 1 5 5v26a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5z" fill="#E8A33D" />
        <path d="M6 26h52v24a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5z" fill="#F4B942" />
      </svg>
    );
  }
  if (t.includes('correo') || t.includes('mail')) {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64">
        <rect x="6" y="14" width="52" height="36" rx="6" fill="#3B82F6" />
        <path d="M8 18l24 18 24-18" fill="none" stroke="#fff" strokeWidth="4" strokeLinejoin="round" />
      </svg>
    );
  }
  if (t.includes('rechazo')) {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64">
        <path d="M14 6h26l12 12v38a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z" fill="#CBD5E1" />
        <circle cx="44" cy="46" r="14" fill="#EF4444" />
        <path d="M38 40l12 12M50 40L38 52" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
      </svg>
    );
  }
  if (t.includes('fila') || t.includes('espera')) {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64">
        <circle cx="32" cy="32" r="26" fill="#F59E0B" />
        <circle cx="32" cy="32" r="20" fill="#fff" />
        <path d="M32 18v15l10 6" stroke="#B45309" strokeWidth="4" strokeLinecap="round" fill="none" />
      </svg>
    );
  }
  // Genérico: documento.
  return (
    <svg width={size} height={size} viewBox="0 0 64 64">
      <path d="M14 6h26l12 12v38a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z" fill="#94A3B8" />
      <path d="M40 6v12h12" fill="#CBD5E1" />
    </svg>
  );
};

/**
 * EL GANCHO: la pregunta sobre fondo oscuro, palabra por palabra; lo que se tacha aparece y se cruza en rojo;
 * y al llegar la respuesta, un barrido a claro con el logo. Es lo que decide si alguien sigue mirando.
 */
export const IntroCampana: React.FC<{ dur: number; gancho: Gancho }> = ({ dur, gancho }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { u, vertical } = useLado();
  const t = frame / fps;
  const R = gancho.remateDesde;

  const palabras = gancho.pregunta.join(' \n ').split(' ');
  const finPregunta = R - 2.3;
  const barrido = interpolate(t, [R - 0.35, R + 0.25], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic) });
  const salida = interpolate(t, [dur - 0.45, dur], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  return (
    <AbsoluteFill style={{ fontFamily: FONT, opacity: 1 - salida }}>
      {/* Fondo oscuro con un brillo verde que respira */}
      <AbsoluteFill style={{ background: `radial-gradient(circle at ${50 + Math.sin(t * 0.8) * 8}% 35%, #1F4D2B 0%, ${C.tinta} 60%, #0B130E 100%)` }} />

      {/* La pregunta */}
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', padding: `0 ${90 * u}px`, transform: `translateY(${vertical ? -260 * u : -120 * u}px)` }}>
        <div style={{ textAlign: 'center', color: '#fff', fontWeight: 700, fontSize: (vertical ? 78 : 76) * u, lineHeight: 1.18, maxWidth: (vertical ? 980 : 1600) * u }}>
          {palabras.map((p, i) => {
            if (p === '\n') return <br key={i} />;
            const aparece = 0.35 + (i / palabras.length) * Math.max(1.2, finPregunta - 0.35);
            const k = interpolate(t, [aparece, aparece + 0.22], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
            return (
              <span key={i} style={{ display: 'inline-block', opacity: k, transform: `translateY(${(1 - k) * 18}px)`, marginRight: 18 * u }}>{p}</span>
            );
          })}
        </div>
      </AbsoluteFill>

      {/* Lo que se tacha */}
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', transform: `translateY(${vertical ? 230 * u : 190 * u}px)` }}>
        <div style={{ display: 'flex', gap: 44 * u, flexDirection: vertical ? 'column' : 'row', alignItems: 'center' }}>
          {gancho.tachar.map((item, i) => {
            const entra = spring({ frame: frame - Math.round((finPregunta - 0.8 + i * 0.35) * fps), fps, config: { damping: 13, stiffness: 140 } });
            const cruz = interpolate(t, [finPregunta + 0.7 + i * 0.22, finPregunta + 1.0 + i * 0.22], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
            return (
              <div key={item} style={{
                position: 'relative', display: 'flex', alignItems: 'center', gap: 18 * u, padding: `${18 * u}px ${30 * u}px`,
                background: 'rgba(255,255,255,0.08)', border: '2px solid rgba(255,255,255,0.18)', borderRadius: 22 * u,
                transform: `scale(${0.6 + entra * 0.4})`, opacity: entra * (1 - cruz * 0.35),
              }}>
                <Icono tipo={item} size={70 * u} />
                <span style={{ color: '#fff', fontSize: 48 * u, fontWeight: 600 }}>{item}</span>
                <svg style={{ position: 'absolute', inset: 0 }} width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
                  <line x1="4" y1="84" x2={4 + 92 * cruz} y2={84 - 68 * cruz} stroke="#EF4444" strokeWidth="7" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                </svg>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>

      {/* Barrido a claro + logo + respuesta */}
      <AbsoluteFill style={{ clipPath: `circle(${barrido * 150}% at 50% 50%)`, background: `radial-gradient(circle at 50% 42%, #ffffff 0%, ${C.papel} 60%, #E6EFDF 100%)` }}>
        <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', flexDirection: 'column', gap: 30 * u }}>
          {barrido > 0 && <LogoGreener size={(vertical ? 300 : 230) * u} delay={Math.round(R * fps)} />}
          <div style={{
            color: C.tinta, fontWeight: 700, fontSize: (vertical ? 84 : 80) * u, textAlign: 'center', lineHeight: 1.12, maxWidth: (vertical ? 960 : 1500) * u,
            opacity: interpolate(t, [R + 0.2, R + 0.6], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
          }}>
            {gancho.remate.split('|').map((linea, i) => (
              <div key={i} style={{ color: i === 0 ? C.tinta : C.verdeOsc }}>{linea}</div>
            ))}
          </div>
        </AbsoluteFill>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/**
 * Ícono de WhatsApp: el trazo del de Material Icons (`@mui/icons-material/WhatsApp`, MIT), el mismo que usa el
 * front de Greener. Va blanco sobre el botón verde, como el logo oficial.
 */
const IconoWhatsApp: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 24 24">
    <path fill="#fff" d="M16.75 13.96c.25.13.41.2.46.3.06.11.04.61-.21 1.18-.2.56-1.24 1.1-1.7 1.12-.46.02-.47.36-2.96-.73-2.49-1.09-3.99-3.75-4.11-3.92-.12-.17-.96-1.38-.92-2.61.05-1.22.69-1.8.95-2.04.24-.26.51-.29.68-.26h.47c.15 0 .36-.06.55.45l.69 1.87c.06.13.1.28.01.44l-.27.41-.39.42c-.12.12-.26.25-.12.5.12.26.62 1.09 1.32 1.78.91.88 1.71 1.17 1.95 1.3.24.14.39.12.54-.04l.81-.94c.19-.25.35-.19.58-.11l1.67.88M12 2a10 10 0 0 1 10 10 10 10 0 0 1-10 10c-1.97 0-3.8-.57-5.35-1.55L2 22l1.55-4.65A9.969 9.969 0 0 1 2 12 10 10 0 0 1 12 2m0 2a8 8 0 0 0-8 8c0 1.72.54 3.31 1.46 4.61L4.5 19.5l2.89-.96A7.95 7.95 0 0 0 12 20a8 8 0 0 0 8-8 8 8 0 0 0-8-8z" />
  </svg>
);

/** EL CIERRE: logo, la promesa en una línea y la llamada a la acción con WhatsApp. */
export const OutroCampana: React.FC<{ cta: Cta }> = ({ cta }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { u, vertical } = useLado();
  const entra = interpolate(frame, [0, 0.45 * fps], [0, 1], { extrapolateRight: 'clamp' });
  const boton = spring({ frame: frame - Math.round(0.9 * fps), fps, config: { damping: 11, stiffness: 150 } });
  const pulso = 1 + Math.max(0, Math.sin((frame / fps - 1.6) * 4)) * 0.025;
  return (
    <AbsoluteFill style={{ opacity: entra, fontFamily: FONT }}>
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 40%, #ffffff 0%, ${C.papel} 55%, #E6EFDF 100%)` }} />
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', flexDirection: 'column', gap: 34 * u }}>
        <LogoGreener size={(vertical ? 260 : 190) * u} delay={3} />
        <div style={{ color: C.tinta, fontWeight: 700, fontSize: (vertical ? 76 : 70) * u, textAlign: 'center', maxWidth: 1500 * u, lineHeight: 1.12 }}>
          {cta.titulo}
        </div>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 22 * u, background: '#25D366', color: '#fff', borderRadius: 999,
          padding: `${20 * u}px ${46 * u}px ${20 * u}px ${34 * u}px`, fontSize: (vertical ? 50 : 46) * u, fontWeight: 700,
          boxShadow: '0 14px 40px rgba(37,211,102,0.35)', transform: `scale(${boton * pulso})`, opacity: boton,
        }}>
          <IconoWhatsApp size={64 * u} />
          {cta.detalle}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** SUBTÍTULOS grabados: abajo al centro, en una caja oscura legible sobre cualquier pantalla. */
export const Subtitulos: React.FC<{ cues: Cue[] }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { u, vertical } = useLado();
  const t = frame / fps;
  const cue = cues.find((c) => t >= c.desde && t < c.hasta);
  if (!cue) return null;
  const k = interpolate(t, [cue.desde, cue.desde + 0.12], [0, 1], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: (vertical ? 210 : 64) * u, pointerEvents: 'none' }}>
      <div style={{
        fontFamily: FONT, fontWeight: 600, fontSize: (vertical ? 52 : 44) * u, lineHeight: 1.25, color: '#fff', textAlign: 'center',
        background: 'rgba(15,23,18,0.82)', borderRadius: 16 * u, padding: `${12 * u}px ${26 * u}px`, maxWidth: (vertical ? 960 : 1500) * u,
        opacity: k, boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
      }}>{cue.texto}</div>
    </AbsoluteFill>
  );
};

/**
 * ENCABEZADO del formato vertical: logo y el capítulo en curso en grande, sobre fondo oscuro. En 9:16 el
 * rótulo de la esquina quedaría encima de la pantalla recortada; arriba hay espacio de sobra y se lee en un
 * celular sin sonido.
 */
export const EncabezadoVertical: React.FC<{ capitulos: { desde: number; texto: string }[]; inicio: number }> = ({ capitulos, inicio }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = inicio + frame / fps;
  const actual = [...capitulos].reverse().find((c) => t >= c.desde) ?? capitulos[0];
  const desdeCambio = t - (actual?.desde ?? 0);
  const k = interpolate(desdeCambio, [0, 0.35], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  return (
    <AbsoluteFill style={{ fontFamily: FONT, pointerEvents: 'none' }}>
      <div style={{ position: 'absolute', top: 70, left: 60, right: 60, display: 'flex', alignItems: 'center', gap: 26 }}>
        <Img src={staticFile('img/greener-logo.png')} style={{ width: 92 }} />
        <div style={{ height: 70, width: 6, borderRadius: 3, background: C.verde }} />
        <div style={{ color: '#fff', fontSize: 64, fontWeight: 700, lineHeight: 1.05, opacity: k, transform: `translateY(${(1 - k) * 16}px)` }}>
          {actual?.texto}
        </div>
      </div>
    </AbsoluteFill>
  );
};
