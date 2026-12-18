import React from 'react';
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useVideoConfig } from 'remotion';
import { MODULOS } from './modulos';
import { Pantalla } from './components/Pantalla';
import { Intro, Outro } from './components/Marca';
import { Atajo, Capitulo } from './components/Rotulos';
import { EncabezadoVertical, IntroCampana, OutroCampana, Subtitulos } from './components/Campana';

/**
 * Video de un módulo (`modulo` = id de src/modulos.ts):
 *  intro (logo + sonido) → recorrido grabado con voz, rótulos de capítulo, atajos y clics → cierre.
 * Los de CAMPAÑA cambian la intro por un gancho, el cierre por la llamada a la acción (con voz) y llevan
 * los subtítulos grabados en la imagen. En formato VERTICAL (9:16) la pantalla va recortada al centro, con el
 * capítulo arriba en grande y los subtítulos abajo.
 * Toda la línea de tiempo viene de src/data/<modulo>/timing.json (scripts/timing.mjs).
 */
export const Main: React.FC<{ modulo: string }> = ({ modulo }) => {
  const m = MODULOS.find((x) => x.id === modulo) ?? MODULOS[0];
  const { timing, campana } = m;
  const vertical = m.formato === 'vertical';
  // Ventana de la pantalla en 9:16: todo el ancho, entre el encabezado y los subtítulos.
  const VENTANA = { top: 260, ancho: 1080, alto: 1290, zoom: 0.92 };
  const INTRO = timing.intro.dur;
  const OUTRO_DESDE = timing.outro.desde;
  const { fps } = useVideoConfig();
  const f = (s: number) => Math.round(s * fps);
  const total = timing.total;

  // Música de fondo: presente en intro y cierre, muy baja debajo de la voz. En campaña la intro ya trae voz
  // (el gancho), así que ahí también va baja.
  const enIntro = campana ? 0.1 : 0.22;
  const musica = (frame: number) => {
    const t = frame / fps;
    return interpolate(
      t,
      [0, 0.6, INTRO - 0.6, INTRO + 0.6, OUTRO_DESDE - 0.4, OUTRO_DESDE + 0.6, total - 1.6, total],
      [0, enIntro, enIntro, 0.045, 0.045, campana ? 0.12 : 0.2, campana ? 0.12 : 0.2, 0],
      { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
    );
  };

  return (
    <AbsoluteFill style={{ backgroundColor: '#fff' }}>
      {vertical ? (
        <Sequence from={f(INTRO)} durationInFrames={f(OUTRO_DESDE - INTRO) + f(0.5)}>
          <AbsoluteFill style={{ background: 'radial-gradient(circle at 50% 0%, #1F4D2B 0%, #14201A 55%, #0B130E 100%)' }} />
          <div style={{ position: 'absolute', top: VENTANA.top, left: 0, width: VENTANA.ancho, height: VENTANA.alto, overflow: 'hidden' }}>
            <Pantalla modulo={m} ventana={VENTANA} />
          </div>
          <EncabezadoVertical inicio={INTRO}
            capitulos={timing.segmentos.filter((s) => s.capitulo).map((s) => ({ desde: s.desde, texto: s.capitulo as string }))} />
        </Sequence>
      ) : (
        <Sequence from={f(INTRO)} durationInFrames={f(OUTRO_DESDE - INTRO) + f(0.5)}>
          <Pantalla modulo={m} />
        </Sequence>
      )}

      {!vertical && timing.segmentos.filter((s) => s.capitulo).map((s) => (
        <Sequence key={s.id} from={f(s.desde + 0.35)} durationInFrames={f(3.2)}>
          <Capitulo texto={s.capitulo as string} dur={3.2} arriba={!!campana} />
        </Sequence>
      ))}

      {!vertical && timing.teclas.map((k) => (
        <Sequence key={`${k.t}-${k.label}`} from={f(k.t)} durationInFrames={f(1.7)}>
          <Atajo label={k.label} />
        </Sequence>
      ))}

      <Sequence durationInFrames={f(INTRO)}>
        {campana ? <IntroCampana dur={INTRO} gancho={campana.gancho} /> : <Intro dur={INTRO} modulo={m} />}
      </Sequence>
      <Sequence from={f(OUTRO_DESDE)}>
        {campana ? <OutroCampana cta={campana.cta} /> : <Outro modulo={m} />}
      </Sequence>

      {campana && m.cues && <Subtitulos cues={m.cues} />}

      {/* ── Audio ── */}
      <Audio src={staticFile('music/solucion-driving-ambition.mp3')} volume={musica} />
      <Sequence from={f(0.05)}><Audio src={staticFile('sfx/whoosh.mp3')} volume={0.45} /></Sequence>
      {campana
        ? <Sequence from={f(campana.gancho.remateDesde - 0.3)}><Audio src={staticFile('sfx/brillo.mp3')} volume={0.4} /></Sequence>
        : <Sequence from={f(0.55)}><Audio src={staticFile('sfx/brillo.mp3')} volume={0.4} /></Sequence>}
      <Sequence from={f(INTRO - 0.5)}><Audio src={staticFile('sfx/whoosh2.mp3')} volume={0.3} /></Sequence>
      <Sequence from={f(OUTRO_DESDE + 0.1)}><Audio src={staticFile('sfx/exito.mp3')} volume={0.35} /></Sequence>

      <Sequence from={f(timing.intro.voz.desde)}>
        <Audio src={staticFile(`voz/${m.id}/${timing.intro.voz.archivo}`)} />
      </Sequence>
      {timing.segmentos.map((s) => (
        <Sequence key={`voz-${s.id}`} from={f(s.voz.desde)}>
          <Audio src={staticFile(`voz/${m.id}/${s.voz.archivo}`)} />
        </Sequence>
      ))}
      {timing.outro.voz && (
        <Sequence from={f(timing.outro.voz.desde)}>
          <Audio src={staticFile(`voz/${m.id}/${timing.outro.voz.archivo}`)} />
        </Sequence>
      )}
      {timing.clics.map((c) => (
        <Sequence key={`clic-${c}`} from={f(c)} durationInFrames={f(0.4)}>
          <Audio src={staticFile('sfx/tap.mp3')} volume={0.3} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
