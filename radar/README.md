# Radar de referencias de Instagram

Trabajo diario que corre en la Mac del dueño (Node + tsx + Playwright con el Chrome
instalado). Lee reels públicos, métricas y comentarios de cuentas inmobiliarias con
la sesión de la cuenta "Julian Parra". **Solo lee**: nunca da like, comenta, sigue ni publica.

## Estado local: `~/.radar-referencias/`

Todo lo que tiene la sesión vive FUERA del repo y fuera de iCloud, con permisos `700`:

| Ruta | Qué es |
| --- | --- |
| `~/.radar-referencias/perfil-navegador/` | Perfil persistente de Chrome **propio del robot** (cookies de Instagram). No es el perfil de Arc ni el de Chrome de todos los días. |
| `~/.radar-referencias/tmp/muestras/` | Salida por defecto de `capturar`. |
| `~/.radar-referencias/user-agent.txt` | User agent real de Chrome, guardado en el `login`, para que sin ventana no se anuncie como `HeadlessChrome`. |

Nada de esto se versiona: está fuera de la carpeta del repo. No copiar ese perfil
adentro del repo ni pegar cookies en ningún archivo.

## Comandos

Desde la raíz del repo:

```bash
# 1. Iniciar sesión (una vez, o cuando Instagram la vence). Abre Chrome con ventana;
#    se inicia sesión a mano y el comando termina solo al ver la cookie de sesión.
node --import tsx radar/cli.ts login

# 2. Leer una cuenta con el cliente real, imprimir un resumen y guardar muestras saneadas
#    (en ~/.radar-referencias/tmp/muestras/, o en el repo con --guardar).
node --import tsx radar/cli.ts capturar <usuario> [--reels=N] [--guardar]
```

## Pasos de una corrida

`correr` ejecuta en orden: `config → sesion → descubrir → medir → clasificar → mezcla → publicar → olas → limpiar`.

- `medir` incluye la **vía rápida**: en `descubrir`, Explorar corre PRIMERO (antes de las búsquedas) y aporta hasta 5 de las 15 cuentas nuevas (`VIA_RAPIDA_MAX` y `MAX_CUENTAS_NUEVAS` en `radar/correr.ts`), las de reel más fuerte primero; esas se miden el mismo día. Las búsquedas llenan el resto del cupo.
- `olas` (`radar/olas/paso.ts`): una sola llamada a la IA (`radar/ia/agrupar.ts`); la decisión la toma el código (`radar/olas/verificar.ts`). Si falla, la corrida queda `parcial` y no se escribe nada a medias.
- `limpiar`: retención de los videos de ejemplo de olas (30 días después de `terminada`/`oculta`).

Fechas de olas y reels: siempre por `publicado_at`. Ajustes de `olas_dias` y `olas_min_cuentas`: ver CLAUDE.md, sección del radar.

## Cómo lee Instagram (verificado en vivo el 2026-11-28)

La web de Instagram ya **no** responde las rutas v1 clásicas de perfil, feed y búsqueda
(`/api/v1/users/web_profile_info/`, `/api/v1/feed/user/<id>/`, `/web/search/topsearch/`,
`/api/v1/fbsearch/web/top_serp/` → 404 con sesión válida). Por eso el cliente
(`radar/instagram/cliente.ts`) lee de dos maneras:

**Navegando como una persona** y leyendo las respuestas GraphQL que pide la propia web
(se reconocen por el header `x-fb-friendly-name`):

| Método | Página | Respuesta | Trae |
| --- | --- | --- | --- |
| `perfil` | `/<usuario>/` | `PolarisProfilePageContentQuery` | id, usuario, `follower_count` |
| `reelsDeCuenta` (fecha, texto) | `/<usuario>/` (+ scroll) | `PolarisProfilePostsQuery` / `PolarisProfilePostsTabContentQuery_connection` | `taken_at`, caption, likes, comentarios — **sin vistas** |
| `reelsDeCuenta` (vistas) | `/<usuario>/reels/` (+ scroll) | `PolarisProfileReelsTabContentQuery` (+ `_connection`) | `play_count` — **sin fecha ni texto** |
| `buscarCuentas` | `/explore/search/keyword/?q=<término>` | `PolarisKeywordSearchExplorePageRelayQuery` | publicaciones sobre el término; las cuentas son sus autores |

Las vistas y la fecha están en dos respuestas distintas: el cliente las cruza por shortcode, y
los pocos reels que no aparecen en la grilla se completan con `media/info` (hasta 4 por cuenta).

**Con `fetch` desde la página** a la API v1 que la web sigue usando, con los headers de la web
(`x-ig-app-id: 936619743392459`, `x-asbd-id: 359341`, `x-csrftoken`, `x-ig-www-claim`,
`x-requested-with: XMLHttpRequest`):

- `explorar` — `GET /api/v1/discover/topical_explore/?...&module=explore_popular&use_sectional_payload=true`
- `comentarios` — `GET /api/v1/media/<pk>/comments/?can_support_threading=true` (vienen ordenados por relevancia)
- `reelPorShortcode` — `GET /api/v1/media/<pk>/info/` (el pk sale del shortcode: base 64 con el alfabeto de Instagram). Trae `play_count`, `taken_at` y `video_duration` juntos.

Cada respuesta pasa por `detectarBloqueo` (login / desafío / límite → `BloqueoInstagram`)
antes del parser, y entre llamadas hay una pausa aleatoria de 2–6 s
(`InstagramCliente.pausaEntreCuentas()` para las 8–20 s entre cuentas).

## Muestras (`radar/instagram/fixtures/`)

Respuestas reales de `@toribioachaval` (inmobiliaria de Buenos Aires), saneadas con
`sanearMuestra`: sin `sessionid`, `csrftoken`, id de la cuenta que mira, `xdt_viewer`,
`friendship_status`, likers ni contexto social. Las pruebas de los parsers están fijadas a
estos archivos. `capturar` escribe por defecto en `~/.radar-referencias/tmp/muestras/`; solo
con `--guardar` pisa las del repo (y entonces hay que ajustar los valores de las pruebas).

## Motor de IA (`radar/ia/motor.ts`)

Todo pedido a la IA pasa por `pedirJSON` (filtro de relevancia = nivel `rapido`; análisis
de por qué funcionó = nivel `profundo`). El motor se elige con **una** variable:

| `RADAR_IA` | Qué usa | Requisitos |
| --- | --- | --- |
| `claude` (default) | La CLI `claude` (Claude Code) con la **sesión del plan de Julian** | `claude` instalado y con sesión iniciada en la Mac |
| `gemini` | API de Gemini | `GEMINI_API_KEY` (modelos: `GEMINI_TEXT_MODEL` / `GEMINI_VISION_MODEL`) |

Cualquier otro valor corta con error.

**OJO: con `claude`, cada reel consume el límite del plan de Julian** (no se cobra aparte,
pero comparte el cupo con su uso diario de Claude). Para pasar a una API cuando el radar ya
funcione: `RADAR_IA=gemini` + `GEMINI_API_KEY`.

Detalles del motor `claude` (`radar/ia/claude-cli.ts`):

- Binario: `RADAR_CLAUDE_BIN` o `~/.local/bin/claude` (launchd no tiene esa carpeta en el PATH).
- Modelos: `RADAR_CLAUDE_MODELO_RAPIDO` / `RADAR_CLAUDE_MODELO_PROFUNDO` (default `sonnet`).
- Corre **aislado** en `~/.radar-referencias/tmp/ia-<uuid>/` (se borra al terminar) con
  `--system-prompt` propio, `--setting-sources ''`, `--strict-mcp-config`,
  `--disable-slash-commands`, `--no-session-persistence` y `--permission-mode dontAsk`.
  Herramientas: con imágenes, solo `Read` pre-aprobada sobre `./imagen-*.jpg`; sin imágenes,
  ninguna (`--tools ''`). Cualquier otra lectura se deniega sola (verificado en vivo: un
  pedido de leer un archivo de `~/.radar-referencias/` volvió como `permission_denials`). El
  texto de Instagram lo escribe cualquiera: el system prompt aclara que es dato, no orden.
  Medido el 2026-11-28: arranca con ~2–3 mil tokens de contexto (sin aislar eran ~28 mil).
  No se usa `--bare`: en ese modo solo acepta `ANTHROPIC_API_KEY`, no el plan.
- Se le quita `ANTHROPIC_API_KEY` del entorno para que nunca facture por API sin querer.
- Las imágenes se copian al directorio como `imagen-01.jpg…` y Claude las mira con `Read`.
- `RADAR_IA_DEBUG=1` imprime los tokens de arranque (solo números, nunca el prompt).

## Corrida diaria programada (launchd)

```bash
node --import tsx radar/cli.ts instalar [--rama X]   # por defecto sigue main
node --import tsx radar/cli.ts desinstalar           # saca la programación; no toca perfil ni .env
```

`instalar` clona el repo en `~/.radar-referencias/app` (fuera de iCloud), hace `npm ci`
completo (con devDependencies: `playwright-core` lo es), crea `~/.radar-referencias/.env`
si falta (solo `NEXT_PUBLIC_SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`, copiadas del
`.env.local` del checkout, modo 600) y carga el job `ar.inmodf.radar-referencias`
(cada hora de 8 a 20: si a las 8 la Mac dormía o no había red, la hora siguiente reintenta; `yaCorrioHoy` cierra el día tras una corrida ok/parcial/frenada o 3 errores, y `arranque.ts` sale sin abrir corrida en un despertar a medias o sin internet).

- La rama que sigue el clon está en `~/.radar-referencias/rama`; `correr-diario.sh` hace
  `git fetch` + `merge --ff-only` de esa rama antes de correr, y `npm ci` solo si cambió `package-lock.json`.
- La IA usa el CLI `claude` (`~/.local/bin/claude`, plan de Julián); el plist pone un PATH que lo incluye.
- Logs: `~/.radar-referencias/logs/launchd.log` (lo que ve launchd) y `logs/AAAA-MM-DD.log` (la corrida).
- Probar sin publicar: `RADAR_TOPE_CUENTAS_PRUEBA=1 ~/.radar-referencias/app/radar/correr-diario.sh --seco --forzar`.
