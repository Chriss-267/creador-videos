import timingClientes from './data/clientes/timing.json';
import recClientes from './data/clientes/rec.json';
import timingFacturacion from './data/facturacion/timing.json';
import recFacturacion from './data/facturacion/rec.json';
import timingPos from './data/punto-de-venta/timing.json';
import recPos from './data/punto-de-venta/rec.json';
import timingProductos from './data/productos/timing.json';
import recProductos from './data/productos/rec.json';
import timingRestaurante from './data/restaurante/timing.json';
import recRestaurante from './data/restaurante/rec.json';
import timingNovedadesRest from './data/novedades-restaurante/timing.json';
import recNovedadesRest from './data/novedades-restaurante/rec.json';
import timingContador from './data/campana-contador/timing.json';
import recContador from './data/campana-contador/rec.json';
import cuesContador from './data/campana-contador/cues.json';
import timingPymes from './data/campana-pymes/timing.json';
import recPymes from './data/campana-pymes/rec.json';
import cuesPymes from './data/campana-pymes/cues.json';
import timingContadorCorto from './data/campana-contador-corto/timing.json';
import cuesContadorCorto from './data/campana-contador-corto/cues.json';
import timingPymesCorto from './data/campana-pymes-corto/timing.json';
import cuesPymesCorto from './data/campana-pymes-corto/cues.json';
import type { Cta, Cue, Gancho } from './components/Campana';

/**
 * Módulos con video. Cada uno trae sus datos generados (src/data/<id>/) y los textos de la portada y el
 * cierre. Para agregar uno: genera sus datos con los scripts (`--modulo=<id>`), impórtalos aquí y súmalo.
 */
export interface ModuloVideo {
  id: string;
  /** Título grande de la portada y nombre que se busca en Documentación. */
  titulo: string;
  /** Línea bajo el título: módulo del menú · qué cubre el video. */
  subtitulo: string;
  /** Dónde está el botón "?" (texto del cierre). */
  pantalla: string;
  timing: Timing;
  rec: Rec;
  /** Grabación que usa (id de otro módulo): las versiones cortas reutilizan la toma de la larga. */
  grabacion?: string;
  /** 'vertical' = 1080×1920 para Reels/TikTok/anuncios; por defecto 1920×1080. */
  formato?: 'vertical';
  /** Solo los videos de CAMPAÑA: el gancho del inicio y la llamada a la acción del cierre. */
  campana?: { gancho: Gancho; cta: Cta };
  /** Cierre propio (p. ej. un video de novedades): reemplaza el "¿Tienes dudas? Entra a Documentación…". */
  cierre?: { titulo: string; detalle: string };
  /** Rótulo sobre el título de la portada (por defecto "GREENER · GUÍA RÁPIDA"). */
  etiqueta?: string;
  /** Subtítulos para grabar en la imagen (scripts/subtitulos.mjs → cues.json). */
  cues?: Cue[];
}

/**
 * Línea de tiempo de un video (lo que escribe scripts/timing.mjs). Va declarada a mano y no como
 * `typeof` de un JSON: cada módulo tiene su propia forma (un foco solo en `y`, partes sin capítulo…) y el tipo
 * inferido de uno no acepta los demás.
 */
export interface Timing {
  fps: number;
  total: number;
  frames: number;
  intro: { dur: number; voz: { archivo: string; desde: number; duracion: number } };
  outro: { desde: number; dur: number; voz?: { archivo: string; desde: number; duracion: number } | null };
  segmentos: {
    id: string;
    capitulo: string | null;
    texto: string;
    desde: number;
    dur: number;
    srcDesde: number;
    srcHasta: number;
    vel: number;
    zoom: number;
    zoomPrevio: number;
    /** Fija la cámara en x y/o y (px CSS de la página); el eje que falta sigue al cursor. */
    foco: { x?: number; y?: number } | null;
    voz: { archivo: string; desde: number; duracion: number };
  }[];
  clics: number[];
  teclas: { t: number; label: string }[];
  capitulos: { t: number; label: string }[];
}
export type Rec = typeof recClientes;

export const MODULOS: ModuloVideo[] = [
  {
    id: 'clientes', titulo: 'Clientes', subtitulo: 'Directorio · listado, búsqueda, filtros y alta de clientes',
    pantalla: 'la pantalla de Clientes', timing: timingClientes, rec: recClientes,
  },
  {
    id: 'facturacion', titulo: 'Facturación', subtitulo: 'Ventas · emitir, crédito, rechazos, notas de crédito, retornos y anulación',
    pantalla: 'la pantalla de Facturación', timing: timingFacturacion, rec: recFacturacion,
  },
  {
    // En la venta la ayuda está en el menú de la caja (opción Ayuda); el botón "?" vive en Cierres y Gastos.
    id: 'punto-de-venta', titulo: 'Punto de venta', subtitulo: 'Ventas · abrir la caja, vender, cobrar, gastos y cierre con arqueo',
    pantalla: 'Cierres de caja', timing: timingPos, rec: recPos,
  },
  {
    id: 'productos', titulo: 'Productos y categorías', subtitulo: 'Ventas · listado, búsqueda, crear productos, ordenar y categorías',
    pantalla: 'la pantalla de Productos', timing: timingProductos, rec: recProductos,
  },
  {
    // El módulo no tiene botón "?" propio: la ayuda se abre desde Documentación; el cierre remite a Cierres de caja, que sí lo tiene.
    id: 'restaurante', titulo: 'Restaurante', subtitulo: 'Mesas · mapa, pedidos, cocina, cobro, anulaciones y configuración',
    pantalla: 'Cierres de caja', timing: timingRestaurante, rec: recRestaurante,
  },
  {
    // Video de NOVEDADES (horizontal): lo nuevo del cobro del restaurante. Cierra con su propio mensaje.
    id: 'novedades-restaurante', titulo: 'Novedades del restaurante',
    subtitulo: 'Cobro · parte de una línea, tarjeta y efectivo, dividir entre personas y gaveta', etiqueta: 'GREENER · NOVEDADES',
    pantalla: 'Cierres de caja', timing: timingNovedadesRest, rec: recNovedadesRest,
    cierre: { titulo: 'Estas mejoras ya están disponibles', detalle: 'Restaurante · Cobrar' },
  },
  // ── Campaña (anuncios para redes) ──
  {
    id: 'campana-contador', titulo: 'Contadores', subtitulo: 'Campaña · modo contador', pantalla: '',
    timing: timingContador, rec: recContador, cues: cuesContador,
    campana: {
      gancho: {
        pregunta: ['¿Todavía llevas las declaraciones', 'de tus clientes en…'],
        tachar: ['Excel', 'Carpetas', 'Correos'],
        remate: 'Con Greener,|todo en un solo lugar',
        // La voz pasa de la pregunta a la respuesta a los ~6.2 s (la pregunta es 2/3 de la frase).
        remateDesde: 6.3,
      },
      cta: { titulo: 'Pide tu demostración', detalle: 'Escríbenos a nuestro WhatsApp' },
    },
  },
  {
    id: 'campana-pymes', titulo: 'Pymes', subtitulo: 'Campaña · facturación y punto de venta', pantalla: '',
    timing: timingPymes, rec: recPymes, cues: cuesPymes,
    campana: {
      gancho: {
        pregunta: ['¿La facturación electrónica', 'te quita tiempo?'],
        tachar: ['Formularios largos', 'Rechazos de Hacienda', 'Filas en la caja'],
        remate: 'Con Greener,|facturas en segundos',
        // La pregunta es ~3/4 de la frase de 9.6 s: la respuesta entra a los ~7.7 s.
        remateDesde: 7.7,
      },
      cta: { titulo: 'Pide tu demostración', detalle: 'Escríbenos a nuestro WhatsApp' },
    },
  },
  // Versiones CORTAS verticales (9:16, Reels/TikTok/anuncios): reutilizan la toma de la larga.
  {
    id: 'campana-contador-corto', titulo: 'Contadores corto', subtitulo: 'Campaña · vertical', pantalla: '', formato: 'vertical',
    grabacion: 'campana-contador', timing: timingContadorCorto, rec: recContador, cues: cuesContadorCorto,
    campana: {
      gancho: { pregunta: ['¿Todavía llevas', 'las declaraciones', 'de tus clientes', 'en Excel?'], tachar: ['Excel', 'Carpetas', 'Correos'], remate: 'Con Greener,|todo en un solo lugar', remateDesde: 4.2 },
      cta: { titulo: 'Pide tu demostración', detalle: 'Escríbenos a nuestro WhatsApp' },
    },
  },
  {
    id: 'campana-pymes-corto', titulo: 'Pymes corto', subtitulo: 'Campaña · vertical', pantalla: '', formato: 'vertical',
    grabacion: 'campana-pymes', timing: timingPymesCorto, rec: recPymes, cues: cuesPymesCorto,
    campana: {
      gancho: { pregunta: ['¿La facturación', 'electrónica te', 'quita tiempo?'], tachar: ['Formularios largos', 'Rechazos de Hacienda', 'Filas en la caja'], remate: 'Con Greener,|facturas en segundos', remateDesde: 3.3 },
      cta: { titulo: 'Pide tu demostración', detalle: 'Escríbenos a nuestro WhatsApp' },
    },
  },
];
