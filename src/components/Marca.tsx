import React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { C, FONT } from '../theme';
import type { ModuloVideo } from '../modulos';

const Fondo: React.FC = () => (
  <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 42%, #ffffff 0%, ${C.papel} 55%, #E6EFDF 100%)` }} />
);

/** Logo de Greener que entra con un resorte y un anillo verde que se dibuja alrededor. */
const Logo: React.FC<{ size: number; delay?: number }> = ({ size, delay = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - delay, fps, config: { damping: 12, stiffness: 110, mass: 0.8 } });
  const anillo = interpolate(frame - delay, [4, 0.9 * fps], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  const r = size * 0.62;
  const L = 2 * Math.PI * r;
  return (
    <div style={{ position: 'relative', width: size * 1.4, height: size * 1.4, display: 'grid', placeItems: 'center' }}>
      <svg width={size * 1.4} height={size * 1.4} style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)' }}>
        <circle cx={size * 0.7} cy={size * 0.7} r={r} fill="none" stroke={C.verde} strokeOpacity={0.25} strokeWidth={6}
          strokeDasharray={L} strokeDashoffset={L * (1 - anillo)} strokeLinecap="round" />
      </svg>
      <Img src={staticFile('img/greener-logo.png')}
        style={{ width: size, transform: `scale(${s}) rotate(${(1 - s) * -25}deg)`, opacity: Math.min(1, s * 1.5) }} />
    </div>
  );
};

const Sube: React.FC<{ delay: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ delay, children, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = interpolate(frame - delay, [0, 0.5 * fps], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  return <div style={{ opacity: p, transform: `translateY(${(1 - p) * 24}px)`, ...style }}>{children}</div>;
};

/** Intro: logo + título del módulo + qué cubre. Al final se agranda y se desvanece hacia la pantalla. */
export const Intro: React.FC<{ dur: number; modulo: ModuloVideo }> = ({ dur, modulo }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const salida = interpolate(frame, [(dur - 0.55) * fps, dur * fps], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic) });
  return (
    <AbsoluteFill style={{ opacity: 1 - salida }}>
      <Fondo />
      <AbsoluteFill style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 56, flexDirection: 'row', transform: `scale(${1 + salida * 0.08})` }}>
        <Logo size={260} delay={3} />
        <div style={{ fontFamily: FONT, color: C.tinta }}>
          <Sube delay={0.75 * fps}>
            <div style={{ fontSize: 34, fontWeight: 600, color: C.verdeOsc, letterSpacing: 1 }}>{modulo.etiqueta ?? 'GREENER · GUÍA RÁPIDA'}</div>
          </Sube>
          <Sube delay={0.95 * fps}>
            {/* En UNA línea: si un título largo se parte en dos, el bloque queda más ancho que el texto y el
                conjunto se ve corrido a la izquierda. El tamaño baja con el largo (≈0.56 em por letra, ancho máx. ~1300 px). */}
            <div style={{ fontSize: Math.min(150, Math.floor(1300 / (modulo.titulo.length * 0.56))), fontWeight: 700, lineHeight: 1, margin: '6px 0 14px', whiteSpace: 'nowrap' }}>{modulo.titulo}</div>
          </Sube>
          <Sube delay={1.2 * fps}>
            <div style={{ fontSize: 38, color: C.gris }}>{modulo.subtitulo}</div>
          </Sube>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Cierre: dónde volver a encontrar esta ayuda dentro de Greener. */
export const Outro: React.FC<{ modulo: ModuloVideo }> = ({ modulo }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const entra = interpolate(frame, [0, 0.45 * fps], [0, 1], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ opacity: entra }}>
      <Fondo />
      <AbsoluteFill style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', fontFamily: FONT, color: C.tinta }}>
        <Logo size={170} delay={4} />
        {modulo.cierre ? (
          <>
            <Sube delay={0.5 * fps}>
              <div style={{ fontSize: 64, fontWeight: 700, marginTop: 12, textAlign: 'center' }}>{modulo.cierre.titulo}</div>
            </Sube>
            <Sube delay={0.75 * fps}>
              <div style={{ fontSize: 38, color: C.gris, marginTop: 14, textAlign: 'center' }}>{modulo.cierre.detalle}</div>
            </Sube>
          </>
        ) : (<>
        <Sube delay={0.5 * fps}>
          <div style={{ fontSize: 64, fontWeight: 700, marginTop: 12 }}>¿Tienes dudas?</div>
        </Sube>
        <Sube delay={0.75 * fps}>
          <div style={{ fontSize: 38, color: C.gris, marginTop: 14, textAlign: 'center' }}>
            Entra a <b style={{ color: C.verdeOsc }}>Documentación</b> y busca <b style={{ color: C.verdeOsc }}>{modulo.titulo}</b>
          </div>
        </Sube>
        <Sube delay={1.0 * fps}>
          <div style={{ fontSize: 30, color: C.gris, marginTop: 18 }}>o presiona el botón <b>?</b> en {modulo.pantalla}</div>
        </Sube>
        </>)}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
