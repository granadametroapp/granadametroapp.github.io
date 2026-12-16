# granadametro.com

Web de la app no oficial del Metro de Granada. Está hecha con [Astro](https://astro.build) y se publica como HTML estático en GitHub Pages.

## Desarrollo

```bash
pnpm install       # descarga también la versión de Node del proyecto
pnpm dev           # servidor local
pnpm check         # tipos
pnpm test          # tests unitarios
pnpm build && pnpm test:dist   # compila y revisa metadatos, sitemap y enlaces
pnpm test:e2e      # tests en navegador, después de compilar
```

En local, el tablero en directo funciona por WebSocket. El respaldo REST y el estado del servicio solo responden a los orígenes de `CORS_ORIGINS` en `movgr-api`.

## Dónde está cada cosa

- `src/views/`: contenido de cada página, compartido por los dos idiomas. `src/pages/` solo define las URLs.
- `src/i18n/`: textos en español e inglés, con las mismas claves.
- `src/data/stations.json` y `sellPoints.json`: copiados de `MetroGranadaApp/data`.
- `src/data/schedule.json` y `fares.json`: copiados a mano de la web oficial. Al revisarlos, actualiza `checkedOn`. Algunos precios y horas también aparecen en los textos de `src/i18n/`.
- `schedule.json` incluye también los festivos (Andalucía y Granada capital), que deciden qué horario se muestra como "hoy". **Cada año** añade los del año siguiente desde el BOJA y amplía `coversUntil`: un test falla cuando se acaban.
- `src/lib/metroLiveConnection.js`: copia de la conexión en directo de la app.

La app enlaza a `/form.html` y `/privacidad.html`: no cambies esas URLs.

`/descargar/` y `/en/download/` llevan cada móvil a su tienda (como onelink.to); en ordenador muestran los dos botones. Úsalas en carteles, QR y redes.

## SEO y asistentes de IA

- `/llms.txt` se genera en `src/pages/llms.txt.ts` con los datos de horarios, tarifas y estaciones: no se edita a mano.
- `public/robots.txt` permite todos los rastreadores, también los de IA. La lista con nombres es intencionada.
- El sitemap lleva `lastmod` solo en horarios y tarifas, con la fecha `checkedOn` de sus datos.
- Al publicar en `prod`, el workflow avisa a IndexNow (Bing y otros) con `scripts/indexnow.mjs`. La clave es pública: `public/<clave>.txt` y `scripts/indexnow-key.mjs` deben coincidir.
- `docs/seo/gsc-to-sheet.gs` y `appsscript.json`: el Apps Script que copia cada día los datos de Search Console a la hoja de seguimiento SEO. No forma parte de la web: vive pegado en la hoja (Extensiones > Apps Script). Si lo cambias aquí, pégalo también allí.
- Las visitas se cuentan con GoatCounter, sin cookies, si `GOATCOUNTER_URL` en `src/lib/config.ts` tiene valor. Si cambias qué se mide, actualiza `privacidad.html`.

## Versión de la app

La app lee `public/app-version.json` al abrirse. Si su versión es anterior a la de `latest`, avisa al usuario y le lleva a la tienda.

Cambia `latest` de cada plataforma solo cuando la versión nueva esté disponible para **todos** los usuarios de esa tienda, y usa el mismo número que `version` en el `app.json` de la app. Se aplica al publicar la web (la caché tarda unos 10 minutos).

## Publicación

Al hacer push a `prod`, GitHub Actions compila, prueba y publica la web. En *Settings → Pages*, el origen debe ser **GitHub Actions**.
