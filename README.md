# Greener — videos de la documentación (Remotion)

Videos guía por módulo (1920×1080, 30 fps) para la ayuda de Greener (`/ayuda/<módulo>`): **Clientes**, **Facturación** y **Punto de venta**. Cada uno tiene una intro con el logo y un sonido, el recorrido real del módulo grabado en Greener **local**, voz, rótulos de capítulo, atajos de teclado en pantalla y un cierre.

El pipeline es el mismo de *Gota que Suma*: Playwright graba la pantalla, Remotion arma el video y los tiempos salen de un solo JSON.

## Módulos

Todos los scripts aceptan `--modulo=<id>` (por defecto `clientes`). Cada módulo tiene sus archivos y nada se pisa:

| Qué | Dónde |
|---|---|
| Guion (lo único que se escribe a mano: frases, capítulos, `zoom` y `foco` de cada parte) | `src/data/<id>/guion.json` |
| Voz, grabación y línea de tiempo (generados) | `src/data/<id>/voz.json`, `rec.json`, `timing.json` |
| Pistas de voz y video de la pantalla | `public/voz/<id>/`, `public/rec/<id>.mp4` |
| Video final, subtítulos y capítulos | `out/greener-<id>.mp4`, `.vtt`, `out/capitulos-<id>.json` |

Para agregar un módulo: escribe su guion, un `scripts/grabar-<id>.mjs` (con `scripts/grabador.mjs`, que trae el cursor, los clics y las marcas) y súmalo a `src/modulos.ts` cuando ya tenga `timing.json` y `rec.json`.

### Facturación

La demo necesita datos para emitir (actividad económica, establecimiento `M001`, caja `P001`, productos `DEMO-…`, tipos de DTE habilitados). Se preparan una vez y se deshacen al final; todo con reversa:

```bash
node scripts/demo-facturacion.mjs preparar   # una vez
node scripts/demo-facturacion.mjs limpiar    # borra documentos y retornos de la demo (lo hace cada toma)
node scripts/demo-facturacion.mjs revertir   # deja la demo como estaba antes de preparar
```

- El backend debe correr **sin correo** para no enviar los documentos de prueba: `RESEND_API_KEY= npm run start:dev`.
- En local el backend está en modo simulado (no hay Hacienda): el grabador le pone un **sello de prueba** por SQL a los documentos de la demo (`scripts/demo-sql.mjs`) y oculta los avisos de desarrollo, para que el video muestre lo que ve el usuario en producción.
- `node scripts/grabar-facturacion.mjs --modulo=facturacion [--prueba]` y luego los mismos pasos 3 a 6 con `--modulo=facturacion`; el render es `npx remotion render Facturacion out/greener-facturacion.mp4`.

### Punto de venta

Va **encima** de la preparación de Facturación: usa su caja `P001` y sus productos. Le suma turnos de caja activados (con tolerancia de $0.25), formas de pago (efectivo, dos terminales, débito, transferencia), categorías y más productos. Todo tiene reversa:

```bash
node scripts/demo-pos.mjs preparar    # una vez, después de demo-facturacion.mjs preparar
node scripts/demo-pos.mjs limpiar     # borra turnos, gastos, ventas del POS y equipos registrados (lo hace cada toma)
node scripts/demo-pos.mjs revertir    # deja la demo como estaba antes de preparar el POS
```

- `node scripts/grabar-punto-de-venta.mjs --modulo=punto-de-venta [--prueba]`, luego los pasos 3 a 6 con `--modulo=punto-de-venta`. El render es `npx remotion render Puntodeventa out/greener-punto-de-venta.mp4`.
- Cada toma registra el equipo desde cero ("¿En qué caja está este equipo?"), abre con $50, vende con CCF, registra un gasto y cierra contando exactamente lo esperado.
- `parte(id, acciones, respiro, { preparar })` del grabador deja fuera del video lo que hace `preparar`, por ejemplo una pantalla que tarda en cargar. Así lo usan el resumen del turno y Cierres de caja.
- **Imágenes de los productos** (para que la cuadrícula del POS se vea como una tienda real): `node scripts/imagenes-productos.mjs generar` crea una ilustración por producto en `research/productos-img/` y `… subir` la sube a cada producto por la API local, como el formulario de Productos. `… quitar` es la reversa.

### Anuncio de 18 s para Meta ("De tocar a sellado")

Guion 1 · Negocios: 3 toques en el POS → Factura → Cobrar → DTE sellado → PDF → cierre navy con "Greener · 7011-2835". Sin voz; música y efectos. Composiciones `Anuncio-9x16`, `Anuncio-4x5` y `Anuncio-1x1` (`src/Anuncio.tsx`).

```bash
node scripts/demo-anuncio.mjs preparar     # una vez, encima de demo-facturacion/pos/pyme: 10 productos de cafetería AD-… con foto,
                                           # logo de Greener en la empresa, sin ticket interno, sin vendedor ni bodega
GREENER_VIEW=1280x800@2 node scripts/grabar-anuncio.mjs --modulo=anuncio-negocios   # toma (≈30 s), cajas.json y factura.pdf
node scripts/frames-to-mp4.mjs --modulo=anuncio-negocios
node scripts/pdf-a-png.mjs research/rec/anuncio-negocios/factura.pdf public/anuncio/factura.png
node scripts/render-anuncio.mjs            # → out/anuncio/greener-anuncio-18s-{9x16-reels,4x5-feed,1x1}.mp4
node scripts/hoja-video.mjs out/anuncio/greener-anuncio-18s-9x16-reels.mp4 0 18 0.5 research/hoja.png   # revisar cuadros
node scripts/demo-anuncio.mjs revertir     # al terminar: borra ventas/equipos de la grabación, productos AD-…, logo y ajustes como estaban
```

- La empresa demo la comparten otras pruebas (restaurante, QA): `demo-anuncio.mjs limpiar` borra **solo** las ventas que anotó la grabación (por id) y los equipos que registró, nunca "todo lo de la empresa". Por eso este anuncio no usa `demo-pos.mjs limpiar`.
- Fotos de los productos: `research/productos-foto/AD-*.jpg` (licencias CC0, dominio público o Pexels; fuente y autor en `creditos.json`).
- Se graba a 2x (frames 2560×1600) para recortar en vertical sin perder nitidez. El dedo y la onda de cada toque los dibuja el montaje con las posiciones del grabador (en la página quedan invisibles); `LATENCIA` en `Anuncio.tsx` alinea la onda con el momento en que la pantalla responde.
- El logo del PDF es una URL local (`http://localhost:3199/greener-logo.png`, la columna `logo` es varchar(255)) que levanta el propio grabador mientras dura la toma.
- El sello es de prueba (local = DTE_SIMULATE), como en Facturación. El PDF dice "Ambiente: Pruebas"; en el video la hoja sale entera a tamaño chico y la lupa amplía solo QR, código y sello, así que no se lee.
- Render con `--concurrency=2`: con más, Chrome se queda sin memoria en la escena del documento (3 recortes del video a 2x).

### Tropiezos conocidos

- **Al volver a grabar un módulo, renderiza con `--bundle-cache=false`.** Si no, Remotion puede servir la grabación VIEJA desde su caché, y el render falla con *"No frame found at position …"* porque los tiempos nuevos no calzan con el video viejo.
- Si el Vite de `:5173` está trabado (*504 Outdated Optimize Dep*) o es de otra sesión, levanta otro (`npx vite --port 5174 --force`) y graba con `GREENER_FRONT=http://localhost:5174`.
- Con el backend en `:3000`, el render de Remotion debe usar otro puerto: `--port 3190`.

## Requisitos

- Greener corriendo en local: backend en `:3000` (`npm run start:dev` en `greener/`) y front en `:5173` (`npx vite` en `greener-client/`).
- La empresa demo **Comercial El Roble**, con clientes ficticios, ya está creada en la BD local. Por eso en el video no salen datos reales.
- Inicio de sesión: usa el usuario y la clave del seed del backend (`greener/src/seed/seed.service.ts`). La clave no se copia a este proyecto.

## Pasos

```bash
node scripts/tts.mjs              # 1. voz → public/voz/clientes + src/data/clientes/voz.json (azure si hay clave en .env; si no, windows = borrador)
node scripts/grabar-clientes.mjs  # 2. graba el recorrido (≈3 min) → research/rec/clientes
node scripts/frames-to-mp4.mjs    # 3. frames → public/rec/clientes.mp4 + src/data/clientes/rec.json
node scripts/timing.mjs           # 4. línea de tiempo → src/data/clientes/timing.json
node scripts/subtitulos.mjs       # 5. out/greener-clientes.vtt + out/capitulos-clientes.json
npx remotion render Clientes out/greener-clientes.mp4 --port=3123   # 6. render
```

- **Render siempre con `--port=3123`** (o cualquiera que no sea el 3000). Remotion usa el 3000 por defecto, que es el del backend de Greener. Si el backend se reinicia a mitad del render, toma ese puerto, le responde al render y este falla con *"No frame found at position…"*.

- Para ensayar la grabación sin generar video: `node scripts/grabar-clientes.mjs --prueba`. Guarda una captura al final de cada parte; para verlas juntas, `node scripts/hoja.mjs`.
- Cada toma deja la demo como estaba (`scripts/demo-db.mjs`): borra el cliente que crea el video y reactiva el que desactiva.
- Si cambias una frase de `src/data/guion.json`, regenera la voz (paso 1) y luego **vuelve a grabar** (paso 2). Cada acción de la grabación dura lo que dura su frase.
- Para la vista previa interactiva: `npm run studio`.

## Voz

| Motor | Uso | Cómo |
|---|---|---|
| `azure` | **Final** | Azure AI Speech, voz `es-SV-LorenaNeural`, con licencia comercial. Crea un recurso *Speech* (la capa gratuita F0 alcanza) y pon `AZURE_SPEECH_KEY=…` y `AZURE_SPEECH_REGION=…` en `.env`. Ese archivo está en `.gitignore`. |
| `windows` | Borrador | Voz instalada en Windows. Sirve para cuadrar tiempos; suena robótica. |

La voz gratuita de Edge que usó Gota que Suma (`msedge-tts`) dejó de funcionar en octubre de 2026. Además, nunca tuvo licencia de uso comercial.

## Publicación

```bash
node scripts/subir-cloudinary.mjs   # sube out/greener-clientes.mp4 a Cloudinary (carpeta greener-docs)
```

- El MP4 se sirve desde **Cloudinary**: tiene CDN, ajusta la calidad a la conexión (`q_auto`) y genera la portada del propio video. No va en el repo porque pesa varios MB por versión.
- Los subtítulos (`.vtt`) se copian a `greener-client/src/features/docs/content/videos/` y viajan en el bundle del front, con el mismo origen que la página.
- El script deja en `out/registro-video.txt` el bloque `video` (URL, portada, capítulos) para pegarlo en `greener-client/src/features/docs/docs-registry.ts`.

## Créditos

- Música: "Driving Ambition" (Ahjay Stelino), Mixkit Stock Music Free License.
- Efectos: Mixkit Sound Effects Free License.
- Tipografía: Outfit (Google Fonts, OFL).
