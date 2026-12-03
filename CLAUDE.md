# Diego Ferreyra Inmobiliaria — Operational Notes

# PROTOCOLO OBLIGATORIO PARA TODA SOLICITUD DE DESARROLLO (definido por el dueño, 2026-09-10)

**Regla madre:** cualquier pedido que cambie la plataforma —por chico que sea, incluso
"creame un botón en tal lado"— pasa por las **seis etapas**, en este orden, sin saltear
ninguna. Lo que se adapta al tamaño del pedido es la PROFUNDIDAD de cada etapa, nunca si
se hace o no. Cada etapa tiene una ENTRADA, unos PASOS, una SALIDA y una condición de
HECHO; no se pasa a la siguiente sin la salida de la anterior. La versión narrativa está
en `docs/proceso-de-desarrollo.md`; esta es la operativa, la que se sigue al pie de la letra.

**Tamaños (para calibrar la profundidad, no para saltear):**
- **Chico:** un componente, un texto, un botón, un campo, un arreglo puntual. Spec y plan
  van dentro del mensaje al dueño (10–20 líneas), no en archivos aparte.
- **Mediano:** una pantalla, una ruta nueva, una migración, un cambio de flujo. Spec en
  `docs/superpowers/specs/`, plan en `docs/superpowers/plans/`.
- **Grande:** una integración externa, un módulo nuevo, algo que toca dinero, mensajes a
  clientes o permisos. Spec + plan en archivos, y aprobación explícita del dueño antes de
  codear.

## Etapa 0 — Preparar la sesión (antes de tocar nada)

1. Anotar rama y HEAD de la carpeta compartida. El dueño corre varias sesiones en paralelo
   sobre la misma copia: NUNCA cambiar de rama ni hacer reset ahí.
2. Trabajar en un **worktree propio** desde `origin/main`, en ruta sin tildes:
   `git fetch origin && git worktree add /private/tmp/claude-501/wt-<tema> -b <tipo>/<tema> origin/main`.
   Tipos: `feat/`, `fix/`, `docs/`, `chore/`.
3. Leer las secciones de `CLAUDE.md` y las memorias que toquen el área del pedido.
4. Si el pedido toca base de datos, verificar contra qué proyecto de Supabase se trabaja
   (`mncsnastmcjdjxrehdep`); hay más de uno en el Dashboard.

**Hecho cuando:** existe el worktree, se sabe qué rama es, y se leyó el contexto del área.

## Etapa 1 — Definir QUÉ se hace

**Entrada:** el pedido del dueño, tal cual lo dijo.

1. **Reformular** en dos frases: qué se pide y para qué sirve al negocio. Si no se puede
   decir el "para qué", falta entender el pedido.
2. **Preguntar solo lo que cambia el resultado**, una pregunta por vez, en el chat (nunca
   formularios). Lo que tiene una respuesta razonable por defecto se asume y se deja
   escrito como supuesto.
3. **Escribir el spec** (en el mensaje si es chico; en `docs/superpowers/specs/AAAA-MM-DD-<tema>-design.md`
   si es mediano/grande) con, como mínimo:
   - Problema en una frase. Resultado esperado en una frase.
   - **Qué ve el usuario:** pantalla, dónde exactamente, qué texto, qué pasa al tocar,
     qué pasa si falla, qué roles lo ven.
   - **Qué pasa por detrás:** datos que se leen/escriben, servicios externos que se llaman,
     emails/WhatsApp/campañas que se disparan.
   - **Qué queda afuera** explícitamente.
   - **Criterios de aceptación** en lenguaje de negocio, cada uno verificable en la UI:
     "al tocar el botón X en la ficha, aparece Y y en la base queda Z".
4. **Pre-flight de choques** (skill `anticipating-implementation-conflicts`): recorrer la
   lista y anotar cuáles aplican: límite de tiempo de Netlify (una llamada de IA por
   request), RLS por rol, `pg_cron`/`pg_net`, migración antes del deploy, procesos que
   mandan mensajes reales, campañas Meta que gastan plata, productores/consumidores de un
   mismo enum, triggers que escriben otra tabla, upserts sin UNIQUE.
5. **Aprobación:** chico → se muestra reformulación + criterios + supuestos y se avanza;
   mediano/grande → se espera el OK del dueño sobre el spec antes de la Etapa 2.

**Salida:** spec con criterios de aceptación numerados + lista de riesgos. **Hecho cuando**
cada criterio se puede comprobar con un paso concreto en la interfaz o en la base.

## Etapa 2 — Estructura (cómo se arma)

**Entrada:** el spec aprobado.

1. **Plan por tareas** en orden (en el mensaje si es chico; en `docs/superpowers/plans/`
   si no). Cada tarea: archivos que toca, qué prueba la cubre, cómo se verifica.
2. **Ubicación de cada pieza**, siguiendo el repo:
   - Reglas de negocio → **módulo puro en `lib/<area>/`** (sin red, sin base), con su
     `.test.ts` al lado. Ej.: `lib/properties/commercial-status.ts`, `lib/links/short-link.ts`.
   - Rutas `app/api/**/route.ts` → finas: auth/rol, validación Zod, llamada al módulo,
     persistencia, respuesta. Nada de lógica de negocio suelta adentro.
   - UI → `components/<area>/`; las páginas de `app/(dashboard)/` componen, no calculan.
   - Integraciones externas → `lib/<servicio>/` con **modo de prueba** que no llama al
     servicio real.
   - Emails → `emails/*.tsx` + `lib/email/notifications/`; cada evento tiene SU pieza,
     no se reusa una "parecida".
3. **Base de datos primero:** si hace falta columna/tabla/función/trigger, se escribe la
   migración en `supabase/migrations/` (mirar el directorio para numerar: ya hubo un
   prefijo duplicado), se aplica vía script `pg` (patrón `scripts/apply-*-pg.ts`) y se
   verifica con un `select` ANTES del código que la usa. Reglas: FK a `profiles(id)` con
   `ON DELETE SET NULL`; `upsert` con `onConflict` ⇒ UNIQUE en la base; trigger que
   inserta en otra tabla ⇒ `AFTER`, nunca `BEFORE`; CHECK y catálogo en código se tocan
   juntos; RLS por rol en toda tabla nueva.
4. **Grep de consumidores:** antes de cambiar un nombre, enum, formato o firma, listar
   TODOS los que lo leen (`grep -rn "<nombre>"`) y agregarlos al plan.
5. **Variables de entorno nuevas:** nombre, para qué, y que hay que cargarlas en Netlify.

**Salida:** plan con tareas ordenadas y archivos por tarea. **Hecho cuando** cada tarea
tiene su prueba definida y no hay nombre/enum cambiado sin sus consumidores listados.

## Etapa 3 — Código (buenas prácticas, todas, siempre)

**Entrada:** el plan.

- **TypeScript estricto.** Sin `any`, sin `as` para callar errores, sin `!` salvo con
  comentario del porqué. Tipos de la base desde `lib/supabase/types` (con `Relationships`).
- **Verificación de tipos acotada:** `npx tsc --noEmit -p <tsconfig acotado que extiende
  el raíz e incluye solo lo tocado>`. El raíz se cuelga por iCloud.
- **Lint limpio en lo tocado:** `npx eslint <archivos>`.
- **Nombres en castellano para el negocio** (funciones, variables, tests); en la base se
  respeta la convención existente de cada tabla. Nada de abreviaturas crípticas.
- **Comentarios que explican el POR QUÉ** y qué se rompe si se "arregla" lo que parece
  raro. Ninguno que repita lo que el código ya dice.
- **Validación en el servidor de todo lo que viene de afuera:** navegador, portales,
  webhooks, IA. URLs solo `https://`, hosts comparados exactos (nunca `includes`),
  permutaciones verificadas, texto de terceros jamás dentro de un `<script>`.
- **Permisos:** toda ruta nueva pasa por `requireAuth`/rol; el menú NO es la barrera.
- **Fallos ruidosos:** un parser que no entiende falla y registra; un cron que decide no
  hacer nada deja el motivo escrito; nunca un `catch` vacío.
- **Sin secretos en el código ni en logs.** Solo `process.env`.
- **Frontera servidor→cliente:** ningún componente/ícono/función viaja como prop de un
  Server Component a un Client Component (pantalla en blanco).
- **Nada de IA encadenada en un request:** una etapa por llamada y el cliente muestra
  progreso. Respuestas leídas con un helper tolerante a HTML de error.
- **Commits chicos**, mensaje en castellano que dice el cambio y el porqué, autor
  `Sujupar <redstyle50@gmail.com>` (si no, Netlify no deploya), trailer
  `Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>`.

**Salida:** código en el worktree, tipos y lint limpios en lo tocado. **Hecho cuando** no
queda ningún ítem de la lista sin cumplir en los archivos tocados.

## Etapa 4 — Pruebas (las escribe la misma sesión que escribe el código)

**Entrada:** cada tarea del plan.

1. **TDD para toda lógica de `lib/`:** primero el test que describe el comportamiento
   (nombre en castellano, un caso por `it`), verlo FALLAR, implementar lo mínimo, verlo
   PASAR, limpiar. Sin excepción por "es una línea".
2. **Qué se prueba con qué:**
   - Lógica pura → `vitest` entorno node. Correr con config acotada:
     `npx vitest run --config <config con include de las carpetas tocadas>` (~0,5 s).
     La config raíz rastrea todo el proyecto en iCloud y tarda minutos.
   - Componentes → `.test.tsx` con happy-dom + Testing Library. En frío tarda >60 s en
     cargar (a veces falla el worker la primera vez): reintentar una vez, no cambiar el
     código por eso. `userEvent` sin temporizadores simulados.
   - Render de páginas/emails/PDF → `scripts/<tema>.probe.tsx` con `renderToStaticMarkup`
     (estructura, textos, nada con `opacity:0`).
   - Contra la base y APIs reales → `node --env-file=.env.local --import tsx scripts/<x>.ts`,
     siempre con modos de prueba (`WHATSAPP_TEST_MODE`, modo prueba de email, guard `[TEST`).
   - Overlays/imágenes generadas → renderizar un PNG real y MIRARLO.
3. **Casos borde obligatorios:** vacío, nulo, duplicado, texto con tildes en forma NFD,
   caracteres especiales de regex, fecha futura/pasada, rol sin permiso, red que falla.
4. **Registro:** el resultado de cada corrida (comando + resumen de la salida) se pega en
   el mensaje al dueño. **Nunca** decir "pasan" sin haberlas corrido en esta sesión.

**Salida:** suite verde en lo tocado + lista de casos cubiertos. **Hecho cuando** cada
regla del spec tiene al menos un test que la rompería si se borrara la implementación.

## Etapa 5 — QA (control de calidad antes de tocar producción)

**Entrada:** código con pruebas verdes y commits en la rama.

**5a. Revisión adversarial del código.** Un revisor aparte (`/code-review` o subagente
`feature-dev:code-reviewer`) busca bugs, huecos de seguridad, casos borde, consumidores
olvidados. Si toca auth, inputs de terceros, dinero o mensajes a clientes: además
`/security-review`. Cada hallazgo se VERIFICA antes de aplicarlo (no se acepta a ciegas ni
se descarta sin argumento). Lo aplicado vuelve a la Etapa 4.

**5b. Publicar la rama y abrir el PR.** `git push -u origin <rama>` y `gh pr create --base main`.
Netlify construye la vista previa en
`https://deploy-preview-<N>--inmobiliariadiegoferreyra.netlify.app` (3–6 min; el bot de
Netlify comenta en el PR cuando está lista). Ahí se hace el QA de interfaz: NO en localhost
(Turbopack no arranca por la tilde de la carpeta) ni en producción. Si `gh` no puede crear
el PR (cuenta sin permiso) se avisa al dueño en una línea; mientras tanto se prueba en
producción recién DESPUÉS del deploy, con revert listo.

**5c. QA en la interfaz con el navegador de Claude.** Es un Chrome exclusivo con perfil
propio y login guardado del usuario **"Claude · pruebas"** (rol admin, credenciales en
`.env.local`: `CLAUDE_QA_EMAIL` / `CLAUDE_QA_PASSWORD`; si la sesión venció, se vuelve a
loguear con esas). Ciclo de vida: **se abre al empezar el QA y se cierra cuando el desarrollo
ya está desplegado y verificado**, no antes.
- Abrir: `scripts/navegador-claude.sh abrir <url de la vista previa>`. Estado: `... estado`.
- La herramienta `chrome-devtools` se conecta a él (`--browserUrl http://127.0.0.1:9222`).
  Si dice "browser is already running", la configuración quedó en el perfil default: hay que
  volver a apuntarla al puerto 9222.
- Recorrido mínimo, con evidencia (captura + notas) por cada punto:
  1. Cada pantalla tocada carga y coincide con el spec: ubicación, texto, estado vacío,
     estado de error, estado cargando.
  2. Consola sin errores (`list_console_messages`); red sin 4xx/5xx inesperados
     (`list_network_requests`).
  3. El flujo completo de punta a punta como lo haría el asesor, incluyendo lo que se
     escribe en la base (verificar con `select` después).
  4. Roles: admin, y cada rol que la pantalla distingue (asesor/coordinador/abogado) ve lo
     que corresponde y no más. Para cambiar de rol: `UPDATE profiles SET role=... WHERE
     email='claude.qa@inmodf.com.ar'` y volver a cargar; dejarlo en `admin` al terminar.
  5. Si se tocó navegación o layout: menú colapsado (modo ícono) y viewport de celular
     (`resize_page` a 390×844).
  6. Datos de prueba: todo lo creado lleva `[TEST` en el título/nombre y se borra al
     terminar. La vista previa usa el MISMO Supabase de producción: no hay staging.
     Nunca disparar WhatsApp/email/Meta/portales reales desde el QA.
- **Criterios de aceptación:** se recorren uno por uno y se arma una tabla
  criterio → cómo se probó → resultado. Un criterio en rojo devuelve a la Etapa 3/4.

**Salida:** tabla de criterios toda en verde + hallazgos de revisión resueltos.
**Hecho cuando** no queda ningún criterio sin evidencia y el PR está aprobado por la revisión.

## Etapa 6 — Despliegue y cierre

**Entrada:** QA completo en verde.

1. **Puertas, en este orden, siempre:**
   1. Migraciones aplicadas y verificadas con `select` en el proyecto correcto de Supabase.
   2. Variables de entorno nuevas cargadas en Netlify (avisar al dueño cuáles; él las carga
      en el panel de Netlify, es lo único que no se puede hacer desde acá).
   3. **Merge a `main` y push: lo hace Claude, nunca el dueño** (decisión 2026-09-10).
      `git checkout main && git merge --ff-only <rama> && git push origin main` (o merge del
      PR con `gh pr merge`). Antes: `git diff --name-only origin/main <rama>` tiene que
      listar SOLO archivos propios; si aparece algo ajeno, reconstruir la rama limpia.
   4. Jobs de `pg_cron` que apuntan a rutas nuevas: DESPUÉS de que el deploy esté servido.
2. **Esperar el deploy** (2–5 min; Netlify deploya solo en cada push a `main`) y **humo en
   producción** con el navegador de Claude: repetir el camino principal del cambio en
   `https://inmodf.com.ar`, consola limpia, y confirmar en la base lo que corresponda
   (crons escribiendo, columna presente).
3. **Si algo salió mal:** `git revert -m 1 <merge>` (o del commit) y push. Netlify vuelve
   solo. No se parchea a mano en producción ni se "arregla después".
4. **Cerrar el navegador de Claude:** `scripts/navegador-claude.sh cerrar`.
5. **Cerrar el ciclo:** todo error no obvio, trampa de API o decisión del dueño va a
   `CLAUDE.md` (Síntoma / Causa / Fix / Detección); lo que sirve para futuras sesiones, a la
   memoria. Borrar el worktree (`git worktree remove`).
6. **Reporte al dueño**, en castellano simple, sin jerga: qué se hizo, cómo se verificó
   (con la tabla de criterios), qué quedó pendiente y qué tiene que hacer él (si algo).

**Hecho cuando** producción muestra el cambio, el humo pasó, el navegador está cerrado y
el aprendizaje quedó escrito.

## Ejemplo calibrado: "creame un botón en la ficha de propiedad que la marque como reservada"

| Etapa | Qué se hace, concretamente |
|---|---|
| 0 | Worktree `wt-boton-reservada` desde `origin/main`; leer § Estado comercial en CLAUDE.md. |
| 1 | Reformular: "botón en la ficha para pasar a `reservada` sin ir al menú". Spec de 10 líneas en el mensaje: dónde va, texto, qué roles, qué pasa si ya está reservada, criterios: (1) el botón aparece en la ficha para asesor y admin, (2) al tocarlo la propiedad queda `reservada` y aparece en el historial, (3) abogado no lo ve. Riesgos: usar la ruta propia `commercial-status`, no el PUT genérico. |
| 2 | Plan: (a) reusar `lib/properties/commercial-status.ts` (ya valida transiciones), (b) componente `BotonReservar` en `components/properties/detail/`, (c) llamar `POST /api/properties/[id]/commercial-status`. Sin migración. Grep de `commercial_status` para no romper lectores. |
| 3 | Componente cliente con estado cargando/error, texto en castellano, sin lógica de negocio en la UI. tsc + eslint acotados. |
| 4 | Test del componente (render, click llama la ruta con `reservada`, deshabilitado si ya está reservada). Si hubo que tocar el módulo puro, su test primero. Pegar salida de vitest. |
| 5 | Revisión adversarial; push + PR; en la vista previa con el navegador de Claude: ficha `[TEST`, tocar el botón, ver estado + historial, consola limpia, cambiar rol a abogado y confirmar que no aparece; tabla de 3 criterios en verde; borrar la ficha `[TEST`. |
| 6 | Merge + push a `main`; esperar deploy; humo en producción sobre una ficha `[TEST`; cerrar navegador; reporte al dueño. |

---

## Stack
Next.js 16 + React 19 + TypeScript 5 + Supabase + Resend + Netlify Functions. shadcn/ui (new-york). Recharts para gráficos. @react-pdf/renderer para PDFs cliente.

## Deploy
- Repo privado en GitHub `sujupar/diego-ferreyra-inmobiliaria`.
- Netlify auto-deploya en cada push a `main` (webhook nativo, NO usa GitHub Actions).
- Site ID `b7e73ba5-3bfb-4604-b7bf-353169dd912a`.
- Commit author DEBE ser `Sujupar <redstyle50@gmail.com>` o el deploy falla.
- **Merge de PR:** usar `gh pr merge --rebase`, NUNCA `--squash`/`--merge`: esos dejan el commit de `main` a nombre de `sujupar <...@users.noreply.github.com>` y Netlify NO despliega (pasó con el PR #68 y el #89). Verificar siempre que la página cambió.

## Supabase
- CLI no conecta (auth issue) — el usuario corre SQL en el Dashboard SQL Editor manualmente.
- **PERO las migraciones SÍ se pueden aplicar desde acá (descubierto 2026-07-18):** conexión directa Postgres vía session pooler `aws-0-us-west-2.pooler.supabase.com:5432`, user `postgres.mncsnastmcjdjxrehdep`, password en `SUPABASE_DB_PASSWORD` (.env.local), con `npm i --no-save pg`. Ejemplo: `scripts/apply-plans-migration-pg.ts`. La conexión directa `db.<ref>.supabase.co` es IPv6-only (esta red no tiene ruta IPv6).
- **Management API de Supabase: SÍ anda desde el 2026-10-30.** El dueño generó un token personal nuevo (`SUPABASE_ACCESS_TOKEN` en .env.local; el anterior estaba vencido y daba 401). Sirve para configuración que NO es SQL (claves de firma, ajustes de Auth): `https://api.supabase.com/v1/projects/mncsnastmcjdjxrehdep/...` con `Authorization: Bearer`.
- **OJO: hay más de un proyecto en el Dashboard.** El de la app es `mncsnastmcjdjxrehdep` (= `NEXT_PUBLIC_SUPABASE_URL`). El 2026-07-18 el usuario corrió una migración "en el Dashboard" y la columna no apareció — la corrió en otro proyecto. Verificar siempre contra la API (`select` de la columna) después de una migración manual.
- RLS habilitada granular por rol (admin, dueno, coordinador, asesor, abogado) desde migración `20260505000001_rls_per_role_safe.sql`.

## GHL (GoHighLevel) DECOMISADO — 2026-07-17

- **GHL ya NO es parte de ningún proceso.** Las landings del embudo son 100% propias (`app/(funnels)/tasacion-directa` y `/vsl-clase-propietarios`, dominio público `inmobiliariadiegoferreyra.com` en env `NEXT_PUBLIC_FUNNEL_PUBLIC_URL`), y la conversión entra por `POST /api/funnel/submit` → `create-funnel-lead` (deal + notificación + tarea + Píxel/CAPI dedup). NO reintroducir integraciones GHL.
- Vestigios en cuarentena (no activos): `app/api/webhooks/ghl/form-submission` (GHL dejó de POSTear el 2026-07-02), `app/api/cron/ghl-poll` + `lib/ghl/import.ts` (el job pg_cron `ghl-poll` debe estar **unscheduled** — `SELECT cron.unschedule('ghl-poll');`). Si un lead aparece como `[Importado GHL]` después del decomiso, algo lo re-encendió.
- **Si ese webhook alguna vez se reactivara:** hoy (2026-08-06) sigue ruteando las tasaciones a `notifyDealCreated` (`app/api/webhooks/ghl/form-submission/route.ts`) — el email de "Tasación agendada" que, desde el fix de `fix/email-solicitud-tasacion`, ya NO se usa para el registro de `POST /api/funnel/submit` (ver `### "Solicitud de tasación" ≠ "Tasación agendada"` más abajo). Reactivar el webhook sin cambiar esa línea reintroduciría el bug del email con todos los campos vacíos — habría que rutearlo a `notifyAppraisalRequest` (`lib/email/notifications/appraisal-request.ts`), igual que hace `create-funnel-lead.ts`. No se toca ahora porque el código está en cuarentena.
- **Evento de conversión Meta de AMBOS embudos: `CompleteRegistration`** (los adsets optimizan por COMPLETE_REGISTRATION). NO cambiar a `Lead` — desalinearía el conteo de resultados en Ads Manager. Definido en `TasacionClient.tsx`/`ClaseClient.tsx` (Pixel) y `app/api/funnel/submit/route.ts` (CAPI).

---

## Meta Ads — Arquitectura actual (2026-06-06)

Hay DOS wizards de campaña Meta coexistiendo:

- **`MetaAdsWizard` (v1)**: el original. Hoy solo se usa cuando la propiedad
  YA tiene una campaña no archivada — sirve como panel de gestión
  (Pausar / Reactivar / Archivar / link a Ads Manager).
- **`MetaAdsWizardV2`**: el nuevo flow de 11 etapas. Se usa cuando la
  propiedad NO tiene campaña.

El router está en `app/(dashboard)/properties/[id]/marketing/meta-ads/page.tsx`.

### Flujo del wizard v2 (Business Intelligence)

1. Confirmar datos de la propiedad
2. Recuperar descripción de portal (si está publicada) o generarla
3. Análisis con Gemini Vision (todas las fotos)
4. 3 avatares de comprador (Gemini text). El asesor puede comentar para refinar uno
5. Galería con estrellas: elegir 3 fotos principales
6. Ubicaciones (3 presets — Cercanos / Similares / Toda CABA)
7. **Generación de 12 piezas** = 3 fotos × 2 estilos × 2 formatos (E2.5, 2026-07-24; antes eran 27 con Gemini). Async con polling
8. Videos opcionales
9. Presupuesto en ARS
10. Revisión final
11. Publicar = Campaign + N Ads (1 por par feed/story generado; con E2.5 son 6) + 2 Custom Audiences. Cada Ad usa personalización por ubicación (feed 4:5 + historias/reels 9:16), Instagram asociado y CTA "Ver más" (`WATCH_MORE`).

### Endpoints clave

```
POST   /api/properties/[id]/meta-launch-v2/start
GET    /api/properties/[id]/meta-launch-v2/[jobId]/status
PATCH  /api/properties/[id]/meta-launch-v2/[jobId]/save-input
POST   /api/properties/[id]/meta-launch-v2/[jobId]/generate-batch
POST   /api/properties/[id]/meta-launch-v2/[jobId]/optimize-avatar
POST   /api/properties/[id]/meta-launch-v2/[jobId]/confirm
POST   /api/properties/[id]/meta-launch-v2/[jobId]/cancel
```

### Motor de imágenes de campaña (E2.5, 2026-07-24)

- **Foto de la pieza (Stage A):** **OpenAI `gpt-image-2`** vía `images/edits` con la
  foto REAL como referencia (preserva la propiedad). Calidad `'low'` por default
  (var `AD_IMAGE_OPENAI_QUALITY`): verificada en ~26s (cabe en el maxDuration=60s
  de Netlify), fiel a la propiedad y barata. `'medium'` mide ~65s → NO usar (excede
  el límite). Prompt foto-only, sin texto.
- **Texto de la pieza (Stage B):** overlay VECTORIAL (satori + resvg) → el texto
  NUNCA pasa por IA, cero errores ortográficos. Estilos usados: `editorial_magazine`
  + `hero_full_bleed` (los 2 verificados que llenan 4:5 y 9:16 sin espacio muerto).
  - **Requisitos del texto (usuario, 2026-07-25):** cada pieza muestra un **badge "En venta"**
    (o "En alquiler"/"Alquiler temporario" según `operation_type`) bien visible (`operationBadge()`
    en `ad-image-templates.tsx`, en editorial + hero), y el **tipo capitalizado** ("Departamento",
    nunca "departamento": `normalizePropertyTypeLabel` en el token + en el fallback de headline del
    runner). El token `operationLabel` sale de `operationLabelFor(property.operation_type)`.
  - **Gotcha layout:** el `hero_full_bleed` tenía un bloque de texto de **altura FIJA** → con titular
    de 2 líneas el precio se **superponía**. Fix: el bloque se ancla abajo (`bottom`) y **crece con el
    contenido** (sin `height`, con `paddingTop` para el fade del degradado). Verificar SIEMPRE los
    cambios de overlay renderizando un PNG real y MIRÁNDOLO: `scripts/render-ad-overlay-test.ts`
    (editorial+hero × feed+story) — satori no avisa de superposiciones, hay que verlas.
- **Cache:** la foto mejorada se cachea en Storage (`social-carousels/ad-enhanced/{jobId}/r{idx}.jpg`)
  por foto de origen → OpenAI corre **~3 veces por campaña** (1 por foto), no 12. Un
  reintento NO regenera lo hecho. Rollback: `AD_IMAGE_ENGINE=gemini` (V2 con Gemini)
  o `=legacy` (v1 all-in-one). Motor pluggable en `lib/marketing/ad-image-generator-v2.ts`.
- **OJO:** los 4 templates `split_photo_info`, `color_overlay_solid`, `minimalist_whitespace`,
  `typography_dominant` tienen bugs de satori (undefined/`display`) o dejan espacio
  muerto en 9:16 — NO usarlos en `STYLE_DUO` sin arreglarlos y re-renderizar antes.

### Modelos de Gemini (texto/visión; imagen migrada a OpenAI arriba)

- **Vision (análisis de fotos):** `gemini-2.5-flash` (var: `GEMINI_VISION_MODEL`)
- **Text (avatares + copy):** `gemini-2.5-flash` (var: `GEMINI_TEXT_MODEL`)
- **Image (legacy, solo si `AD_IMAGE_ENGINE=gemini|legacy`):** **`gemini-2.5-flash-image`** (var: `GEMINI_IMAGE_MODEL`)
  - **OJO 1:** `gemini-2.5-flash-image-preview` NO existe (404). El nombre correcto
    es `gemini-2.5-flash-image` (sin `-preview`). Verificado empíricamente 2026-06-06.
  - **OJO 2 (2026-06-08):** `gemini-2.0-flash` fue deprecado. El probe a
    `/v1beta/models/gemini-2.0-flash:generateContent` responde
    `404 NOT_FOUND — "This model models/gemini-2.0-flash is no longer
    available. Please update your code to use a newer model"`. Reemplazado
    en código por `gemini-2.5-flash` (sucesor canónico). Si en Netlify las
    env vars `GEMINI_TEXT_MODEL` / `GEMINI_VISION_MODEL` quedaron con
    `gemini-2.0-flash`, **borrarlas** (para que use el default del código)
    o actualizarlas a `gemini-2.5-flash`. Verificable con
    `GET /api/marketing/diag-gemini`.
- Todos requieren `GEMINI_API_KEY` en Netlify env vars.
- El modelo de imagen requiere billing habilitado en el proyecto Google AI Studio.

### Costos

- Imágenes: gracias al cache, **~3 llamadas a `gpt-image-2` `'low'` por campaña**
  (1 por foto de origen), no 12 — las otras 9 piezas solo hacen overlay vectorial
  (gratis). El costo por campaña = 3 × lo que OpenAI cobre por `gpt-image-2` `'low'`
  (mucho menos que las 27 generaciones Gemini de antes). Verificar el precio real
  en la cuenta OpenAI — no está hardcodeado acá.
- Optimizar avatar con comentario: ~$0.01 cada vez (Gemini text).

### Tablas relacionadas

- `meta_launch_jobs` — estado del proceso multi-etapa. UNIQUE PARTIAL en property_id WHERE status IN ('analyzing','awaiting_user_input','generating','awaiting_confirm','publishing') previene jobs paralelos.
- `property_meta_campaigns` — campañas creadas (UNIQUE PARTIAL en property_id WHERE status<>'archived' previene duplicados de Meta)
- `property_meta_audiences` — Custom Audiences creados al lanzar
- `property_ad_assets` — cache de imágenes generadas (incluye `storage_url`, `photo_source_index`, `composition_variant`, `launch_job_id`)

### Migraciones que el usuario debe ejecutar manualmente

```
20260523000001_ad_assets.sql                — cache base
20260527000001_meta_campaign_lock.sql       — anti-duplicado de campañas
20260606000001_meta_business_intelligence.sql — wizard v2
```

---

## Operational Gotchas / Lessons Learned

### Postgres triggers que insertan en otra tabla con FK al row actual

- **Symptom:** `POST /api/deals` devolvía 500 al "Coordinar Tasación". En logs: foreign key violation sobre `deal_stage_history.deal_id`. También afectaba a cualquier flow que hiciera UPDATE de `deals.stage`.
- **Root cause:** El trigger `trg_deals_stage_change` (migración `20260518000002_deal_stage_history.sql`) era `BEFORE INSERT OR UPDATE OF stage` y dentro hacía `INSERT INTO deal_stage_history (deal_id, ...) VALUES (NEW.id, ...)`. En `BEFORE INSERT` el row aún no está persistido en la tabla original, así que el FK `deal_stage_history.deal_id REFERENCES deals(id)` falla con violación. Bonus: la tabla `deal_stage_history` solo tenía política RLS SELECT, no INSERT → segundo bloqueo.
- **Fix:** Split en 2 triggers (migración hotfix `20260520000001_fix_deal_stage_history_trigger.sql`):
  1. `BEFORE INSERT OR UPDATE OF stage` → solo modifica `NEW` para poblar columnas `*_at` del propio deal.
  2. `AFTER INSERT OR UPDATE OF stage` → inserta en `deal_stage_history` cuando el deal ya existe. Marcado `SECURITY DEFINER` para bypass de RLS.
  Además, agregar política `FOR INSERT TO authenticated WITH CHECK (true)` en `deal_stage_history` como defense-in-depth.
- **Regla general:** Si un trigger necesita escribir en otra tabla con FK al row del trigger, ESE INSERT debe ir en un trigger `AFTER`, nunca en `BEFORE`. Si el trigger BEFORE también necesita modificar `NEW`, separar en dos triggers/funciones — no combinarlos.
- **Detection:** Antes de declarar completa cualquier migración con trigger nuevo en tabla mutable (`deals`, `contacts`, `properties`, `appraisals`), hacer un INSERT real desde el flow de la app (no solo SQL Editor) y confirmar que no devuelve 500. Si el trigger escribe en otra tabla, verificar también que esa tabla tiene política RLS apropiada para el operation type.

### Métricas del embudo CRM: definir QUÉ origin contar

- **Symptom:** El usuario reportó que `/metrics` mostraba números "exagerados" del embudo CRM (3-5x los reales del pipeline). El conteo de "solicitudes de tasación" no coincidía con lo que veía en el CRM por la misma fecha.
- **Root cause:** La vista `vw_funnel_daily` original contaba `appraisal_requests` como cualquier deal con `origin IS DISTINCT FROM 'clase_gratuita'`. Eso incluía `origin='referido'` (cargados manualmente), `origin='historico'` (data heredada pre-sistema), `origin='comprador'` (otro pipeline), `origin=NULL` (deals creados desde la UI sin marcar origen). Ninguno de esos es "solicitud de tasación del embudo de marketing", pero todos sumaban.
- **Fix:** Migración `20260520000004_funnel_definitions_fix.sql` restringió:
  - `appraisal_requests` → solo `origin = 'embudo'` (registros vía GHL form de "Tasación Directa").
  - Eventos del embudo (agendadas, visitas, entregadas, captadas, perdidas) → solo deals con `origin IN ('embudo','clase_gratuita')` (los del funnel medible, no referidos/históricos/comprador).
- **Regla general:** Antes de definir una métrica del embudo, decidir QUÉ valores de `origin` cuentan. `IS DISTINCT FROM X` raramente es lo correcto — usar enumeración explícita (`origin = 'embudo'` o `origin IN (...)`).
- **Detection:** Si los números del dashboard difieren del CRM en >30%, primero correr:
  ```sql
  SELECT origin, COUNT(*) FROM deals GROUP BY origin ORDER BY COUNT(*) DESC;
  ```
  Y revisar si la vista incluye orígenes que no deberían contar.

### Postgres: cambiar return type de una función requiere DROP previo

- **Symptom:** `ERROR: 42P13: cannot change return type of existing function` al correr una migración que usa `CREATE OR REPLACE FUNCTION` sobre una función ya existente cuyo `RETURNS TABLE` cambió.
- **Root cause:** `CREATE OR REPLACE` solo permite cambiar el cuerpo, no la signature. Si cambia el tipo de retorno (nueva columna, tipo distinto, etc.), Postgres rechaza el reemplazo.
- **Fix:** Hacer `DROP FUNCTION IF EXISTS fn_name(arg_types) CASCADE;` ANTES del `CREATE`. Si la función es usada por otra (ej. `RETURNS SETOF vista`), el CASCADE las dropea — recordá recrearlas también.
- **Detection:** Cualquier migración que toque una función ya existente y modifique su `RETURNS TABLE (...)` o tipo escalar debe llevar `DROP FUNCTION` arriba.

### Meta Ads: medir "Visitas a la página", no "Clics"

- **Symptom:** Las métricas Meta del dashboard mostraban "clics" pero el usuario quiere medir cuántas personas LLEGARON a la landing — son cosas distintas.
- **Root cause:** Meta API expone tanto `clicks` (raw click events, incluye rebotes pre-carga) como el action `landing_page_view` (página efectivamente cargada). El código contaba solo `clicks`.
- **Fix:** Migración `20260520000003_meta_ads_landing_page_views.sql` agregó columna `landing_page_views`. `lib/marketing/meta-ads.ts` (función `parseInsight`) y las 4 Netlify Functions extraen `actions.find(a => a.action_type === 'landing_page_view')`. La RPC `get_meta_funnel_by_campaign` ahora devuelve LPV y recalcula CTR como `LPV/impressions`. El componente `CampaignBreakdown.tsx` muestra "Visitas a la página" en la columna que antes era "Clics".

### Supabase upsert con `onConflict` requiere UNIQUE constraint

- **Symptom:** Métricas de Meta Ads aparecían infladas en rangos multi-día del dashboard `/metrics`. Filtro "Ayer" mostraba números correctos pero "Últimos 7/30 días" o "Mes corriente" daban valores absurdos (suma de filas duplicadas).
- **Root cause:** El cliente Supabase JS interpreta `.upsert(rows, { onConflict: 'col_a,col_b' })` como "si existe conflicto en esa combinación de columnas, UPDATE, si no INSERT". Pero **requiere que esa combinación tenga UNIQUE constraint en la DB**. Sin la constraint, Postgres no detecta conflicto → upsert se comporta como INSERT puro → duplicados se acumulan. Esto fue invisible mucho tiempo porque 3 scheduled functions (daily/weekly/monthly report) escriben en `meta_ads_daily` cada una.
- **Fix:** Cada vez que agregues `.upsert(..., { onConflict: 'X' })`, confirmá con un SELECT en `pg_constraint` que existe la UNIQUE correspondiente. Si no, agregarla. Migración `20260520000002_meta_ads_daily_dedup.sql` agregó constraints faltantes en `meta_ads_daily(date, campaign_id)`, `ghl_pipeline_daily(date, pipeline_id, stage_id)`, `ghl_commercial_actions_daily(date)`.
- **Detection:** Si un dashboard muestra métricas que duplican o triplican el valor real cuando ampliás el rango, primero ejecutar:
  ```sql
  SELECT col_a, col_b, COUNT(*) FROM tabla
  GROUP BY col_a, col_b HAVING COUNT(*) > 1 LIMIT 20;
  ```

### Email stack 100% Resend (no Gmail/nodemailer)

- **Symptom:** Si por error se vuelve a usar nodemailer/Gmail, los emails no llegan o caen en spam.
- **Root cause:** Migración a Resend completada 2026-04-24 (commits ff3c90f + f9e4dd8). Dominio configurado con SPF/DKIM en Resend: `inmodf.com.ar`.
- **Fix:** Usar siempre el helper `lib/email/resend-client.ts` (`sendEmail()`) que envuelve Resend SDK + idempotencia + test mode. Variables de entorno requeridas: `RESEND_API_KEY`, `EMAIL_FROM_DEFAULT`, `EMAIL_FROM_INVITATIONS`, `EMAIL_FROM_REPORTS`, `EMAIL_REPLY_TO`.

### Netlify Functions no pueden importar `@/`-aliases

- **Symptom:** Build de Netlify Functions falla con "Cannot find module '@/lib/...'".
- **Root cause:** Las functions en `netlify/functions/*.mts` se bundlean con esbuild aparte de Next.js — el `tsconfig.paths` no aplica.
- **Fix:** Inlinear el código necesario dentro del archivo `.mts`. Si hay duplicación con `lib/`, documentar "mantener sincronizado" en comentario. Ejemplo concreto: `_excelTable()` y `_fetchFunnelMetrics()` están inlineados en cada `scheduled-*-report.mts` aunque existen en `lib/email/reports/excel-table-builder.ts`.

### Scraper proxy obligatorio (ScraperAPI, no Puppeteer)

- **Symptom:** Scraping directo desde Netlify falla con 403 / captcha / IP bloqueada en portales (MercadoLibre, Argenprop, ZonaProp).
- **Root cause:** Los portales rate-limitan IPs de cloud providers. Puppeteer también — además es muy pesado para Netlify Functions.
- **Fix:** Usar `fetch` plano + ScraperAPI proxy (`SCRAPER_API_KEY` env var). NO reintroducir Puppeteer ni `serverExternalPackages: ['puppeteer']` en `next.config.ts`.

### File names con Unicode U+202F (narrow no-break space)

- **Symptom:** Operaciones de FS sobre archivos en `public/pdf-assets/monthly-data/` fallan en bash (path mismatch).
- **Root cause:** Algunos archivos viejos tienen ` ` en el nombre (espacio no rompible angosto). Bash glob no lo matchea sin escapado.
- **Fix:** Usar Python para listar/renombrar esos archivos. Nombres estandarizados nuevos sí están sin Unicode: `stock-departamentos.png`, `escrituras-caba.png`, `datos-barrio.png`, `tipos-propiedades.png`.

### Meta Marketing API: `is_adset_budget_sharing_enabled` es obligatorio al crear Campaigns

- **Symptom:** `POST /act_XXX/campaigns` devuelve `Meta 400 — Invalid parameter — error_subcode 4834011 — "Debes indicar True o False en el campo is_adset_budget_sharing_enabled"`.
- **Root cause:** Meta actualizó la API en 2025 — cualquier Campaign que no use CBO (Campaign Budget Optimization, i.e. budget a nivel Campaign) ahora debe especificar explícitamente este campo. Antes era inferido.
- **Fix:** En `lib/marketing/meta-campaign-builder.ts` agregar `is_adset_budget_sharing_enabled: false` al body del POST de campaign cuando el budget está a nivel adset (nuestro caso default). Si en el futuro querés CBO entre múltiples adsets, mover el `daily_budget` a la Campaign y poner `true`.
- **Detection:** Antes de declarar una integración Meta completa, hacer un test end-to-end real de creación de Campaign — no solo unit tests del builder.

### Gemini Image: el modelo `-preview` NO existe — usar GA sin sufijo

- **Symptom:** Generación de imágenes con Gemini cae siempre a fallback silencioso (foto cruda). Los logs muestran `[ad-image-gen] Gemini 404: models/gemini-2.5-flash-image-preview is not found for API version v1beta`.
- **Root cause:** El nombre `gemini-2.5-flash-image-preview` NO existe. Google nunca tuvo ese sufijo `-preview` público. El modelo GA correcto es `gemini-2.5-flash-image` (apodo "Nano Banana"). Verificado empíricamente 2026-06-06 con curl directo a la API.
- **Fix:** En `lib/marketing/ad-image-generator.ts` y `GEMINI_IMAGE_MODEL` env var, usar `gemini-2.5-flash-image`.
- **Verificación rápida sin código:**
  ```bash
  curl -s -X POST "https://generativelanguage.googleapis.com/v1beta/models/<NOMBRE>:generateContent?key=$GEMINI_API_KEY" \
    -H "content-type: application/json" \
    -d '{"contents":[{"parts":[{"text":"hi"}]}]}'
  ```
  Si responde 404 NOT_FOUND, el nombre del modelo está mal. Si responde 400 INVALID_ARGUMENT, hay otro error pero el modelo SÍ existe.
- **Atención:** los modelos de imagen de Gemini requieren billing habilitado en el proyecto Google AI Studio. Las llamadas de TEXTO funcionan en free tier, las de IMAGEN no.

### Meta: multi-texto y personalización por ubicación son EXCLUYENTES (subcode 1885878)

- **Symptom:** `POST /act_XXX/adcreatives` devuelve `400 code 100 subcode 1885878 — "No se pueden aplicar varios activos bodies a la regla N (número de prioridad...) en la lista de activos del anuncio"`.
- **Root cause:** en `asset_feed_spec`, si hay `asset_customization_rules` (nuestro caso: feed 4:5 + story 9:16), Meta admite **UN SOLO** `bodies` y **UN SOLO** `titles`. Los 5 textos principales que permite Meta son del creative SIN reglas de personalización.
- **Verificado empíricamente 2026-07-27** con `scripts/validate-meta-creative-payload.ts` (usa `execution_options:['validate_only']` → no crea nada):
  - `5 bodies / 5 titles` + reglas → ❌ 1885878
  - `1 body / 5 titles` + reglas → ❌ 1885878 (también aplica a titles)
  - `5 bodies / 1 title` + reglas → ❌ 1885878
  - `1 body / 1 title` + reglas → ✅
  - `5 bodies / 5 titles` SIN reglas → ✅
- **Decisión vigente:** se mantiene la personalización por ubicación (E2.5) → 1 texto por anuncio, y la variedad de copy se logra con **un texto DISTINTO por anuncio** (6 anuncios = 6 textos). Constante `MAX_TEXTS_WITH_CUSTOMIZATION = 1` en `meta-campaign-builder.ts`; `pickWindow()` reparte el pool de 10 textos sin que dos anuncios compartan el mismo.
- **Si alguna vez se quiere rotación de 5 textos dentro de un anuncio:** hay que RENUNCIAR a `asset_customization_rules` (una sola imagen para todos los placements).

### Lista de exclusión "DF · EXCLUIR Pidieron tasación" — se reemplaza sola (2026-11-26, PR #93)

- **Qué es:** público de lista de clientes `120248925449950656`, excluido en Validados, Pruebas y Remarketing de tasación. Job pg_cron `meta-exclusion-sync` (06:30 UTC) → `/api/cron/meta-exclusion-sync` → `POST /{público}/usersreplace` con todos los que pidieron tasación por el embudo o tuvieron una coordinada (cualquier origen), sin pruebas. Reglas y formato en `lib/marketing/exclusion-pidieron-tasacion.ts`.
- **El formato NO se toca:** email en minúsculas y `549` + `phone_norm`, SHA-256. Es el de la carga manual del 25/11; si cambia, Meta deja de reconocer a los que ya estaban y el reemplazo los SACA.
- **Freno:** con 0 personas o una caída de más del 20 % contra la última corrida buena no reemplaza y anota el motivo. Para una baja legítima: `?forzar=1` con el secreto. `?simular=1` calcula sin llamar a Meta.
- **Trampa — `code 2650 / subcode 1870145` "Failed to update the custom audience":** Meta todavía está procesando un reemplazo anterior (`operation_status.code = 300` "Actualizando", puede durar más de una hora). No acepta otro mientras tanto. No es un error del código: esperar a `operation_status.code = 200` y reintentar. Una corrida por día no choca consigo misma; choca si alguien reemplaza a mano el mismo día.
- **Editar el targeting de un conjunto por API vuelve a revisar sus anuncios:** el 25/11, sumar esta exclusión dejó a `ADNEW · VID03` y `ADNEW · VID06` "Actualización necesaria" con `4017029 "You do not have access to the WhatsApp Business Phone Number"` (el token de la plataforma no tiene ese número). Se arreglan publicándolos a mano desde el Administrador. Antes de tocar un conjunto por API, avisar que esos anuncios se van a caer.
- **Detection:** `SELECT run_at, added, num_received, error FROM funnel_meta_sync_log WHERE stage='excluir_pidieron_tasacion' ORDER BY run_at DESC LIMIT 5;` — la última fila sin error tiene que ser de hoy.

### Meta: un anuncio que falla NO debe matar al lote (campaña de 3 de 6) — fix 2026-07-27

- **Symptom:** campaña publicada con **3 anuncios en vez de 6** (aparecían "Ad 6", "Ad 5", "Ad 1"), y al reintentar `400 subcode 3858798 "El contenido de anuncio ya existe"`.
- **Root cause (doble):** (1) `runWithConcurrency` propaga el throw → un creative rechazado abortaba el `Promise.all`, pero los ads ya creados en paralelo quedaban vivos en Meta y `ad_ids` nunca se persistía. (2) Los creatives de un intento fallido NO se borran; el reintento armaba payloads idénticos → Meta los rechaza como duplicados.
- **Fix:** cada variante se crea AISLADA (try/catch por variante, `attemptVariant`), con **reintento único** y un `ad_ref` único (`{campaignId}-v{i}[-r{attempt}]`) que viaja en el link, en `url_tags` y en el nombre del creative → nunca choca con su gemelo. `mergeVariantOutcomes()` (función pura, testeada) combina ambas pasadas preservando el orden.
- **Reglas nuevas:** una campaña INCOMPLETA nunca se activa sola (`failedVariants.length === 0` es condición para `activateCampaign`) y queda `paused`; el detalle se persiste en `property_meta_campaigns.last_error` y `meta_launch_jobs.error_message`; el panel V1 bloquea "Reactivar" sobre una parcial (409 `PARTIAL_CAMPAIGN`, salvo `force:true`).
- **Detection:** si en Ads Manager hay menos anuncios que piezas generadas, mirar `last_error` de `property_meta_campaigns` (ahí queda "Publicación parcial: N/M...").

### Meta CTA de los anuncios = `WATCH_MORE` ("Ver más") — decisión del usuario 2026-07-25

- **Decisión vigente:** el CTA de los ads es **`WATCH_MORE` → "Ver más"** (`AD_CTA_TYPE` en `lib/marketing/meta-campaign-builder.ts`). El usuario lo eligió porque muestra más del título del aviso.
- **Verificado empíricamente (2026-07-25):** contra la creencia previa ("WATCH_MORE solo aplica a video"), Meta **SÍ acepta `WATCH_MORE` para link ads con imagen** vía `asset_feed_spec` (creative creado status 200, `call_to_action_types:["WATCH_MORE"]` conservado). La UI de Meta también lo ofrece como opción para estos avisos.
- **Otros valores canónicos con traducción es-AR** (por si se cambia): `LEARN_MORE`→"Más información", `CONTACT_US`→"Contactarnos", `BOOK_NOW`→"Reservar", `SIGN_UP`→"Registrarse", `SHOP_NOW`→"Comprar ahora", `GET_QUOTE`→"Obtener presupuesto", `DOWNLOAD`→"Descargar", `WHATSAPP_MESSAGE`→"Enviar WhatsApp". Evitar `SEE_MORE`/`VIEW_MORE` (no canónicos → salen crudos en inglés).

### Bug productor/consumidor: el confirm buscaba `feed_square` (que E2.5 ya no genera) — 2026-07-25

- **Symptom:** una campaña publicada quedó con **1 solo anuncio, con la foto CRUDA, 1 copy, sin Instagram, CTA "Más información"** — en vez de 6 ads con las imágenes generadas (caso Villa Pueyrredón, job `c317c14d`).
- **Root cause (evidencia dura en DB):** el generador E2.5 (`ad-image-async-runner.ts`) produce 12 piezas en formatos **`feed_vertical` (4:5) + `story_vertical` (9:16)** — NUNCA `feed_square`. Pero el consumidor (`confirm/route.ts`) seguía filtrando `property_ad_assets.format = 'feed_square'` → **0 piezas** → `preGeneratedImageHashes=[]` → `variantCount` colapsa a **1** → el builder cae al generador legacy/foto cruda. Clásico "se refactorizó el productor y se olvidó el consumidor".
- **Fix (código, 2026-07-25):** el confirm ahora lee `feed_vertical`+`story_vertical` y los **EMPAREJA** por `(photo_source_index, composition_variant)` → `preGeneratedPairs` (feed 4:5 + story 9:16). Cada par → 1 ad con **personalización por ubicación** (`asset_feed_spec`: `asset_customization_rules` [story→9:16] + **regla default OBLIGATORIA con `customization_spec:{}` vacío**, sino Meta rechaza subcode 1885923). 6 pares → 6 ads. `buildCreativePayload()` en el builder arma el creative; con `pair` usa asset_feed_spec, sin pair cae al link ad de 1 imagen. Ambos caminos ahora **asocian Instagram** (`object_story_spec.instagram_user_id`, resuelto por `getInstagramActorId()` desde la Página o env `META_INSTAGRAM_ACTOR_ID`) y usan `WATCH_MORE`.
- **Regla general:** ante un cambio de nombres/enum en un productor (formatos, tipos), grepear TODOS los consumidores (`grep -rn "feed_square"`). Y antes de declarar completa una campaña, verificar en Meta que el nº de ads y las imágenes coinciden con lo generado (no confiar en "status published").
- **Reparación de campañas ya publicadas mal:** `scripts/repair-villa-pueyrredon-ads.ts` (modos test/build/inspect) — recrea los ads correctos sobre el adset existente y archiva el roto. Patrón reutilizable si aparece otra campaña vieja con el bug.

### Meta geo_locations: NO mezclar `custom_locations` con `countries`

- **Symptom:** `POST /act_XXX/adsets` devuelve `Meta 400 — subcode 1487756 — "No se pueden usar los lugares — Algunos de tus lugares se superponen"`.
- **Root cause:** Meta detecta superposición cuando especificás un `custom_locations` (lat/lng + radio) y al mismo tiempo `countries: ['AR']`. El radio ya está dentro de AR — Meta considera redundante incluir el país.
- **Fix:** Usar UNO solo. Para targeting con radio alrededor de la propiedad: solo `custom_locations`. Para targeting país-entero: solo `countries`. Nunca ambos en el mismo `geo_locations`.
- **Detection:** Si AdSet falla con subcode 1487756, hay `custom_locations` + `countries` simultáneos.

### Meta `age_min` y `age_max` con `advantage_audience=1` tienen rango restringido

- **Symptom 1:** `POST /act_XXX/adsets` devuelve `Meta 400 — subcode 1870188 — "Edad mínima supera el límite"`.
- **Symptom 2:** Idem con `subcode 1870189 — "Edad máxima está por debajo del límite permitido"`.
- **Root cause:** Cuando `advantage_audience=1`, Meta trata la edad como sugerencia y la expande automáticamente. Impone límites estrictos en lo que podés especificar:
  - `age_min ≤ 25` (sino sube el suelo)
  - `age_max ≥ 65` (sino baja el techo)
- **Fix:** En el builder, después de resolver el spec (sea automático o `targetingOverride` del wizard), aplicar `age_min = min(actual, 25)` y `age_max = max(actual, 65)`. Las edades del buyer persona se mantienen como hint dentro de esos límites.
- **Detection:** Si AdSet falla con 1870188 o 1870189, hay valores fuera del rango permitido por Advantage+.
- **Trampa típica:** un fix en el builder para `decideTargeting()` no aplica si el wizard pasa `targetingOverride` con sus propios valores. Aplicar el cap **después** de resolver el spec final, no antes.

### Meta `targeting_automation.advantage_audience` es obligatorio en AdSets desde 2024-2025

- **Symptom:** `POST /act_XXX/adsets` devuelve `Meta 400 — subcode 1870227 — "Se requiere la marca de público Advantage — Para crear el conjunto de anuncios, debes activar o desactivar la función de público Advantage"`.
- **Root cause:** Meta ahora exige que cada AdSet declare explícitamente si Advantage Audience (machine learning para expandir el público) está activado (`1`) o desactivado (`0`). Sin este campo, el AdSet no se puede crear.
- **Fix:** En el spec de targeting agregar `targeting_automation: { advantage_audience: 1 }`. Para campañas de conversion (OFFSITE_CONVERSIONS) tiene sentido `1` — Meta aprende quién convierte y busca gente similar. Para campañas con targeting muy específico que no querés que Meta toque, usar `0`.
- **Detection:** Si AdSet falla con subcode 1870227, falta `targeting_automation.advantage_audience`.

### Meta `optimization_goal` debe coincidir con `destination_type`

- **Symptom:** `POST /act_XXX/adsets` devuelve `Meta 400 — subcode 2490408 — "El objetivo de rendimiento no está disponible — No puedes usar el objetivo de rendimiento seleccionado con tu objetivo de campaña"`. El `blame_field_specs` apunta a `optimization_goal`.
- **Root cause:** Meta restringe qué optimization_goals son compatibles con qué destination_type:
  - `destination_type: 'WEBSITE'` → usar `optimization_goal: 'OFFSITE_CONVERSIONS'`. Meta optimiza para personas más propensas a generar el evento del Pixel definido en `promoted_object.custom_event_type`.
  - `destination_type: 'ON_AD'` (Instant Forms nativos) → usar `optimization_goal: 'LEAD_GENERATION'`.
  - Mezclar WEBSITE + LEAD_GENERATION rompe — LEAD_GENERATION solo aplica a Instant Forms.
- **Fix:** Para campañas que mandan tráfico a landing externa: `optimization_goal: 'OFFSITE_CONVERSIONS'` + `destination_type: 'WEBSITE'` + `promoted_object: { pixel_id, custom_event_type: 'LEAD' }`.
- **Detection:** Si AdSet falla con subcode 2490408 y `blame_field_specs: [["optimization_goal"]]`, hay incompatibilidad goal/destination.

### Meta `promoted_object` con `destination_type=WEBSITE` requiere `custom_event_type`

- **Symptom:** `POST /act_XXX/adsets` devuelve `Meta 400 — subcode 1885014 — "Objeto promocionado no válido — El objeto promocionado que especificaste tiene una combinación no válida de parámetros"`.
- **Root cause:** Para AdSets con `destination_type: 'WEBSITE'` + `optimization_goal: 'LEAD_GENERATION'`, Meta exige que `promoted_object` tenga TANTO `pixel_id` COMO `custom_event_type`. El `custom_event_type` le dice a Meta cuál evento del Pixel/CAPI cuenta como conversión.
- **Fix:** Pasar `promoted_object: { pixel_id: META_PIXEL_ID, custom_event_type: 'LEAD' }`. Valores válidos de custom_event_type: `'LEAD'`, `'PURCHASE'`, `'COMPLETE_REGISTRATION'`, `'VIEW_CONTENT'`, `'ADD_TO_CART'`, etc. Para inmobiliaria → siempre `'LEAD'`.
- **Detection:** Si AdSet falla con subcode 1885014, probablemente el promoted_object está incompleto.

### Meta `bid_strategy` debe ir en el AdSet (no en Campaign) cuando el budget es a nivel AdSet

- **Symptom 1:** `POST /act_XXX/adsets` devuelve `Meta 400 — subcode 2490487 — "Se requiere un importe o limitaciones de puja para la estrategia"` cuando no especificás `bid_strategy` en ningún lado.
- **Symptom 2:** `POST /act_XXX/campaigns` devuelve `Meta 400 — subcode 1885737 — "Campaña sin presupuesto. Agregá uno para editar la estrategia de puja"` cuando ponés `bid_strategy` en la Campaign pero el budget está en el AdSet.
- **Root cause:** Meta exige que `bid_strategy` y `daily_budget`/`lifetime_budget` vayan **en la misma entidad**. Si usás CBO (budget en Campaign), ambos van en Campaign. Si usás budget a nivel adset (nuestro caso), ambos van en AdSet. Mezclar entidades rompe.
- **Fix:** En `lib/marketing/meta-campaign-builder.ts`:
  - NO especificar `bid_strategy` en el POST de Campaign.
  - Sí especificar `bid_strategy: 'LOWEST_COST_WITHOUT_CAP'` en el POST de AdSet (junto al daily_budget).
- **Detection:** Si ves errores de "bid amount required" o "campaña sin presupuesto", probablemente el `bid_strategy` está en el lugar equivocado.

### Meta interest IDs hardcoded se deprecan — NO usarlos en targeting fijo

- **Symptom:** `POST /act_XXX/adsets` devuelve `Meta 400 — error_subcode 1487079 — "Especificación de segmentación no válida — El interés con el identificador XXXXX no es válido"`.
- **Root cause:** Meta deprecá interest IDs periódicamente sin avisar. Ej: `6003315098934` ("Property") fue invalidado en 2026. Cualquier AdSet que lo incluya falla entero.
- **Fix:** No hardcodear interest IDs. Targeting con geo + age + publisher_platforms ya tiene muy buen alcance para inmobiliaria. Si necesitás interests, hacelo dinámico via `GET /search?type=adinterest&q=...` (Targeting Search API) y cacheá el resultado por 24h.
- **Detection:** Si AdSet falla con subcode 1487079, alguno de los interests/behaviors hardcoded está deprecado.

### Meta `/adimages?url=` requiere capability avanzada — usar multipart bytes

- **Symptom:** `POST /act_XXX/adimages?url=<URL>` devuelve `Meta 400 — (#3) Application does not have the capability to make this API call — type: OAuthException`.
- **Root cause:** El endpoint `/adimages` tiene dos modos: (a) `?url=<URL>` donde Meta descarga la imagen desde su servidor (requiere capability "Marketing API Standard Access" en Advanced Access), y (b) multipart bytes donde nosotros descargamos y subimos. La mayoría de las apps de Meta no tienen Advanced Access aprobado por App Review, así que el modo (a) falla con error code 3.
- **Fix:** Implementar el upload con bytes multipart. Descargar la imagen con `fetch`, convertir a `Buffer`, mandar como `FormData` con field `access_token` + un field cuyo nombre es el filename y cuyo valor es el `Blob`. Soporta jpeg/png/gif/webp.
- **Detection:** Si Campaign + AdCreative funcionan pero falla al subir imágenes, mirar el subcode/code del error. `code: 3` típicamente significa "tu app necesita una capability más avanzada para esta llamada específica".

### properties.status: el CHECK original no incluía 'descartada'

- **Symptom:** `UPDATE properties SET status='descartada'` (el descarte de la app y el archivado de fusiones) falla con `23514 check_violation`.
- **Root cause:** la tabla `properties` fue creada fuera de migraciones con un CHECK de status que no contempla `'descartada'`, aunque la app lo usa como valor oficial de descarte (`PUT /api/properties/[id]`).
- **Fix:** migración `20260713000001_properties_status_descartada.sql` recrea el CHECK con la lista completa de STATUS_LABELS (incluye `descartada`). Si aparece un status nuevo en la app, actualizar TAMBIÉN el CHECK.
- **Fusión de duplicados (2026-07-13):** las fichas duplicadas del import CSV se fusionaron (deal/contacto/tasación → la copia publicada; la vieja queda `status='descartada'` con address `[FUSIONADA-><id8>] ...`). Script reutilizable de linkeo mapa→propiedad: `scripts/backfill-map-property-links.ts`. Evidencia usada para NO fusionar: posting IDs de ZonaProp distintos = avisos/propiedades distintas (Agüero 950 Palermo vs Balvanera; G. Mistral 2750 vs 2751).

### "Solicitud de tasación" ≠ "Tasación agendada" (emails del embudo)

- **Symptom:** por cada registro en la landing de tasación llegaba un email "Tasación agendada: …" con Barrio/Fecha/Hora/Tipo en `—` y "Asesor: Sin asignar".
- **Root cause:** `createFunnelLead` reusaba `notifyDealCreated`, que es la pieza de una tasación YA COORDINADA (muestra fecha, hora, tipo y asesor). Un registro del embudo no tiene nada de eso todavía.
- **Fix (2026-07-30):** `lib/email/notifications/appraisal-request.ts` (`notifyAppraisalRequest`) + `emails/AppraisalRequestAdminsEmail.tsx`, con subject `Nueva solicitud de tasación: {nombre}` y un callout que aclara que NO está agendada. Guard: exige `origin='embudo'`. Va a coordinador + admins/dueños, NUNCA al asesor (todavía no hay).
- **Regla general:** cada evento del embudo tiene su propia notificación. Ya son tres y no se mezclan: registro de clase → `notifyClassRegistration`; solicitud de tasación → `notifyAppraisalRequest`; tasación coordinada (`/api/deals`) → `notifyDealCreated`. Reusar una pieza "parecida" hace que el email afirme cosas falsas.
- **Métricas:** no cambian — el deal sigue siendo `origin='embudo'`, `stage='request'` y cuenta igual en el embudo. Este fix es SOLO del email.

### La conversión del embudo NO espera a nadie: cola durable de avisos (2026-08-08)

- **Symptom:** `POST /api/funnel/submit` devolvía **504** y la persona veía "Hubo un problema. Probá de nuevo." — en tráfico PAGO. Intermitente: dos registros el mismo día, uno tardó 3,8 s y el otro **36,6 s**.
- **Root cause:** el request encadenaba ~25 llamadas a terceros (tarea, email, Mailchimp, stitching, CAPI) y **Resend era el único cliente sin techo de tiempo** (Meta CAPI 3 s, Mailchimp 8 s). Es el § "nunca encadenar varias llamadas de IA dentro de UN request" aplicado a integraciones: el techo real de Netlify es ~26 s y `maxDuration` NO sirve acá.
- **Fix en dos capas:** (1) techo de 8 s en `sendEmail` (20 s con adjunto) — ya en producción antes; (2) **cola durable**: el POST reserva atómicamente (`reservar_envio_embudo`, `pg_advisory_xact_lock`), crea contacto y deal, encola 5 trabajos en `funnel_lead_jobs` y responde. `lib/funnel/side-effects-worker.ts` los ejecuta desde `app/api/cron/funnel-side-effects` vía **pg_cron cada minuto** (job `funnel-side-effects`, secreto en `cron_config.funnel_side_effects`). Migraciones `20260808000001` (tabla+funciones) y `20260808000002` (el job, se aplica **DESPUÉS** del deploy con `scripts/apply-cron-funnel-side-effects-pg.ts <secreto> <dominio>`).
- **La ventana peligrosa:** entre el deploy y la programación del job, cada lead entra al CRM y **nadie recibe el aviso, sin ningún error visible** — `escalarTrabajoAgotado` solo corre si el worker corre. Programarlo en la MISMA ventana que el deploy. Al revés (programar antes) es inocuo: pega a un 404 hasta que exista.
- **Trampa que casi pasa: `sendEmail` NUNCA tira.** Devuelve `{ok,sent,failed,errors}`. Un handler que hiciera `await notifyX(...)` sin mirar el resultado marcaría el trabajo `'done'` ante un vencimiento de Resend — o sea, la cola mentiría **justo en el caso que existe para cubrir**. Por eso `notifyAppraisalRequest`/`notifyClassRegistration` DEVUELVEN el resultado y el handler tira si `!ok || failed > 0`. Ojo: `ok:false` con `failed:0` es "falta `RESEND_API_KEY`" — también tiene que fallar.
- **Y el reintento necesita techo en la SELECCIÓN, no solo en el `catch`.** `'failed'` se escribe en el `catch`; si la función se muere a mitad, ese `catch` no corre nunca: la fila queda `running`, el reaper la devuelve a `pending` y el ciclo se repite para siempre sin escalar. La consulta de candidatos DEBE filtrar `attempts < max_attempts`.
- **Presupuesto de tiempo:** `PRESUPUESTO_MS = 8_000` = 26 s (techo Netlify) − 17 s (peor trabajo) − 1 s. Los 17 s son `2 destinatarios × 8 s + 1 s`. **Los destinatarios son 2, no 3**: `createFunnelLead` no setea `deals.created_by`, así que `getDealStakeholders` resuelve `coordinador = null` y la coordinadora recibe la TAREA (que se busca por rol) pero NO el email. Si algún día se suma un tercero, el peor trabajo se va a 25 s — hay un test que se pone en rojo.
- **Verificación en 3 capas (pg_net es fire-and-forget: `job_run_details = succeeded` NO prueba un 2xx):**
  ```sql
  SELECT jobname, schedule, active FROM cron.job WHERE jobname='funnel-side-effects';
  SELECT status_code, left(content,120), created FROM net._http_response ORDER BY created DESC LIMIT 8;
  SELECT status, count(*) FROM funnel_lead_jobs GROUP BY status;   -- pending no debe acumularse
  ```
  La capa 2 es la única decisiva, y hay que **mirar el `content`**: varios jobs corren cada minuto y todos devuelven 200. El del embudo se reconoce por su forma: `{"ok":true,"resucitados":…,"hechos":…,"salteados":…}`.
- **Guardia:** si `pending` crece y `max(updated_at)` no avanza, el cron no está corriendo.

### La inversión de Meta NO se sincronizaba sola — y los datos viejos no eran una serie (2026-08-06)

- **Symptom:** `meta_ads_daily` tenía **24 días con dato sobre 88** (marzo 12, abril 9, mayo 3) y nada después del 27/5/2026. Cualquier costo por tasación calculado con eso era la suma de días sueltos presentada como el mes entero.
- **Root cause (doble):** (1) **ningún proceso ejecutaba la sincronización** — los jobs de `cron.job` no incluían ninguno de Meta, y lo único que escribía esa tabla era una scheduled function de Netlify de las que no se disparan. (2) `fetchInsightsRange` pedía el rango **sin `time_increment`**, así que Meta devolvía UNA fila agregada por campaña para todo el rango; como `parseInsight` toma `date_start`, meses de gasto habrían quedado apilados en un solo día.
- **Fix:** `buildDailyInsightsUrl` + `fetchDailyInsightsRange` (con `time_increment=1` y paginación), ruta `app/api/cron/meta-sync` (patrón de `send-report`: `x-cron-secret` contra env o `cron_config`), y `scripts/backfill-meta-spend.ts` para recuperar el histórico. Recuperado el 2026-08-06: la cobertura pasó de 24 a **211 de 218 días**.
- **PENDIENTE:** falta programar el job `meta-sync` en `pg_cron` (migración `20260806000006`, se aplica con `scripts/apply-cron-meta-sync-pg.ts <secreto> <dominio>`). Requiere que el código esté deployado: apunta a una URL que no existe hasta entonces. **Sin esto, la inversión vuelve a cortarse.**
- **Detection:** `SELECT max(fetched_at), max(date) FROM meta_ads_daily;` — `max(fetched_at)` tiene que ser de hoy. **OJO:** hasta el 2026-08-06 `fetched_at` NO se actualizaba al refrescar una fila existente (el DEFAULT solo corre en el INSERT), así que parecía viejo aunque la sincronización funcionara; `saveDailySnapshot` ahora lo escribe siempre. Un 200 en `net._http_response` NO alcanza como prueba: hay que mirar el cuerpo de la respuesta, que trae `filas`.
- **OJO con la numeración de migraciones:** el prefijo `20260806000001` quedó **DUPLICADO** — `property_commercial_status.sql` y `whatsapp_origen.sql`, escritas el mismo día por dos sesiones en paralelo. Las dos ya están aplicadas, así que no rompe nada hoy, pero si alguna vez se reproducen las migraciones en orden el de esas dos es ambiguo. Antes de crear una migración, mirar el directorio.

### Tablero: el estado de resultados del embudo vive en `/metrics`, no en `/embudos` (2026-08-06)

- **Dónde:** `/metrics`, arriba de todo, con lo anterior debajo bajo "Detalle operativo". `/embudos` es la VISUALIZACIÓN del embudo (curvas, mapa de calor) y no se toca. Meter análisis de negocio ahí fue un error corregido a pedido del usuario.
- **Por COHORTE, no por eventos:** `get_funnel_statement` sigue a los deals CREADOS en el período. Es la única forma de que "de 109 solicitudes se coordinaron 26" sea verdad; contando eventos sueltos, numerador y denominador son poblaciones distintas.
- **Regla del tablero — no mentir sobre su propia base:** toda métrica viaja con su `n` (aviso con `n < 20`) y los costos con su cobertura (`dias_con_dato`/`dias_del_periodo`). Un período sin inversión dice "sin datos", nunca "$0".
- **Inversión del embudo vs de propiedad:** se separa por `property_meta_campaigns`, no por nombre de campaña. **Limitación conocida:** solo reconoce las campañas creadas DESDE la plataforma; una hecha a mano en Ads Manager (ej. "Venta Roque Perez") se cuela en la inversión del embudo. Por eso la pantalla muestra el desglose por campaña y lo advierte.
- **Gráficos:** barra horizontal por etapa con ancho proporcional al volumen, resaltando SOLO el cuello de botella y agrisando el resto (forma "emphasis"). El costo unitario NO va como barra: su escala va de $31 mil a $3,4 millones y exigiría un segundo eje. Colores validados con el script de la skill `dataviz` — el amarillo de advertencia se descartó por 1.79 de contraste.
- **Hallazgo del negocio (2026-08-06):** de 109 solicitudes del embudo en 2026, solo 26 se coordinaron y 1 se captó. Y la última transición a `captured` en el sistema fue en **mayo**: las 25 propiedades de junio entraron por carga masiva desde CSV, no avanzando por el embudo. O no se captó por embudo, o el equipo dejó de mover los deals. Los datos no distinguen.

### Toda tasación y toda captación pertenece a un proceso del CRM (2026-09-17)

- **Symptom:** las tasaciones y captaciones cargadas A MANO (referidos, históricos, gente que llamó) no aparecían en el CRM del asesor, saltaban de etapa, mandaban un email falso de "Tasación agendada", y captar desde la ficha de la tasación dejaba el proceso en "Tasación Entregada" para siempre. Hipólito Yrigoyen 1550 se captó dos veces.
- **Root cause:** la tasación manual creaba el proceso desde el NAVEGADOR con tres `fetch` encadenados: contacto = la dirección, sin teléfono, sin asesor (el asesor solo ve lo asignado a él), origen forzado. Y el vínculo captación↔proceso también lo hacía el navegador, solo si se entraba con `?dealId=`. Spec con la evidencia: `docs/superpowers/specs/2026-09-17-procesos-manuales-en-crm-design.md`.
- **Reglas vigentes (decisiones del dueño):**
  - **Primero de quién es.** `/appraisal/new` y `/properties/new` sin proceso muestran `ElegirCliente` (`components/deals/ElegirCliente.tsx`): buscar un proceso (`GET /api/deals/buscar`, con el mismo alcance por rol que el CRM) o cargar el cliente → `POST /api/deals/manual`, que valida TODO en el servidor (`validarClienteNuevo`, `lib/deals/proceso-manual.ts`). Un asesor solo crea procesos para sí mismo.
  - **Sin orígenes nuevos:** embudo / referido / histórico (lo que aceptan los CHECK de `deals.origin` y `contacts.origin`). "Tasación" NO es un origen: la base lo rechaza con 23514.
  - **Sin saltear etapas:** la tasación manual nace en "Coordinada" con su fecha, pasa por el formulario de visita y sigue con los botones de siempre. `linkAppraisalToDeal` ya NO cambia la etapa: crear la tasación ≠ entregarla.
  - **El vínculo captación↔proceso lo hace el servidor** en `POST /api/properties` (`deal_id` explícito, o resuelto por `appraisal_id`; con dos procesos no adivina). Si el proceso ya tiene una ficha activa → **409 con `propertyId`** y la pantalla abre esa ficha. Lo cargado en la visita (expensas, portales, landing) se hereda leyéndolo del proceso EN EL SERVIDOR; lo que manda la pantalla gana. Sin proceso NO se frena el alta (las tasaciones viejas sin proceso tienen que poder captarse) pero responde `avisoProceso`.
  - **Permiso para mover el proceso:** `pipeline.advance` + `canAccessDeal` (un asesor, solo los suyos). Al pasar el vínculo del navegador (`/advance`, que pedía ese permiso) a esta ruta (que solo pedía estar logueado) se abrió un agujero —un abogado podía pasar cualquier proceso a "Captada" con un `deal_id`— que se cerró antes del merge. **Al mover una escritura de una ruta a otra, mover también su control de permisos.**
  - **Reasignar asesor** (`PUT /api/deals/[id]` con `assigned_to`): solo `pipeline.view_all` y solo hacia un asesor/dueño activo. `puedeReasignarAsesor` es la misma regla en la ruta y en la pantalla.
  - **Aviso de proceso a medias** en la ficha (`faltantesDelProceso`): dice QUÉ falta (nombre real, teléfono, email, asesor). **No aplica a `request`/`clase_gratuita`/`lost`/`comprador`** — una solicitud del embudo todavía no tiene asesor por diseño; sin esa excepción el aviso salía en cada lead nuevo. "El nombre es la dirección" exige un número en el nombre ("Ana" en "Anatole France 200" no es una dirección).
  - **Datos de la visita después de la visita:** botón en Visita Realizada / Entregada / Seguimiento / Captada que abre el formulario en modo `editar` — NO manda `complete`, no mueve la etapa. "Finalizar Visita" ahora mira la respuesta del servidor.
- **Datos del cliente obligatorios para CREAR y para AVANZAR (2026-09-18, PR #16).** Nombre real, teléfono (10 dígitos), **email (100% obligatorio, decisión del dueño)** y asesor.
  - **Al crear:** tasación/captación manual (`/api/deals/manual`) y **"Coordinar tasación"** (`POST /api/deals`, que antes solo pedía nombre y dirección) validan con `validarDatosCliente`. Un asesor coordina a SU nombre.
  - **Al avanzar:** la barrera está en el SERVIDOR, en las tres rutas que mueven `deals.stage` — `/api/deals/[id]/advance`, `/visit-data` al finalizar y `POST /api/properties` al captar. Si falta algo responden `422 {code:'DATOS_DEL_CLIENTE', faltan, dealId}` y NO mueven nada (Finalizar Visita guarda igual lo cargado; Captar no crea la ficha). Regla única: `camposFaltantes` + `exigeDatosParaMover` en `lib/deals/proceso-manual.ts`. **No exigen datos:** descartar (`lost`), no se realizó (`not_visited`), y quedarse en la misma etapa (otro seguimiento dentro de Seguimiento; también re-captar un proceso que ya está en `captured`). Vincular la tasación recién creada no es mover la etapa.
  - **La pantalla:** ventana `components/deals/CompletarDatosCliente.tsx` ("Completá los datos del cliente para avanzar") que guarda con `PUT /api/deals/[id]/cliente` y repite sola la acción pedida. **Trampa:** el reintento NO vuelve a chequear con los datos de pantalla (en ese instante todavía son los viejos y la ventana se abre en bucle): va directo y decide el servidor (`yaCompletado`). **Otra:** el chequeo del seguimiento va ANTES de crear la tarea, o completar y reintentar duplicaba la tarea. Y `onClick={handleFollowupSubmit}` pasaría el evento del clic como `yaCompletado`: usar `() => handleFollowupSubmit()`.
  - **`/cliente` no pisa a otra persona:** si el proceso ya tiene contacto, se corrige ese; si no, se busca por email/teléfono y del contacto encontrado se completan SOLO los huecos o lo inválido. Un teléfono mal tipeado no puede renombrar a otro contacto.
  - **Detection:** `SELECT count(*) FROM deals d LEFT JOIN contacts c ON c.id=d.contact_id WHERE d.stage IN ('scheduled','not_visited','visited','appraisal_sent','followup') AND (c.email IS NULL OR c.phone IS NULL OR d.assigned_to IS NULL);` — el 2026-09-18 daba 190 de 200: se completan cuando alguien los mueve, no en masa.
- **Reparación de datos:** `scripts/reparar-procesos-manuales.ts` (modo informe por defecto, `--commit` para escribir; relee cada fila antes de escribir y verifica después). Lógica pura y testeada en `lib/deals/reparacion-procesos.ts`: vincula captaciones con su proceso, conserva la ficha MÁS NUEVA ante duplicados (la otra → `descartada` con motivo, nunca se borra), y LISTA lo que no puede arreglar solo (procesos a medias, tasaciones sin proceso, direcciones con dos procesos abiertos). Ante la duda no toca: lo reporta como conflicto. Informe del 2026-09-17: 4 vínculos, 1 descarte (Hipólito 14/9), 179 procesos a medias (148 solo sin asesor, mayormente importados de GHL/CSV), 4 tasaciones sin proceso.
- **Detection:** `SELECT stage, count(*) FROM deals WHERE assigned_to IS NULL AND stage NOT IN ('request','clase_gratuita','lost','comprador') GROUP BY stage;` — un proceso abierto sin asesor no le aparece a nadie. Y una propiedad con `appraisal_id` cuyo proceso tiene `property_id IS NULL` es una captación que no movió su proceso.

### Estado comercial: `commercial_status` es OTRA columna, no un valor de `status` (2026-08-06)

- **Qué es:** `properties.commercial_status` con 5 valores — `disponible` (default), `reservada`, `vendida`, `dada_de_baja`, `descartada` — más `sold_price`/`sold_currency`/`sold_at` para la operación cerrada, y la tabla de historial `property_status_events` (solo crece; RLS de lectura con `is_operations_user()`). Migración `20260806000001_property_commercial_status.sql`, aplicada y verificada el 2026-08-06.
- **POR QUÉ NO va en `status`:** `checkAndAdvanceProperty` (`lib/supabase/properties.ts`) escribe `status='approved'` en CADA commit de multimedia cuando hay fotos + legal aprobado. Un estado comercial guardado ahí **se borraría solo** y re-dispararía los emails N8A/N8B de captación; además el trigger de `20260514000002` aprovisiona campaña Meta al pasar a `approved`. Son dos ejes distintos: `status` = captación, `commercial_status` = qué pasó con la propiedad.
- **Reglas:** todas en `lib/properties/commercial-status.ts` (módulo puro, 17 tests). `vendida` exige precio > 0 y fecha no futura; salir de `vendida` exige motivo; al salir se limpian los `sold_*` (el dato queda en el evento).
- **Al agregar un estado nuevo hay que tocar DOS lugares juntos:** el catálogo `COMMERCIAL_STATUSES` y el CHECK `properties_commercial_status_check`. Si no, la app escribe un valor que Postgres rechaza con 23514.
- **Escritura:** ruta propia `POST /api/properties/[id]/commercial-status` (NO el `PUT` genérico, que crea tareas y manda emails al pasar a `pending_review`). Son dos escrituras sin transacción: primero la propiedad, después el evento con un reintento; si el evento falla igual, responde 200 con `warning`.
- **Deuda documentada:** `descartada` se escribe TAMBIÉN en `status` (espejo heredado) porque cinco lugares todavía leen `status === 'descartada'` — badge del listado, descarte masivo, `isDiscarded`, `nextStep` y la vista `vw_properties_list`. `commercial_status` es la fuente de verdad; migrar esos cinco lectores y sacar el espejo queda pendiente.

### El link "Responder al interesado": acortador PROPIO con rebote (2026-08-27)

- **Symptom:** el link del aviso de consulta sacaba al asesor de WhatsApp: abría el navegador, había que esperar y tocar "Continuar al chat" para llegar al chat del interesado.
- **La regla dura, que no se puede esquivar:** WhatsApp abre el chat **sin salir de la app** SOLO cuando el link del mensaje es de un dominio suyo (`wa.me`, `api.whatsapp.com`). Con **cualquier** otro dominio —TinyURL, el nuestro, el que sea— se abre el navegador. No es un detalle del acortador: es cómo WhatsApp decide qué links maneja él.
- **Qué se hizo, y por qué NO es simplemente "sacar el acortador":** el dueño quiere el saludo COMPLETO precargado (decisión reafirmada el 2026-08-27), y eso hace un `wa.me` de ~240 caracteres que en el chat se ve como un bloque azul de varias líneas, incómodo de tocar. Así que el link se acorta con **nuestro dominio**: `inmodf.com.ar/r/<código>` (~31 chars, contra 28 del `tinyurl` que había).
- **La diferencia real con TinyURL — el rebote:** TinyURL redirigía a la PÁGINA WEB de `wa.me`, que exige tocar "Continuar al chat". `/r/<código>` sirve una página que rebota sola al deep link **`whatsapp://send?phone=…&text=…`**, que abre la app directo, **sin ese clic**. Respaldo a `wa.me` a los 2,5 s por si WhatsApp no está instalado. El navegador aparece un instante igual: eso es inevitable (ver la regla dura).
- **Seguridad — un acortador es un redirector abierto si se lo deja:** solo se acortan destinos `wa.me`/`api.whatsapp.com`, validado en TRES capas: al crear, al servir, y con un `CHECK` en la tabla (verificado: la base rechaza `https://banco-falso.com`). Se compara el **host exacto**, nunca con `includes`/`startsWith` — `wa.me.evil.com` pasaría cualquiera de esos dos. Sin esto, `inmodf.com.ar/r/xxx` sería un link de phishing con la credibilidad de nuestro dominio detrás.
- **XSS en la página de rebote:** el saludo lleva el nombre del interesado, que lo escribió un desconocido en un formulario de portal. El destino **NO se interpola dentro del `<script>`**: viaja en atributos HTML escapados y el JS lo lee del DOM. Un nombre `</script><script>…` sería XSS en nuestro dominio. Hay tests que lo cubren.
- **Nunca bloquea el aviso:** si el acortador falla (tabla ausente, red, lo que sea) se manda el `wa.me` crudo. Ahí sí importa el tope de **1024 caracteres** del cuerpo de una plantilla de Meta —pasarse no degrada el mensaje, lo RECHAZA y nadie se entera de la consulta—, así que el saludo se recorta por FRASE hasta que entra, y si no entra ninguno cede el "Aviso". Una URL **nunca** se trunca: media URL no es un link.
- **De paso se arreglaron dos bugs del mismo mensaje:** el link del "Aviso" salía cortado en 120 chars con un "…" (o sea, no abría nada) y decía "Consulta ##291" (la plantilla ya trae el `#`).
- **Piezas:** `lib/links/short-link.ts` (puro, 22 tests) · `lib/links/short-link-store.ts` · `app/r/[code]/route.ts` · `lib/integrations/portal-inquiries/reply-link.ts` (presupuesto, 24 tests) · migración `20260827000001_short_links.sql` (aplicada y verificada con `scripts/apply-short-links-pg.ts`) · `/r/` agregada a las rutas públicas del middleware.
- **El saludo termina con el enlace del aviso del portal** (pedido del dueño, 2026-08-27), en su propio renglón, para que el interesado tenga a mano lo que estuvo mirando. Solo si es un enlace de verdad: `avisoLabel` a veces trae un código o un título ("⚠️ CÓD 12345 · Departamento 2 ambientes") y eso, pegado en el mensaje al cliente, es contabilidad interna nuestra. **Trampa:** `armarLinkRespuesta` normalizaba con `\s+ → ' '`, que aplastaba los saltos de línea y dejaba el saludo y el enlace pegados; ahora usa `[^\S\n]+` (espacios que NO son salto). Los saltos no rompen la URL: `encodeURIComponent` los vuelve %0A.
- **Botón "Responder al interesado" (`consulta_portal_v2`, APROBADA como UTILITY el 2026-08-28, activa en Netlify desde fines de agosto):** cuerpo CALCADO del aprobado —cambiarlo sería volver a jugarse la categoría; la gemela `nueva_consulta_portal` cayó en MARKETING y Meta la RETIENE— más un botón URL a `inmodf.com.ar/r/{{1}}`. Meta la aceptó como UTILITY con el botón apuntando a nuestro dominio. **El link SIGUE en el cuerpo, no es redundancia:** en WhatsApp de computadora los botones de plantilla no abren nada (verificado por el dueño el 2026-08-03, es lo que motivó `recorrido_acceso_v4`). Botón para el celular, link para la compu.
- **Plantilla y botón se deciden JUNTOS, en `lib/integrations/portal-inquiries/plantilla-del-aviso.ts`** (`elegirPlantillaDelAviso` + `PLANTILLA_SIN_BOTON`). Meta rechaza el envío ENTERO en los dos sentidos: botón mandado a una plantilla que no lo declara, y plantilla con botón mandada sin el dato del botón. Con link al chat del interesado sale `consulta_portal_v2` con botón; sin link, su gemela `consulta_portal_util` (mismo texto carácter por carácter y mismos 10 datos, verificado en la API de Meta el 2026-09-17). Una plantilla con botón NUEVA hay que darla de alta ahí con su gemela ANTES de configurarla en Netlify, o todos los avisos rebotan.
- **INCIDENTE 2026-09-17 — avisos rechazados en silencio 12 días:**
  - **Síntoma:** llegaba el mail del portal pero no el WhatsApp, ni a Diego ni a la copia. Caso que lo destapó: la #407 (Roque Pérez 3050).
  - **Causa:** con `consulta_portal_v2` en Netlify, el código mandaba la plantilla con botón aunque no hubiera link corto. El link corto solo existe si el interesado dejó un teléfono VÁLIDO, y muchas veces no: MercadoLibre lo oculta, en Argenprop muchos dejan solo el email, y otros lo escriben mal (`541103305864`, `44652269`). Meta respondía `(#131008) Required parameter is missing` y rechazaba el mensaje entero. Entre el 5 y el 17/9: 12 consultas, 7 de personas reales (las otras 5 eran publicidad de Argenprop). La alarma de sequía tenía el mismo defecto: con la v2 configurada, la alarma que avisa que se cortaron las consultas tampoco habría salido.
  - **Fix:** `elegirPlantillaDelAviso`, usada por `notify.ts` y por la alarma de sequía. Las 7 reales se reenviaron por el mismo `notifyInquiry` con la configuración de producción: 14/14 aceptados por Meta.
  - **Detección:** nada avisaba — el rechazo queda anotado en `portal_inquiry_notifications` y el cron responde "ok". Ante "llegó el mail pero no el WhatsApp", lo primero es `SELECT status, error_message FROM portal_inquiry_notifications WHERE inquiry_id = …`; para ver el alcance, `… WHERE status='failed' AND created_at > now() - interval '14 days'`.
  - **Pendiente de antes, no de este fix:** `cuerpos-aprobados.ts` todavía no tiene `consulta_portal_v2` (falta correr `scripts/sincronizar-cuerpos-plantillas.ts`), así que el Inbox muestra los datos sueltos en vez del texto real de los avisos que salen con botón.
- **Correr `notify.ts` desde un script con `tsx`:** choca con dos cosas que en la app resuelve Next — el paquete `server-only` no está instalado, y la metadata de `libphonenumber-js/max` llega rota bajo `tsx` ("Cannot read properties of undefined (reading 'hasOwnProperty')"). Se esquivan SIN tocar `node_modules` con una precarga CJS pasada como `node --require <precarga>.cjs --import tsx …`, que (1) hace `require('libphonenumber-js/max')` antes de que `tsx` registre sus hooks, así queda sana en el caché, y (2) redirige `server-only` a un módulo vacío vía `Module._resolveFilename`.
- **Detection:** si un link del mensaje termina en "…", lo truncó NUESTRO código. Si `/r/<código>` da 404, mirar `short_links`. Si el asesor vuelve a ver "Continuar al chat", el rebote al deep link dejó de funcionar (¿cambió el esquema `whatsapp://`?).

### Recuperar contraseña: flujo PROPIO, no el email de Supabase (2026-11-12)

- **Symptom:** Diego perdió la contraseña; el enlace de recuperación lo dejaba en el login sin poder cambiarla. En `auth.users` figuraba conectado 28 s después del envío: el enlace SÍ funcionaba, pero no existía ninguna pantalla para elegir la contraseña nueva.
- **Root cause:** la app nunca tuvo "Olvidé mi contraseña". El reset se mandaba desde el Dashboard con el servidor genérico de Supabase: **2 emails por hora para TODO el proyecto** (`rate_limit_email_sent=2`), en inglés, con `{{ .ConfirmationURL }}` que vuelve a `site_url` (`/`) → middleware → `/login`.
- **Fix (PR #80):** `/login` → "¿Olvidaste tu contraseña?" → `/recuperar-contrasena` → `POST /api/auth/recuperar-contrasena` (`generateLink({type:'recovery'})`, que NO manda nada, + email propio por Resend) → `/restablecer-contrasena?token_hash=…` (`verifyOtp` + `updateUser` + `signOut({scope:'others'})`). Reglas en `lib/auth/recuperar-contrasena.ts`.
- **Decisiones que NO hay que "simplificar":** (1) el token se canjea al GUARDAR, no al abrir la página: los antivirus de correo abren los enlaces antes que la persona y quemarían el de un solo uso. (2) La base del enlace sale de `NEXT_PUBLIC_APP_URL`, **nunca del Host del request**: si no, un Host falso le manda el token a un dominio ajeno. (3) La ruta responde igual Y tarda lo mismo (piso de 2,5 s) exista o no el email. (4) Este email **ignora el modo prueba** (`ignorarModoPrueba` en `sendEmail`): desviarlo entregaría la llave de la cuenta a la casilla de prueba. (5) Límite de 3 cada 15 min por email, contado en `email_notifications_log` (falla cerrada). Limitación conocida: pedidos SIMULTÁNEOS lo esquivan (solo mandan emails de más).
- **Plantilla de Supabase:** se cambió `mailer_templates_recovery_content` (Management API) para que un reset mandado desde el Dashboard también apunte a `/restablecer-contrasena?token_hash={{ .TokenHash }}&type=recovery`. Si alguien la vuelve a `{{ .ConfirmationURL }}`, reaparece el bug.
- **Acceso de emergencia (sin email):** `PUT /auth/v1/admin/users/<id>` con `{password}` y la service role — lo que se hizo con Diego el 2026-11-12.
- **Detection:** `SELECT status, sent_at FROM email_notifications_log WHERE notification_type='password_reset' ORDER BY sent_at DESC;`. Si un usuario dice que el enlace "lo manda al login", revisar que `/restablecer-contrasena` siga en `PAGINAS_PUBLICAS`.

### Foreign keys a `profiles(id)` deben ser `ON DELETE SET NULL`

- **Symptom:** Borrar un usuario desde Supabase Auth devuelve "Database error deleting user".
- **Root cause:** Si una FK apunta a `profiles(id)` con `ON DELETE NO ACTION` (default), el borrado del auth user cascadea a profiles pero falla por las FKs.
- **Fix:** Toda nueva FK que apunte a `profiles(id)` debe usar `ON DELETE SET NULL` (o `CASCADE` si la entidad dependiente no tiene sentido sin el usuario). Ej: `deal_stage_history.changed_by UUID REFERENCES profiles(id) ON DELETE SET NULL`.

### Netlify scheduled functions que fallan en silencio (reportes por email)

- **Symptom:** Los reportes automáticos por email (`scheduled-*-report.mts`) dejaron de llegar (el último envío automático fue 2026-04-06), pero el envío MANUAL (`POST /api/marketing/reports`) sí llega bien. `report_settings`, destinatarios y dominio Resend (`inmodf.com.ar`) estaban todos OK.
- **Root cause (diagnóstico):** Manual y cron leen los MISMOS `report_settings`, así que si el manual llega, no es problema de destinatarios/flag. El cron de Netlify no estaba corriendo/registrando las funciones (en `email_report_log` no había NINGÚN envío a la hora del cron, 09:00 UTC; los registros recientes eran todos manuales a horas sueltas). Peor: las funciones hacían `return` temprano (settings null / deshabilitado) o crasheaban (env var faltante, `.single()` con 0 filas) **antes de loguear nada**, así que el fallo era invisible.
- **Fix (durable — observabilidad):** En cada función scheduled: (1) envolver TODO el handler en `try/catch` y loguear `status:'failed'` en `email_report_log` ante cualquier excepción; (2) loguear `status:'skipped'` con el motivo en `error_message` cuando se hace `return` temprano (deshabilitado / sin destinatarios / ya enviado hoy); (3) usar `.maybeSingle()` en vez de `.single()`. Resultado: una sola query a `email_report_log` dice exactamente qué pasó en cada corrida. La columna `status` es texto libre (sin CHECK) — `'skipped'` se acepta; igual va envuelto en try/catch.
- **Regla:** En `.mts` de Netlify NO se puede importar `@/lib`. La tabla del reporte de embudo está inlineada en las 4 funciones y replicada en `lib/marketing/funnel-report.ts` (para la ruta manual) — mantener sincronizadas. Métricas: Meta a nivel CUENTA (`reach` deduplicado, no suma de campañas) + RPC `get_funnel_metrics`. USD vía dólar blue (`getUsdToArs`, inlineado como `_getUsdToArs` en las funciones).

### CRÍTICO: las Netlify Scheduled Functions NO se disparan en este sitio (Next 16 + plugin) — usar pg_cron

- **Symptom:** NINGUNA de las 11 scheduled functions de `netlify/functions/*.mts` se ejecuta. No es solo los reportes: `ghl-poll` (*/10), `publish-listings` (* * * * *), `provision-meta-campaigns` (*/2), `visit-reminders`, `sync-*` — todas muertas. El deploy es OK y el código anda (los endpoints manuales funcionan), pero el handler programado nunca se invoca. El "fix" anterior de re-deployar NO re-registra el cron.
- **Root cause:** `@netlify/plugin-nextjs` (NO está pineado en package.json; Netlify auto-instala la última v5.x, ~5.15.9) corriendo sobre **Next.js 16.0.10** (más nuevo que el rango soportado por el plugin v5). El paso de build del plugin que registra los schedules con el scheduler de Netlify falla silenciosamente: las funciones se bundlean/deployan pero el cron nunca queda registrado (bug conocido: GitHub netlify/cli #4749, answers.netlify.com 126318 — pasa específicamente en sitios Next.js). Sin dashboard/CLI/token de Netlify no se puede inspeccionar ni arreglar el scheduler.
- **Prueba decisiva (sin dashboard):** heartbeats en la DB. `ghl_poll_state` (singleton que `ghl-poll` upsertea en CADA corrida) tiene `last_run_*` y `updated_at` congelados en el default de la migración → nunca corrió. `email_report_log` (logging always-on) tiene CERO filas a las 09:00 UTC en días consecutivos. Si una scheduled function de alta frecuencia (1/min, /10) no escribió nada reciente, el scheduler está roto a nivel sitio.
- **Fix (confiable + verificable): Supabase pg_cron + pg_net → ruta Next.js segura.** El scheduler vive en Supabase (donde el usuario ya corre SQL), totalmente bajo control e inspeccionable server-side. Ruta `app/api/cron/send-report` (POST/GET, `maxDuration=60`) valida `x-cron-secret == CRON_SECRET` (misma convención que `/api/cron/ghl-poll`, `portal-inquiries`, `visit-reminders`) y llama a `sendFunnelReport(type)` (cero duplicación). El job: `cron.schedule('report-daily','0 9 * * *', $$select net.http_post(url:='https://<site>/api/cron/send-report?type=daily', headers:=jsonb_build_object('x-cron-secret','<CRON_SECRET>'), body:='{}'::jsonb, timeout_milliseconds:=30000);$$)`. Cambiar la hora = `cron.alter_job(jobid, schedule:='...')`.
- **Gotchas pg_net/pg_cron:** (1) `net.http_post` es async/fire-and-forget → `cron.job_run_details.status='succeeded'` NO prueba que el HTTP haya dado 2xx; verificar SIEMPRE `net._http_response.status_code` (retiene ~6h) + `email_report_log`. (2) timeout default de pg_net es 2000ms → subir a 30000 (el reporte pega a Meta+Supabase+Resend). (3) pg_net es solo POST. (4) NO leer el secreto de Vault en runtime dentro del job (en el worker de pg_cron Vault puede no estar disponible → header NULL → 403 silencioso); inlinear el secreto o resolverlo una vez al crear el job. (5) Si algún día Netlify vuelve a disparar las .mts, hay riesgo de doble envío (el dedup de las .mts mitiga el diario, pero `sendFunnelReport` no deduplica) — documentar y, si se confirma, sacarles el `export const config.schedule`.
- **Verificación de 3 capas:** `cron.job_run_details` (corrió el SQL) → `net._http_response.status_code` (el endpoint dio 200) → `email_report_log` + inbox (se envió). Para test en el día sin que el dedup interfiera: pasar `?from=YYYY-MM-DD&to=YYYY-MM-DD` (la ruta no deduplica).

### Un ícono de lucide NO cruza la frontera servidor→cliente (menú lateral, 2026-08-07)

- **Symptom:** la plataforma ENTERA en blanco (las 39 pantallas, porque el que se cae es el layout). En el overlay de Next: `Only plain objects can be passed to Client Components from Server Components. Classes or other objects with methods are not supported. {href: "/tasks", label: …, icon: {$$typeof: …, render: …}}`.
- **Root cause:** `getNavSections()` (`lib/nav/sections.ts`) devuelve ítems con `icon: LucideIcon`, que es un **componente de React**. Un componente de servidor no puede pasar eso como prop a uno de cliente: React lo intenta serializar y falla. No es un warning, es pantalla caída.
- **Fix:** el menú se arma **del lado del cliente**. El layout manda el ROL (un string) y `components/nav/NavForRole.tsx` (`'use client'`) llama a `getNavSections` y le pasa la lista a `AppSidebar`/`Topbar`. **No borrar ese archivo por “envoltorio innecesario”: es lo único que evita el crash.** El SSR no se pierde (un componente de cliente igual se renderiza en el servidor).
- **Por qué es seguro:** el menú nunca fue la barrera de permisos — quién entra a cada ruta lo decide el servidor. `lib/auth/roles` y el rol ya viajaban al navegador (los usa `UserMenu`).
- **Detection:** NINGÚN test lo atrapa. Los tests de `lib/nav/sections` (24) y los de humo de `AppSidebar`/`Topbar` corren de un solo lado de la frontera; el error solo aparece **abriendo la app**. Regla general: si un módulo exporta datos que incluyen componentes (íconos, render props) y lo consume un componente de cliente, **el que arma esos datos tiene que correr en el cliente**.

### El sidebar de shadcn esconde submenús y contadores al colapsar

- **Symptom:** con el menú en modo ícono, clickear un desplegable ("Tasaciones", "Propiedades", "Configuración") no hace **nada visible** → 13 rutas inalcanzables para un admin. Y el contador del Inbox desaparece.
- **Root cause:** `SidebarMenuSub`, `SidebarMenuSubButton` y `SidebarMenuBadge` llevan `group-data-[collapsible=icon]:hidden` en `components/ui/sidebar.tsx`. Agravante: el estado colapsado vive en la cookie `sidebar_state` (7 días), así que el usuario se queda ahí.
- **Fix:** en `CollapsibleNavEntry` (`components/nav/AppSidebar.tsx`), si `state === 'collapsed' && !isMobile` el desplegable se renderiza como `DropdownMenu` flotante hacia la derecha (patrón canónico de shadcn); y el badge del Inbox suma un **punto** (`bg-brand`) que solo se ve en modo ícono. En celular NO aplica: ahí el menú se abre como panel expandido.
- **Trampa al armar el disparador del flotante:** NO pasarle `tooltip` al `SidebarMenuButton`. Ese prop lo envuelve en un `<Tooltip>`, y entonces `DropdownMenuTrigger asChild` le pasa las props al Tooltip en vez de al botón. El nombre del grupo va como `DropdownMenuLabel` adentro del flotante.
- **Otra trampa:** el punto del badge va como HERMANO del botón, no adentro. `sidebarMenuButtonVariants` tiene `[&>span:last-child]:truncate`, así que un `<span>` extra al final se roba el truncado de la etiqueta.
- **Regla general:** cualquier cosa nueva que se cuelgue del menú hay que mirarla **colapsada** además de expandida. La mitad de las clases de esa primitiva cambian de comportamiento en modo ícono.

### Fotos incrustadas (base64) en `properties.photos`: el 413 de ML y el "Multimedia.Url" de Argenprop (2026-09-14)

- **Symptom:** publicar Av. Hipólito Yrigoyen 1550 en vivo dio `MercadoLibre rechazó el aviso (error 413)` y Argenprop `400 PUB001 Multimedia.Url: Valor inválido: data:image/png;base64,…` (un JSON de 4 MB en pantalla).
- **Root cause:** el asistente de tasación guarda las fotos como `data:image/...;base64` (`FileReader.readAsDataURL`) en `appraisals.property_images`, y `/properties/new?dealId=` las heredaba **tal cual** a `properties.photos`. Una captura de Street View de 4,4 MB viajaba entera en el body del aviso de ML (→ 413) y Argenprop valida la URL (→ inválida). Ningún consumidor filtraba el esquema.
- **Decisión del dueño (mismo día, PR #10): el alta desde una tasación YA NO hereda las fotos de la tasación.** Son material del informe (Street View, mapa), no del aviso; las fotos del aviso se suben a mano en Multimedia y recién ahí la propiedad pasa a captada. `properties/new` no lee `property_images` (hay un test que lo fija). Lo de abajo queda como red de seguridad.
- **Fix:** (1) `POST /api/properties` saca las `data:` del INSERT, las sube a Storage (`lib/properties/materializar-fotos.ts`, path `properties/{id}/photos/{uuid}.{ext}`) y guarda las URLs en el mismo orden, ANTES de `checkAndAdvanceProperty`. (2) Los dos mappers (`pictures` de ML, `Multimedia` de AP) y `validateCommon` pasan por `fotosPublicables()` (`lib/portals/fotos-publicables.ts`): solo `https://`, y el descarte se explica con la posición de la foto. (3) `scripts/reparar-fotos-incrustadas.ts [--commit]` para el dato viejo (corrido en producción el 2026-09-14: 1 de 28 propiedades activas).
- **Errores legibles:** `lib/portals/errores-legibles.ts` traduce (413 → "el aviso es demasiado pesado… imagen incrustada… Multimedia"; Argenprop por campo: `Multimedia.Url`, `Titulo`, `Precio`, `Localizacion.*`…). Argenprop ahora lanza `PortalAdapterError(legible, …, original=crudo)` como ML y su ruta usa `mensajeYDetalle`, así `soloElMensaje` sirve para los dos. El detalle crudo se recorta a 1500 caracteres (`recortarDetalle`) antes de guardarse. Los paneles de gestión y las tarjetas de Difusión muestran solo el mensaje, `break-words line-clamp-4`.
- **Detection:** `select count(*) from properties where status<>'descartada' and exists (select 1 from unnest(photos) p where p like 'data:%')` tiene que dar 0. Si un `last_error` mide más de 2000 caracteres, alguien volvió a guardar el cuerpo crudo sin recortar.
- **Trampa de TypeScript:** `esFotoIncrustada` NO es un type guard (`valor is string`) a propósito: con guard, en el `false` de un ternario `f` quedaba `never` y `f.slice` no compilaba.

### Datos de difusión en la visita → portales y landing en autopilot (2026-09-14)

- **Dónde se cargan:** formulario de visita (`components/pipeline/VisitDataForm.tsx`), pestaña Venta, Secciones 08 "Datos para portales" y 09 "Datos para la landing" (`VisitDifusionSections.tsx`). Viven en `deals.visit_data` bajo `portales` (`{expensas, ml, ap}`) y `landing` (`{q1..q4}`), saneadas en el servidor (`lib/supabase/visit-data-sanear.ts`). Los campos de ML salen del schema REAL de la categoría de venta (`GET /api/deals/[id]/campos-portales?tipo=`), menos los que ya se derivan de la visita y los administrativos (`ATRIBUTOS_ML_ADMINISTRATIVOS`); los booleanos van como checklist (marcado = "Sí", sin marcar = no se manda). Argenprop pide solo Subtipo y Estado. Las expensas se piden UNA vez (campo propio → `properties.expensas`).
- **Herencia al captar:** `/properties/new?dealId=` manda `expensas`, `portal_data` y `landing_answers` (`armarDatosDifusionDesdeVisita` en `lib/portals/datos-visita.ts`: derivados de la visita + respuestas; lo contestado manda). Columnas `properties.portal_data` y `landing_answers` (jsonb, default `{}`, migración `20260914000001`). Los wizards mezclan `derivado < portal_data < borrador del wizard` (`ml-attributes` resuelve listas por nombre → id con `resolverIdsDeLista`, si no el select se veía vacío).
- **Landing en autopilot:** con las cuatro respuestas fijas (`preguntasFijasLanding`, ids `q1..q4` — por eso el fallback y la visita usan LAS MISMAS preguntas), `startCoCreation` marca `wizard_state.autopilot=true`; la etapa `avatars` genera con las respuestas y encadena `copy` (`etapaTrasAvatares`), y `LandingSection` publica sola (`publicarSola`) y muestra el enlace. Sin video/recorrido queda en borrador con el motivo. `autopilot` lo escribe SOLO el servidor (el PATCH del cliente lo descarta). Sigue siendo una llamada de IA por request.
- **Botón "Crear landing" de la tarjeta:** dispara la creación de `LandingSection` vía `onCrearLanding` → `autoStartToken` (antes linkeaba al editor, que sin landing redirigía a la ficha). La tarjeta se vuelve a montar (`key`) cuando la landing cambia (`onChanged`).
- **Stepper de los wizards:** `StepperPills` compartido + `puedeSaltarA` (`lib/portals/wizard-etapas.ts`): atrás siempre, adelante solo hasta la etapa más lejana alcanzada y con la actual válida; el salto guarda el borrador. `AttrField` también es compartido (ML, AP y la visita).
- **Seguridad (hallazgo del review):** `GET/PATCH /api/deals/[id]/visit-data` usa el cliente de servicio (sin RLS): la ruta es la única barrera y ahora exige `canAccessDeal` + abogado 403. Cualquier ruta nueva sobre `lib/supabase/visit-data` tiene que hacer lo mismo.
- **QA en la vista previa de Netlify:** el "Netlify Drawer" (iframe flotante) tapa los botones de abajo a la derecha y `click` no llega — sacarlo con `document.querySelectorAll('iframe[title="Netlify Drawer"]').forEach(e => e.remove())` o usar `form.requestSubmit()`. El modo prueba de email es un dato de la base (`notification_settings.test_mode_enabled`), no una env var: prenderlo para el QA y apagarlo al terminar.

---

## Publicación en portales — Wizard de MercadoLibre (rework 2026-06-06)

### Arquitectura del nuevo wizard de publicación ML

- **UI (6 pasos):** `components/properties/wizards/ml/MercadoLibreWizard.tsx` (shell con stepper + framer-motion) orquesta 6 steps en `components/properties/wizards/ml/steps/`: `StepImages` (drag&drop, portada + 2 secundarias, reordena `properties.photos`) → `StepMedia` (video YouTube **o** tour 3D) → `StepFields` (campos dinámicos de ML + `GeoPinMap` Leaflet/OSM) → `StepDescription` (genera con `generatePortalDescription`) → `StepReview` → `StepConfirm`. Estado en `useMlPublishDraft.ts`. La página `app/(dashboard)/properties/[id]/marketing/mercadolibre/page.tsx` importa de `wizards/ml/`.
- **Atributos dinámicos:** `lib/portals/mercadolibre/category-attributes.ts` consulta `GET /categories/{id}/attributes` (público, no requiere auth) y cachea 24h en la tabla `ml_category_attributes` (migración `20260606000001`). Clasifica en required/recommended (excluye `tags.hidden/read_only/variation_attribute`). NO hardcodear atributos.
- **Mapping:** `propertyToMlPayload(property, opts)` acepta `MlPayloadOptions { attributeOverrides, mediaChoice, listingType, allowedAttributeIds }`. `allowedAttributeIds` filtra los atributos contra el schema de la categoría (evita 400 por atributo inválido). Default `listing_type_id = free` (publicación gratuita — decisión del usuario; el asesor puede subir de tier en el paso 3).
- **Draft:** lo que el asesor configura en el wizard se persiste en `property_listings.metadata` (`ml_attributes`, `media_choice`, `listing_type`) vía `PATCH /api/properties/[id]/ml-preview`. El schema dinámico + prefill lo sirve `GET /api/properties/[id]/ml-attributes`.
- **Worker:** migrado de `netlify/functions/publish-listings.mts` (scheduler muerto) a `lib/portals/worker.ts` + ruta `app/api/cron/publish-listings` (pg_cron, migración `20260606000002`). El `.mts` quedó como handler on-demand SIN `config.schedule` (evita doble envío).
- **QA tool:** `scripts/qa-publish-ml-test.ts` (recon/publish/verify/teardown/`force-close <itemId>`/`photos-audit`/`picswatch`/`inquiry-status`/`listingtypes`). Correr con `node --env-file=.env.local --import tsx`. publish/verify/teardown SOLO operan sobre propiedades con título que empieza con `[TEST`; `force-close <itemId>` opera por id directo (sin guard).
- **Bridge publicación → consultas:** al publicar (`POST /ml-publish`), `syncPortalPropertyMap` inserta el aviso en `portal_property_map` (external_code = id del aviso, external_url, address/neighborhood/title, assigned_to de la propiedad, `notes='property:<id>'` para dedup). Así las consultas de ese aviso rutean al asesor de la propiedad SIN cargar el CSV a mano. Best-effort (try/catch): si la tabla del sistema de consultas no existe aún, no rompe el publish.

### ML procesa las fotos de forma ASÍNCRONA (~1-2 min) — no es bug

- **Symptom:** Recién publicado, el aviso "no tiene fotos" aunque la propiedad sí las tiene.
- **Root cause:** ML descarga las pictures desde la URL `source` de forma async. Mientras el item está `not_yet_active`, `pictures[].secure_url` apunta al placeholder `.../processing-image/.../O-ES.jpg` (size 500x500). Recién cuando el item pasa a `active` (~80-100s) las fotos quedan en full resolución. Verificado en vivo: t=0 placeholder → t=100s las 3 en 1920px + status active.
- **Fix (UX + verificación):** El wizard avisa en la pantalla de éxito que las fotos tardan ~1-2 min. Además, el publish setea `metadata.needs_picture_check=true` y el worker (`processPictureChecks`) verifica, una vez `active`, que las pictures no hayan quedado en placeholder ni falten respecto a las enviadas; si fallan, marca `metadata.picture_issues` + `last_error`. Diagnóstico manual: `scripts/qa-publish-ml-test.ts picswatch <propertyId>`.
- **Regla:** NUNCA juzgar si las fotos subieron mirando el aviso en `not_yet_active`. Esperar a `active` o usar `GET /items/{id}` + chequear `pictures[].secure_url` (que NO contenga "processing-image").

### ML: la descripción del item NO se publica inline — usar `POST /items/{id}/description`

- **Symptom:** El aviso queda publicado pero SIN descripción; `GET /items/{id}/description` devuelve 404.
- **Root cause:** Poner `description: { plain_text }` en el body de `POST /items` NO crea la descripción (ML la ignora). La descripción es un **sub-recurso** aparte. Bug latente: el código viejo mandaba la descripción inline y nunca llegaba a ML.
- **Fix:** Tras crear el item, `POST /items/{id}/description` con `{ plain_text }`. Para updates, `PUT /items/{id}/description`. Implementado en `lib/portals/mercadolibre/adapter.ts` (`publish` y `update`). En el PUT del item, sacar `description` del body (va por su endpoint).
- **Detection:** En QA, verificar SIEMPRE `GET /items/{id}/description` aparte del `GET /items/{id}`.

### ML `listing_type`: `gold_premium` requiere cupo pago; `gold_special` no aplica a inmuebles — fallback de tier

- **Symptom 1:** `POST /items` devuelve `400 "Not available quota"` (`bad_request`) al pedir `gold_premium`.
- **Symptom 2:** `400 listing_type.invalid` / "Listing type was null" al pedir `gold_special` en inmuebles.
- **Root cause:** `gold_premium` es un tier PAGO; consume cupo de publicaciones premium que la cuenta puede no tener. `gold_special` directamente no existe para inmuebles. Tiers válidos de inmuebles: `gold_premium`, `silver`, `free` (`ML_LISTING_TYPES` en `mapping.ts`).
- **Fix:** `adapter.publish` intenta el tier pedido y, SOLO ante `"available quota"` / `listing_type.invalid` / "listing type was null", baja al siguiente tier (`gold_premium → silver → free`), devolviendo `metadata.listingTypeUsed`/`downgradedFrom`. La ruta y el worker persisten el tier REALMENTE usado en `metadata.listing_type`. NO ensanchar el match a `/listing.?type/i` (tragaría errores legítimos). `ML_LISTING_TYPES` DEBE quedar en orden descendente para que el fallback pruebe el tier inferior.
- **La disponibilidad de tiers es POR CATEGORÍA y POR CUENTA — traerla de ML, no hardcodear.** Endpoint: `GET /users/{me}/available_listing_types?category_id={cat}` → lista de tiers disponibles + `remaining_listings`. (OJO: el "ejemplo real 2026-06-06" que vivía acá citaba MLA1473/MLA1472/MLA1471 como "venta" — eran los IDs del mapa VIEJO, que resultaron ser categorías de alquiler o padres no publicables; ver la sección del mapeo de categorías. La disponibilidad de tiers hay que re-consultarla con los IDs corregidos.) Implementado en `lib/portals/mercadolibre/listing-types.ts` (`fetchAvailableListingTypes`). La ruta `ml-attributes` devuelve los tiers reales + default al más barato disponible; el `adapter.publish` arma `tiersToTry = [pedido, ...disponibles]` y degrada ante "Not available quota". Por eso pedir `free` en un depto puede publicar como `silver` automáticamente.
- **Default del wizard = el tier más barato DISPONIBLE para la categoría** (free donde se ofrece, sino el siguiente: silver para depto/casa). El asesor puede subir de tier en el paso 3.

### ML: el mapa de categorías estaba TODO mal — falló en vivo el 2026-08-06

- **Symptom (en vivo, durante una demo):** el paso "Campos" del wizard no mostró ningún campo pero marcó "Completitud 100%" y dejó avanzar; al Publicar, ML rechazó con un JSON crudo en pantalla (`item.category_id.invalid — Make sure you're posting in a leaf category`).
- **Root cause:** `CATEGORY_MAP` en `lib/portals/mercadolibre/mapping.ts` tenía las 11 entradas MAL, y nada lo detectaba: 3 IDs no existían (404), 4 eran categorías PADRE (ML responde `200 []` a `/attributes` → el wizard leía "no pide nada" → 100%), y 3 eran hojas válidas pero del rubro EQUIVOCADO — "departamento en venta" iba a "Departamentos > **Alquiler**", que ML acepta sin chistar (el modo de falla peligroso: publica mal y nadie se entera). Los tests unitarios afirmaban el mapeo incorrecto y esta misma CLAUDE.md lo citaba como "ejemplo real": el sistema estaba roto y se auto-certificaba como correcto.
- **Fix (2026-08-06):** mapa reescrito con 18 combinaciones (6 tipos × 3 operaciones), TODAS verificadas contra la API real. En venta el nodo "Venta" NO es hoja: hay un 3er nivel y se usa "Propiedades Individuales" (p. ej. depto venta = `MLA401686`, casa venta = `MLA401685`). Guardas nuevas: `resolveCategory` devuelve `null` (sin fallback silencioso a la raíz `MLA1459`) y todos los llamadores lo manejan con `mensajeSinCategoria()`; `fetchCategoryAttributes` REVIENTA ante lista vacía ("vacío" nunca es "está todo bien"); `asegurarCategoriaPublicable()` re-chequea contra ML (existe + hoja + `listing_allowed`) antes de armar el aviso; el paso Campos del wizard BLOQUEA si no hay campos (antes: warning amarillo + `[].every() === true` + barra en 100%).
- **Errores de ML en castellano:** `explicarErrorMl()` en `client.ts` traduce el `cause[]` de ML; el JSON crudo va en `PortalAdapterError.original` y se persiste en `last_error` como `mensaje | detalle` (`mensajeYDetalle()`/`soloElMensaje()` en `lib/portals/types.ts` — la UI muestra solo el mensaje). **OJO:** los matchers de texto (descenso de tier "available quota", pausa diferida "not_yet_active") matchean sobre `paraElLog`, NO sobre `err.message` (el mensaje traducido ya no contiene los códigos).
- **Detection / regla:** NO agregar ni cambiar una entrada del mapa sin correr `npx tsx scripts/verify-ml-categories.ts` (consulta la API pública, sin credenciales: exige hoja + publicable + que la RUTA coincida con la operación — esto último es lo que caza un "venta→Alquiler"). La lección Meta ("test end-to-end real antes de declarar completa una integración") aplica a TODOS los portales.

### Fotos de portales: el límite es del AVISO, nunca de `properties.photos` (2026-08-06)

- **Symptom:** los avisos salían con 12 fotos aunque ML permite 30, y peor: una propiedad que pasaba por el wizard de ML quedaba con 12 fotos PARA SIEMPRE en todos los portales, la landing y Meta.
- **Root cause:** la ruta de guardado del wizard (`ml-preview` PATCH) persistía su selección con `.slice(0, 12)` sobre `properties.photos` — la columna COMPARTIDA. `ap-preview` hacía lo mismo con 20. El 12 además era inventado: `settings.max_pictures_per_item` = **30** en nuestras categorías (verificado 2026-08-06; `verify-ml-categories.ts` lo re-chequea en cada corrida).
- **Fix/regla:** los wizards eligen ORDEN, nunca el conjunto: las rutas usan `reordenarSinPerder` (`lib/portals/photo-reorder.ts`, puro y testeado — no pierde ni inyecta). El límite por portal vive en `lib/portals/photo-limits.ts` (`ML_MAX_FOTOS_AVISO`/`AP_MAX_FOTOS_AVISO` = 30) y se aplica SOLO al armar el payload. `StepImages` avisa "el aviso lleva las primeras N" si hay más.
- **Detection:** `scripts/audit-fotos-truncadas.ts` (solo lectura) lista propiedades con más archivos en Storage que fotos en la ficha.

### Argenprop publica en TODO el país (fuera de CABA habilitado 2026-08-06)

- **Antes:** `resolveLocalizacion` lanzaba "Por ahora la publicación en Argenprop soporta solo CABA" — era un atajo nuestro, no una restricción del portal.
- **Jerarquía real del catálogo (verificada EN VIVO con las credenciales, 2026-08-06):** `/v1/localizacion/paises` (PAIS_1=Argentina) → `/paises/PAIS_1/provincias` (24; PROVINCIA_1=Buenos Aires, PROVINCIA_2=Capital Federal) → `/provincias/{id}/partidos` (135 en BsAs; los nombres llevan prefijo "Partido de ") → `/partidos/{id}/localidades` → `/localidades/{id}/barrios`. Getters cacheados 24h en `catalog.ts`.
- **Resolver:** ficha con provincia/ciudad que DICE CABA → localidad 2102 + barrio OBLIGATORIO (regla de AP). Resto: provincia → partido → localidad con `matchLocalizacion` (puro: exacto normalizado sin "Partido de ", después contenido-más-largo, después `null` — nunca un parecido dudoso). Fuera de CABA el barrio es opcional. El fallback "barrio resuelve en catálogo CABA" solo aplica con provincia VACÍA (una ficha de provincia con barrio homónimo porteño no debe publicarse en Capital). Errores en castellano nombrando el campo de la ficha.
- **Verificación:** `scripts/verify-ap-localizacion.ts` (solo lectura, en vivo: CABA/Palermo, BsAs/Roque Pérez, BsAs/La Plata). El 401 "CRM no autorizado" que bloqueaba el QA quedó resuelto — las credenciales funcionan.

### ML `number_unit`: superficies y antigüedad EXIGEN unidad explícita

- **Symptom:** `POST /items` devuelve `400 validation_error — "Attribute COVERED_AREA with value 95 ... The provided unit is not valid. You can use a number followed by one of these valid units: [in², m², ...]."` (idem TOTAL_AREA, PROPERTY_AGE).
- **Root cause:** Los atributos `number_unit` necesitan número **+ unidad** (`"95 m²"`, `"15 años"`). Se rompía cuando el prefill/override del wizard mandaba el número pelado (`"95"`) y pisaba el valor con unidad que arma `derivedAttributes`. El QA automático no lo detectó porque no sobreescribía los atributos derivados — solo se reproduce pasando por el paso de Campos con un humano.
- **Fix:** `mapping.ts` `normalizeUnit()` normaliza al chokepoint (`*_AREA → " m²"`, `PROPERTY_AGE → " años"`) cualquier valor `number_unit` que llegue como número pelado, y el prefill (`derivedPrefill` en la ruta `ml-attributes`) ya incluye la unidad. Si en el futuro se publican terrenos, sumar FRONT/DEPTH (unidad `m`) a `normalizeUnit`.

### ML: cerrar un item en `not_yet_active` requiere activar→esperar→cerrar

- **Symptom:** `PUT /items/{id}` con `{status:'closed'}` devuelve `400 item.status.invalid — "Item in status not_yet_active is not possible to change to status closed. Valid transitions are [active, not_yet_active]"`.
- **Root cause:** Un item recién creado queda en `not_yet_active` mientras ML lo valida (asíncrono, puede tardar ~1–2 min). Desde ese estado solo se puede ir a `active`.
- **Fix (script/manual):** Para cerrar a mano: `PUT status:'active'` → pollear `GET /items/{id}?attributes=status` hasta `active` (esperar minutos, no segundos) → `PUT status:'closed'`. Ver `scripts/qa-publish-ml-test.ts` (`teardown` por propertyId con guard `[TEST`, o `force-close <itemId>` por id directo + sync DB) y `scripts/force-close-ml-item.ts`.
- **Fix (wizard, async):** El botón "Pausar"/"Cerrar definitivamente" del wizard, si el item está en `not_yet_active`, NO falla: la ruta `PATCH /ml-publish` marca el flag `needs_pause_after_active` / `needs_close_after_active` en `property_listings.metadata` y el worker pg_cron (`processPausesAfterActive` / `processClosesAfterActive` en `lib/portals/worker.ts`) lo pausa/cierra cuando ML lo activa (~1-2 min). La UI muestra "se cerrará automáticamente en 1-2 minutos".

### Draft del wizard vs worker pg_cron: usar status `'draft'`, NO `'pending'`

- **Symptom:** Un asesor entra al wizard, toca "Siguiente" en el paso 1, y a los <60s el aviso se publica solo (a medio configurar). Al volver, el wizard muestra el panel de gestión y ya no puede terminar.
- **Root cause:** El autosave del draft (`PATCH /ml-preview`) creaba la fila `property_listings` con `status:'pending'`. La columna `next_attempt_at` tiene `DEFAULT NOW()`, y el worker pg_cron (`processPublishes`) levanta `status='pending' AND next_attempt_at <= NOW()` → publica de inmediato. El status `pending` históricamente significaba "listo, publicar ya".
- **Fix:** El draft del wizard usa `status:'draft'`. El worker solo toca `'pending'`. El publish real (`POST /ml-publish`) pasa la fila a `'published'`. **Regla:** cualquier fila `property_listings` en `'pending'` será publicada por el worker — no usar `'pending'` para borradores/configuración intermedia.
- **Relacionado:** el worker DEBE reconstruir las `MlPayloadOptions` desde `property_listings.metadata` antes de publicar (`buildPublishOpts` en `lib/portals/worker.ts`); si llama `adapter.publish(property)` sin opts, ignora todo el draft (atributos/medios/tier) y republica con defaults.

### Editar precio y características desde la ficha (2026-08-14)

- **La landing pública YA lee estos datos EN VIVO — no hay nada que regenerar ni invalidar.** Los bloques toman precio, m², ambientes y fotos desde `property` (`lib/landing/registry.tsx`); `asking_price` **no existe** en `lib/landing/schema.ts`, así que nunca se congela en el documento guardado, y `/p/[slug]` se sirve con `cache-control: no-store`. Verificado contra producción: `scripts/verify-precio-landing.ts` compara el precio de la base con el HTML público de cada landing.
  - **Lo que SÍ queda viejo:** los textos que escribió la IA. Si alguno menciona un número (hoy hay uno con "80 m²"), editar ese dato no lo reescribe. La UI lo avisa.
- **Ruta propia `PATCH /api/properties/[id]/details` con lista blanca** (`lib/properties/editable-fields.ts`, módulo puro + 18 tests). **NO usar el `PUT /api/properties/[id]` genérico desde el navegador:** acepta cualquier columna del body, así que quien edita un precio podría mandar de paso `legal_status`, `assigned_to`, `status` o `commercial_status`. Al sumar un campo editable se toca SOLO la lista blanca.
- **Regla del guardado: al salir del campo (blur) o con Enter, NUNCA por tecla ni por temporizador.** Motivo concreto: para corregir 6 → 5 hay que vaciar el campo, y para escribir 1290000 se pasa por 1, 12, 129… Con la landing leyendo en vivo y tráfico pago encima, un autosave publicaría "US$ 12" o un dato en blanco. El primer diseño del panel tenía temporizador y los tests lo cazaron.

#### Las CINCO defensas del precio (cada una tapa un agujero real, encontrado por revisión adversarial)

El blur solo NO alcanzaba: quien tipea "12" de 1290000 y hace clic afuera publicaba US$ 12. Las defensas, en orden de fuerza:

1. **El campo muestra el número AGRUPADO mientras se escribe** (`lib/properties/money-input.ts`: 1.290.000, no 1290000) más una línea "Vas a publicar US$ …". Es la defensa más barata y la más efectiva: "12" y "1.290.000" dejan de parecerse y el error salta ANTES de guardar. Además tolera que se escriban los puntos de miles, que con `type="number"` producía basura.
2. **No se guarda tecleando**, sino al salir del campo o con Enter.
3. **Cambio brusco (>25%) o CUALQUIER cambio de moneda → confirmación** con los dos precios a la vista (`lib/properties/price-guard.ts`, puro). Una baja normal (4-15%) se guarda sola: un freno que salta siempre se vuelve ruido y se ignora.
4. **Mientras el cartel está abierto, el campo y el select quedan BLOQUEADOS.** ESTE ERA EL PEOR BUG: el cartel congelaba el valor del blur pero el campo seguía editable, así que corregir el número y apretar Confirmar publicaba el VIEJO (US$ 12) — el gesto más natural de recuperación era el que fallaba. El botón dice el monto exacto que va a publicar.
5. **El servidor repite el freno** (409 `requiereConfirmacion`): la confirmación corre en el navegador y un bug, una pestaña vieja o un llamado directo la saltean. La ruta relee el precio real de la base. La tarjeta ENTIENDE ese 409 y ofrece confirmar — si no, quedaba un callejón sin salida del que solo se salía recargando.

**Otras trampas que dejó la revisión adversarial (no repetirlas):**
- **El estado local se resincroniza con los props** (`useEffect` sobre `askingPrice`/`currency`). Sin eso, el campo conservaba el valor del montaje: si otra persona bajaba el precio, un clic adentro/afuera SIN escribir nada lo revertía en silencio (por debajo del 25% no saltaba ninguna alarma).
- **El techo del precio es POR MONEDA** (`TECHO_PRECIO` en editable-fields): 100M en USD, 200.000M en ARS. Con un techo único, una propiedad publicada en pesos quedaba imposible de editar —ni para BAJARLE el precio— con un mensaje que además mentía.
- **`sanearEdicion(body, monedaActual)`**: la ruta lee la propiedad ANTES de sanear, porque la moneda vigente define el techo.
- **El precio tiene UNA sola puerta.** El `PUT /api/properties/[id]` genérico ahora RECHAZA `asking_price`/`currency` con un 400 que apunta a `/details`; y los wizards de portales dejaron de reenviar `asking_price` (lo leían al abrirse y lo reescribían en cada guardado: bajar el precio en la ficha con el wizard abierto se revertía al avanzar un paso).
- **Límite conocido y aceptado:** si el precio nuevo queda CERCA del viejo, ninguna heurística de magnitud puede distinguir un error de un cambio legítimo (ej. propiedad en 130.000 y se tipea 129.000 queriendo 1.290.000). Contra eso juega la defensa 1: el número se ve agrupado y en limpio antes de guardar.
- Un guardado fallido **no** marca el campo como guardado: volver a salir del campo reintenta.
- **Los avisos ya publicados en los portales NO se actualizan solos** al cambiar el precio. La UI lo advierte; republicarlos es una acción aparte (sin decidir).
- El abogado no edita nada (403 en la ruta + gate `isAbogado` en la ficha).

### Multimedia de propiedad captada: fotos (orden=portada), video (archivo) y recorrido (enlace)

- **Modelo de datos:** las fotos viven en `properties.photos` (TEXT[]) — **el ORDEN del array es la verdad**: las 3 primeras son la portada y `photos[0]` es la miniatura en todo el sistema (listado, leads, portales). `video_url` queda RESERVADO para enlaces externos que consumen los portales (esperan algo tipo YouTube); el **video SUBIDO** (archivo) va en la columna nueva **`video_file_url`** (Storage, reproducido con `<video>`). El **recorrido virtual** es un enlace en `tour_3d_url`, embebido en `<iframe>`. Migración: `supabase/migrations/20260606000003_property_video_file_url.sql` (correr a mano en el Dashboard — Supabase CLI no conecta).
- **Subida:** SIEMPRE por **URL firmada directa a Storage** (`POST /api/properties/[id]/media/upload-init` → PUT a la signedUrl → `POST /media/commit`), NO multipart al server (evita el límite de body de Next.js). Mismo patrón que los documentos legales. El cliente sube en **lotes de 30** (la route cap a 30 por request) y escribe los resultados en **slots por índice** para preservar el orden de selección (las subidas paralelas resuelven en orden de finalización, no de índice).
- **Mutaciones:** `PATCH /api/properties/[id]/media` — `{photos}` (reorden, debe ser **permutación** del set actual), `{deletePhoto}`, `{video_file_url}`, `{tour_3d_url}`. NO usar el `PUT /api/properties/[id]` para media: ese tiene efectos secundarios (crea tarea + dispara email cuando status='pending_review').
- **Auto-avance:** `checkAndAdvanceProperty` se llama UNA vez en el commit del lote, nunca por archivo (evita disparos múltiples de la notificación de captación N8A/N8B).
- **Seguridad (lecciones del code-review):** (1) `tour_3d_url` se valida `https://` en el servidor antes de guardar — sin esto un `javascript:`/`data:` queda como `<iframe src>` = **XSS almacenado** (también en la landing pública `app/p/[slug]`). (2) El `{photos}` reorder valida que sea **permutación** de las fotos actuales — sin esto se inyectan URLs arbitrarias a `property.photos` (que van a `<img>` y a Meta/portales). (3) El commit valida que cada URL empiece con el prefijo de Storage de ESA propiedad; **normalizar el trailing slash de `NEXT_PUBLIC_SUPABASE_URL`** (`.replace(/\/+$/,'')`) o el prefijo no matchea y rompe todos los commits. (4) La route legacy `POST /api/properties/[id]/upload` quedó huérfana tras el rediseño y NO tenía auth — se le agregó `requireAuth` + 403 abogado (candidata a borrar más adelante).
- **UI:** los primitivos `components/ui/collapsible.tsx` y `tabs.tsx` se importan del paquete bundleado `radix-ui` (NO `@radix-ui/react-*` standalone). Galería con `@dnd-kit/*`. La página de detalle (`app/(dashboard)/properties/[id]/page.tsx`) es estilo iOS: documentación legal en desplegable maestro con resumen de estado, secciones (Datos, Historial) plegables, y el orden = resumen+acción arriba, historiales plegados abajo. El abogado NO ve Multimedia/Marketing/Archivar.
- **Limitaciones conocidas (aceptadas):** el append de `photos` en commit y el reorder son read-modify-write (no atómicos) — race posible bajo subidas concurrentes, baja probabilidad en uso real (un asesor por propiedad); un fix atómico requeriría RPC + migración. Ante fallo de commit tras un PUT exitoso queda un objeto huérfano en Storage (solo `console.warn`); costo tolerable.
- **Planos (2026-07-18):** columna `properties.plans` (TEXT[], migración `20260718000001_property_plans.sql`), espejo de `photos`: `kind:'plan'` en `upload-init`/`commit` (carpeta `properties/{id}/plans/`, hasta 100 MB c/u — PDFs grandes OK porque van directo a Storage, sin comprimir) y `{deletePlan}` en el PATCH. El path incluye el nombre original saneado (`{uuid}-{nombre}.{ext}`) y la UI deriva la etiqueta con `planLabelFromUrl()` (`lib/properties/media.ts`) — si se cambia el formato del path, actualizar ese parser. El commit de planos NO llama a `checkAndAdvanceProperty` (no cuentan para completar la captación). UIs: pestaña Planos en `PropertyMediaCard` (`PlansPanel.tsx`) y card opcional en `properties/new` que sube vía `lib/properties/upload-plans.ts` DESPUÉS de crear la propiedad (y después de avanzar el deal). No se publican en portales ni en la landing.

### Panel de negocio en /metrics (2026-11-04, PR #71)

- **Qué es:** pestaña "Panel de negocio" de `/metrics` para la reunión de los viernes: embudo de tasación y clase (alcance → captaciones), plata (ventas, reparto, márgenes, costo por captación y máximo 3:1), landings/A-B/video y planificador. Spec: `docs/superpowers/specs/2026-11-04-panel-metricas-negocio-design.md`.
- **La lógica de conteo es un PORT del script con que se validó el año a mano** (`lib/metrics/panel/personas.ts` ← `scripts/metricas/tablas-mensuales.py`): persona única por paso y embudo, pruebas y colegas afuera, el sistema viejo (GHL) se lee del "Stage GHL" de las notas. Coincide mes a mes con "Meta y embudos mes a mes". Si se toca una regla, correr `scripts/metricas/verificar-panel.ts` y comparar.
- **Días en hora ARGENTINA**, no `slice(0,10)` del timestamp UTC (una solicitud de las 22:30 caería al día siguiente).
- **Visitas = personas distintas por día**, desde el 20/07/2026 (landings propias); antes, las de Meta. La landing `alto_valor` queda afuera. La plataforma cuenta más que Meta (Meta solo cuenta si carga su píxel).
- **Plata:** tablas `ventas`, `gastos_fijos`, `hitos_metricas`, `meta_reach_cache` (migración `20261104000003`). El reparto (todas las partes salen del honorario cobrado; asesor 20/50, Julián 20 si embudo, referidor 20) se CALCULA en `reparto.ts`, nunca se guarda. La venta se crea sola al marcar la propiedad reservada/vendida (`venta-propiedad.ts`, best-effort con warning).
- **Período comparado antes de 01/2026:** no hay gasto de Meta cargado → "sin dato", nunca $0 (si no, variaciones de +900%).
- **Rutas del panel** usan `accesoMetricas()` (401/403 en JSON), no `requirePermission` (redirige y el fetch recibe HTML con 200). Ojo: el middleware igual contesta `{"error":"unauthorized"}` antes a un pedido sin sesión.

### Buscar texto en Postgres sin `unaccent`: `imatch` + clases de caracteres (2026-09-03)

- **Qué es:** el buscador de texto libre de los dos listados (Historial de Tasaciones y Propiedades) y su filtro de precio. Piezas: `lib/filters/busqueda-texto.ts` (puro, 40 pruebas) → `GET /api/appraisals` y `GET /api/properties` → `getPropertiesListPage`. Los controles: `components/filters/BusquedaTexto.tsx` y `RangoPrecio.tsx`, sobre `use-borrador-con-espera.ts` + `lib/filters/borrador-filtro.ts`.
- **Por qué NO `ilike`:** ignora mayúsculas pero NO tildes, y los datos mezclan las dos formas ("Diaz Velez" sin tilde, "Ciudad Autónoma" con tilde). La extensión `unaccent` **no está instalada** y PostgREST no sabe llamar funciones sobre columnas dentro de un `or()`. La salida sin tocar infraestructura es **`imatch`** (el `~*` de Postgres) con cada vocal convertida en clase: `d[iíìîï][aáàâäã]z`.
- **TRAMPA 1 — el texto de la persona NO es una expresión regular.** Sin escapar, buscar `2*D` devolvía **17 fichas en vez de 1** y un paréntesis suelto tiraba `400 invalid regular expression`.
- **TRAMPA 2 — dentro de comillas de PostgREST hay que DUPLICAR la barra invertida.** PostgREST usa `\` como su propio escape y se come una: `"2\*D"` llega a Postgres como `2*D` (otra vez 17 fichas); `"2\\*D"` llega como `2\*D` y devuelve 1. Y las comillas no son opcionales: una coma cruda rompe el árbol lógico (`PGRST100`). Son DOS capas de escapado: `patronRegex` produce barras simples, `valorPostgrest` las duplica — **no mezclarlas**.
- **TRAMPA 3 — macOS entrega el texto DESCOMPUESTO (NFD).** La "ó" copiada del Finder, de un PDF o de la terminal son DOS caracteres: `o` + U+0301. Sin `normalize('NFC')` el patrón exige esa tilde suelta literal y la búsqueda devuelve **cero fichas, sin error** — quien busca concluye que la propiedad no está cargada. Es el mismo U+0301 que rompe Turbopack por el nombre de esta carpeta.
- **TRAMPA 4 — el tope del TEXTO no acota la DIRECCIÓN.** Cada vocal se vuelve una clase de 6 caracteres que codificada pesa ~35, y cada palabra repite la condición para todas las columnas: el mismo tope de 80 caracteres produce direcciones de 1,4 KB a 15 KB. Medido: 33 palabras de una letra (65 caracteres, DENTRO del tope) → dirección de 10,9 KB → `UND_ERR_HEADERS_OVERFLOW` → **500**. Por eso el tope real (`MAX_CARACTERES_CONSULTA`) es sobre lo que pesa la consulta ya codificada, no sobre el texto. La primera palabra entra siempre: si la lista quedara vacía, buscar mostraría TODO, mentira peor que un error.
- **Varias palabras = Y de O:** una condición `or()` por palabra, y varios `.or()` sobre la misma consulta **se combinan con Y** (postgrest-js hace `searchParams.append`). Verificado: "almagro 3841" → 1 ficha, "almagro palermo" → 0.
- **`description` no se puede buscar** sin tocar `vw_properties_list`: no está en la vista.
- **Un control con espera necesita las TRES reglas juntas** (`lib/filters/borrador-filtro.ts`): el campo no se lee de la dirección (iría a los saltos), pero tampoco la ignora ("Limpiar todo", botón atrás), y lo que vuelve después de escribir es el ECO propio, no un cambio de afuera. Además **la espera pendiente hay que cancelarla cuando el filtro cambia desde afuera**: sin eso, escribir y tocar "Limpiar todo" hacía que la limpieza se deshiciera sola unos milisegundos después.
- **Verificación:** probe contra la API REAL (13 chequeos). Nada de esto se dedujo — todo se comprobó pegándole a Supabase.

### iCloud vacía los archivos del proyecto y cuelga tsc, vitest y git (2026-08-24)

El proyecto vive en `~/Documents`, que iCloud sincroniza. Con "Optimizar
almacenamiento del Mac" activado, iCloud sube los archivos y **borra su
contenido del disco**: quedan marcados `dataless`. Leer uno BLOQUEA hasta que
iCloud lo baje, y a veces no baja.

- **Síntomas, todos con la misma causa:**
  - `tsc --noEmit` se queda para siempre. No es lentitud: consume ~2 segundos de
    CPU en 10 minutos y se queda en **0%**. Pasa igual con un tsconfig de 15
    archivos.
  - Los tests con `@vitest-environment happy-dom` fallan con *"Failed to start
    forks worker … Timeout waiting for worker to respond"*. Los de entorno
    `node` sí corren (sus archivos ya estaban materializados).
  - `git status` tarda minutos; `git commit` muere con
    `index.lock write error: Operation timed out` (iCloud bloquea también las
    ESCRITURAS, y `.git/objects` está evacuado igual que el código).
- **Detección:** `ls -lO <archivo>` y buscar la bandera `dataless`. O
  `ps aux | grep tsc`: si el tiempo de CPU no crece, no es carga de la máquina.
- **Arreglo de fondo (del usuario):** desactivar "Optimizar almacenamiento del
  Mac" en Ajustes → Apple ID → iCloud → iCloud Drive, o sacar el proyecto de
  `~/Documents` (p. ej. a `~/dev/`).
- **Arreglo de emergencia:** forzar la materialización LEYENDO los archivos —
  `brctl download` solo la PIDE y no espera:
  ```bash
  find lib app components types hooks -type f \( -name "*.ts" -o -name "*.tsx" \) \
    -print0 | xargs -0 -P 12 -n 20 cat > /dev/null
  find .git -type f -print0 | xargs -0 -P 16 -n 50 cat > /dev/null   # para git
  ```
- **La vía rápida para verificar (la que terminó funcionando):** copiar el
  código a disco local (`/private/tmp/...`), correr ahí `npm install
  --ignore-scripts` y desde ahí `tsc` y `vitest`. La suite completa pasó de
  colgarse a **20 segundos**, y los tests de componente —que en iCloud nunca
  arrancaban— corrieron sin tocar una línea.
  - OJO: `npm ci` **falla** en este repo, `package-lock.json` está desfasado de
    `package.json` (faltan las dependencias de `@testing-library/dom`). Usar
    `npm install`. Si Netlify alguna vez cambia a `npm ci`, el deploy se cae.
  - Al comparar resultados, copiar TODO lo que los tests leen (`emails/`,
    `supabase/migrations/`): si falta algo, aparecen fallas que no son reales.
- **Hipótesis descartada (para no volver a perseguirla):** que el
  `node_modules` enlazado del worktree rompiera el `exclude` del tsconfig.
  Falso — `tsc --showConfig` mostró los 15 archivos correctos, y el mismo
  cuelgue ocurre en el checkout principal con `node_modules` de verdad.
- **Antes de culpar a un cambio propio:** correr un test viejo del mismo tipo
  sin tocar nada. Si también falla, es el entorno.

### La ubicación se ELIGE de una lista; el texto libre no publica (2026-08-24)

- **Symptom:** "Rogelio Vidal 6136" no se podía publicar en Argenprop:
  *"Cargá la provincia en la ficha para publicar en Argenprop fuera de CABA
  (ciudad recibida: General San Martín)"*.
- **Root cause (encadenado):** (1) el alta **nunca pregunta la provincia** —
  pedía Barrio y Ciudad como texto libre, con Ciudad por default `'CABA'`;
  (2) la provincia solo se deducía al geocodificar y `deriveProvince()` solo
  sabe reconocer Capital (fuera de CABA devuelve `null`), así que TODA propiedad
  de provincia cargada a mano quedaba sin provincia; (3) Argenprop publica en
  todo el país desde el 2026-08-06 pero exige provincia → partido → localidad;
  (4) aun cargándola a mano, el texto libre es una lotería contra el catálogo:
  el partido es `"Partido de General San Martín"`, la localidad
  `"General San Martin"` **sin tilde**, y `"Villa Libertad"` no es localidad
  sino `BARRIO_323`. `matchLocalizacion` devuelve `null` ante ambigüedad A
  PROPÓSITO (publicar en el partido equivocado manda el aviso a 90 km).
- **Fix:** selector en cascada alimentado por el catálogo REAL
  (`components/properties/LocationPicker.tsx` + `GET /api/locations/argenprop`),
  usado en el alta y en la ficha (`PropertyLocationEditor` →
  `PATCH /api/properties/[id]/location`, ruta dedicada: el `PUT` genérico crea
  tarea y manda mail al pasar a `pending_review`). Lo que se guarda lo decide el
  módulo PURO `lib/properties/location-selection.ts`.
- **Columna nueva `properties.location_refs jsonb`** (migración
  `20260824000001`, aplicada y verificada con
  `scripts/apply-location-refs-pg.ts`): guarda los identificadores del catálogo
  por portal. `adapter.resolveLocalizacion` los usa PRIMERO y no vuelve a
  emparejar nombres; sin ellos cae al camino heredado, así que las fichas viejas
  siguen publicando igual.
- **Capital NO es un caso especial:** en el catálogo tiene la misma jerarquía de
  4 niveles (`PROVINCIA_2 → PARTIDO_135 → LOCALIDAD_2102 → 54 barrios`). Lo
  único distinto es que ahí el barrio es OBLIGATORIO.
- **Decisiones que viven en el módulo puro, no en la pantalla:** Capital se
  guarda como `province='CABA'` (es lo que ya entienden el adapter, el mapeo de
  ML y el geocoder); `city` es la **localidad**, no el partido; sin barrio,
  `neighborhood` toma el nombre de la localidad (la columna es NOT NULL); y si
  el nombre que YA estaba escrito es el mismo salvo tildes, **no se pisa** (el
  catálogo escribe "Villa Pueyrredon" y ese texto sale también en la landing y
  en el copy de los anuncios pagos).
- **Nunca trabar el alta por un portal caído:** si el catálogo no responde, el
  endpoint devuelve **503 con `catalogoNoDisponible`** y la pantalla vuelve a
  los campos de texto con un aviso.
- **Trampa que se repite en esta ficha:** `PropertyData` en
  `app/(dashboard)/properties/[id]/page.tsx` es una lista EXPLÍCITA de campos.
  La API hace `select('*')`, pero lo que no está declarado ahí llega
  `undefined` a las pestañas — ya había pasado con `appraisal_id`. Al sumar una
  columna que la ficha lee, declararla también acá.
- **Backfill:** `scripts/backfill-property-location.ts` (simulacro por defecto,
  `--commit` para escribir). Solo escribe cuando el resultado es INEQUÍVOCO; sin
  provincia recorre las 24 y exige un único candidato.

### Consultas por propiedad: FK real, no la convención notes

- Desde la migración `20260711000001`, `portal_inquiries.property_id` y
  `portal_property_map.property_id` son FKs reales a `properties(id)` (ON DELETE
  SET NULL). La convención `notes='property:<id>'` SIGUE VIVA solo como clave de
  dedup de `syncPortalPropertyMap` — NO usarla para joins nuevos; usar la FK.
- Métricas: RPCs `get_property_inquiry_counts` / `get_inquiries_summary`
  (`20260711000002`), base temporal `COALESCE(received_at, created_at)::date`.
  Panel en `/metrics` + pestaña Consultas en la ficha. Conteo query-time; si el
  volumen algún día lo exige, agregar rollup DETRÁS de la misma RPC.
- Gate de deploy: esas 2 migraciones deben correrse ANTES de deployar código que
  escribe `property_id` (el INSERT del cron falla sin la columna → se rompe la
  ingesta de consultas).
- Tras el deploy, en orden: (1) correr `scripts/backfill-map-property-links.ts
  --commit` (linkea filas del mapa sin FK — p. ej. las sembradas por CSV — a
  properties por dirección); (2) esperar/forzar una corrida de
  `refresh-portal-map` (cura las filas zonaprop legacy sin notes); (3) re-correr
  el UPDATE #4 de la migración `20260711000001` (idempotente) — propaga la FK a
  las consultas históricas y a las ingresadas entre migración y deploy.

### Editar un aviso YA publicado (ML + Argenprop) y el envío automático — 2026-09-30 (PR #34)

- **Qué es:** botón "Editar datos del aviso" en el panel de gestión de ML y de Argenprop (`EditarAvisoPanel.tsx`) → `GET/POST /api/properties/[id]/ml-aviso` y `/ap-aviso`. Antes, con el aviso publicado no se podía tocar nada y el equipo corregía a mano en los portales.
- **Regla madre de TODA escritura a un portal: leer el aviso VIVO → aplicar SOLO lo cambiado → enviar completo.** Módulos puros: `lib/portals/edicion-comun.ts`, `mercadolibre/edicion.ts` (`armarActualizacionMl`), `argenprop/edicion.ts` (`armarAvisoActualizado`). Argenprop `PUT /v1/avisos` REEMPLAZA el aviso entero (GET devuelve "Muy_Bueno"/`SubTipo`; el PUT quiere "MUY_BUENO"/`Subtipo` y `Localizacion` solo con Ids). `adapter.update(property, id)` quedó en DESUSO (tira error): reenviaba la ficha entera y pisaba lo corregido a mano.
- **ML medido con un ítem [TEST] (sonda 2026-09-30):** un PUT con TODOS los atributos escribibles no pierde ninguno; un PUT parcial FUSIONA; `{ value_name: '' }` borra un atributo (`ML_VALOR_VACIO`), `{ value_id: '-1' }` lo deja como "No aplica". Se excluyen `read_only`, `fixed` y los calculados (`HAS_LOWER_PRICE`…). ML normaliza títulos ("[TEST" → "[test"): los guards de scripts deben mirar el título de la FICHA.
- **Envío automático:** el trigger `requeue_listings_on_update` (migración `20260930000001`) solo reacciona a `asking_price`, `photos`, `expensas` y anota `metadata.cambios_ficha`; el worker (`processUpdates` + `lib/portals/cambios-ficha.ts`) aplica solo eso sobre el aviso vivo, re-lee la metadata antes de escribir (no pierde un cambio hecho durante el envío), nunca manda una lista de fotos vacía, y a los 3 fallos deja `actualizacion_fallida` visible con "Reintentar" (`POST /portal-actualizacion`). Título y descripción ya NO viajan solos: los wizards los escriben en la ficha y publicar en Argenprop le cambiaba el título a ML. Una marca `needs_update` sin `cambios_ficha` se limpia SIN enviar.
- **Orden de despliegue (si se toca esto):** primero el código, ENSEGUIDA la migración. Con el trigger nuevo y el worker viejo se reenvía la ficha entera; confirmado en el QA: el worker viejo borró el `AptoCredito` de Argenprop a los ~40 s de editar expensas.
- **Montos:** `numeroArgentino()` (edicion-comun) interpreta "$600.000", "600.000,50", "US$ 500". Sin eso, `Number("600.000")` = 600 (pasó en tres lugares). Expensas de ML siempre con unidad; USD/UVA se respetan (ML acepta las tres). Unas expensas editadas en un portal se escriben en `properties.expensas` SOLO después de que el portal aceptó, y el trigger las lleva al otro.
- **Argenprop suma "Apto crédito"** (campo top-level `AptoCredito`, nunca en Caracteristicas) **y "Apto profesional"** (solo DEPARTAMENTO/PH). Aparecen también en la Sección 08 de la visita.
- **Pendiente (Parte 2):** diccionario común para cargar un dato una vez para los dos portales, `properties.amenities` → portales, el resto del catálogo de Argenprop (≈150 datos: `GET /v1/catalogo/categorias/{CAT}/caracteristicas`), apto crédito/profesional en CASAS de ML (ML los marca `hidden`).
- **Pruebas:** `npx vitest run --config vitest.editar-aviso.config.ts` (~1 s, 207 pruebas).
- **OJO (2026-11-11):** el precio ya NO viaja solo — ver la sección siguiente.

### Cambiar tipo / operación / precio con avisos publicados: se PREGUNTA (PR #78 y #79, 2026-11-11)

- **Qué es:** al guardar tipo, operación, precio o moneda en "Modificar ficha" de una propiedad con avisos publicados o pausados, se abre **"¿Actualizamos los avisos?"** (`components/properties/portales/SincronizarPortalesDialog.tsx`): una fila por portal, marcada por defecto, con qué cambia y qué va a pasar; "Actualizar avisos" / "Ahora no". Si un aviso no coincide con la ficha (o se eligió "Ahora no"), la ficha muestra una franja con **"Revisar"** (`AvisosDesincronizados.tsx`). Rutas: `GET /api/properties/[id]/portales/diferencias` y `POST /portales/sincronizar {portal, planB?}` — UNA llamada por portal (techo de Netlify). Orquestación pura e inyectable: `lib/portals/sincronizar-portal.ts`; diferencias: `lib/portals/diferencias-con-ficha.ts`. Spec: `docs/superpowers/specs/2026-11-11-cambios-ficha-a-portales-design.md`.
- **El precio dejó de viajar solo** (migración `20261111000001`, aplicada): el trigger `requeue_listings_on_update` ya NO reacciona a `asking_price`; fotos y expensas siguen solas. Un cambio de precio llega a los portales solo si alguien confirma el cuadro.
- **MercadoLibre — tipo/operación en el MISMO aviso:** `PUT /items/{id}` con `category_id` nuevo + los atributos fijos de la categoría nueva (`tags.fixed`, su `values[0]`: PROPERTY_TYPE/OPERATION/OPERATION_SUBTYPE) + precio. Mismo id, conserva visitas y preguntas. Precio y `currency_id` SIEMPRE juntos (solo moneda → `item.price.invalid`). **ML cambia el permalink** (`departamento.mercadolibre…` → `casa.mercadolibre…`): se relee y se guarda el nuevo (el viejo redirige). Si ML rechaza → plan B con confirmación aparte: publicar uno nuevo, después cerrar el viejo (`metadata.reemplazo_pendiente` lo retoma si se corta).
- **Trampa ML (QA):** con el aviso **recién publicado** (`not_yet_active`, 1-3 min) ML responde `item.category_id.not_modifiable`. NO es un error de mapeo ni amerita plan B (el viejo tampoco se puede cerrar desde ese estado): la pantalla dice "esperá un par de minutos" (`MENSAJE_ML_PROCESANDO`).
- **Argenprop — el tipo NO se cambia en el lugar** (`PUT` → `PUB001`). Se **elimina y se vuelve a publicar** (`republicarAviso`): características filtradas al catálogo de la categoría nueva (salvo `SUPERFICIE_TOTAL`, que Argenprop guarda igual), fotos de la ficha (tope 30), CASA con `Subtipo:'CASA'`. Cambia el IdAviso → se actualizan `external_url`, `metadata.aviso_id` y el mapa de consultas. Operación y precio sí van por PUT (`AptoCredito=false` si no es VENTA, sino `PUB003`).
- **Trampa Argenprop — código ocupado por un aviso ELIMINADO (Olmos 585):** un aviso eliminado desde la API desaparece (GET → 404) y su `Codigo` queda libre; pero uno que quedó en `EstadoPublicacion: ELIMINADO` y **se sigue pudiendo leer** OCUPA su código para siempre: POST → `ENT002`, y el PUT de respaldo → `PUB001` porque el viejo era de otro tipo. `publicarConCodigoLibre` (`argenprop/cambio-categoria.ts`) lee qué ocupa el código: si está ELIMINADO publica con el siguiente (`…r2`, `…r3`; la raíz es hex, nunca tiene `r`), y si está vivo decide el llamador (el asistente hace PUT; la republicación solo lo acepta si ya es del tipo nuevo). **Un error al leer frena todo** — nunca se publica a ciegas un posible duplicado. Por eso `external_id` PUEDE no ser `apCodigo(property)`: usar siempre el guardado (`metadata.codigo` / `external_id`), nunca recalcularlo.
- **Concurrencia:** reserva atómica por listing con `reclamar_sync_listing` / `liberar_sync_listing` (migración `20261111000002`, SECURITY INVOKER, solo `service_role`; reserva vencida a los 3 min). Toda escritura de metadata re-lee y fusiona solo sus claves (`fusionarMetadata`). Un aviso pausado sigue pausado (AP: `setEstado suspendido`; ML: `needs_pause_after_active`).
- **Aviso muerto:** si el aviso registrado está cerrado (ML) o ELIMINADO/404 (Argenprop), la fila dice "El aviso ya no existe en {Portal}; volvé a publicarlo desde su asistente" y no ofrece sincronizar.
- **Auditoría:** cada acción queda en `property_publish_events` con `payload.origen='sincronizar'`, los campos (antes→después), la acción y el actor.
- **QA hecho (2026-11-11, propiedad `[TEST SINCRONIZAR]` publicada en los dos portales, dada de baja al final):** 10/10 criterios de la spec — cuadro con los dos portales; ML depto↔casa en el mismo aviso; Argenprop republicado (CASA, 7 características, 3 fotos, mapa y listing con el IdAviso nuevo); "Ahora no" no mandó nada en 90 s; destildar un portal no lo toca; franja + "Revisar"; abogado 403; auditoría completa. El plan B de ML y el "republicar falló" quedaron cubiertos por pruebas, no forzados en vivo.
- **Pruebas:** `npx vitest run -c vitest.cambios-ficha.config.ts` (~1 s, 420) y `npx tsc --noEmit -p tsconfig.cambios-ficha.json`.

### La publicidad de los portales NO es una consulta (2026-09-25)

- **Síntoma:** llegaban avisos de WhatsApp al equipo por consultas de propiedades
  de OTRAS inmobiliarias, sin interesado, sin teléfono y con el email de la
  propia casilla como "interesado". Casos: #463 y #485.
- **Causa:** el 5/9 Argenprop empezó a mandar su newsletter ("🚩 Hoy ingresó esta
  nueva propiedad Diego!") desde **`noresponder@argenprop.com`, la MISMA
  dirección por la que llegan las consultas reales**. `isLeadEmail` decide por
  REMITENTE para Argenprop —ZonaProp tiene un relay propio y ML exige un asunto—
  así que toda esa publicidad entraba. 10 en 20 días: ruido para Diego y 6% de
  basura en el conteo de septiembre.
- **Fix:** `lib/integrations/portal-inquiries/es-consulta.ts`, enganchado en el
  cron DESPUÉS de parsear y ANTES de `stats.parsed++`/match/insert. La regla es
  **doble**: se descarta solo si (1) no trae NINGÚN dato del interesado —ni
  nombre, ni teléfono, ni un email distinto de `GMAIL_IMPERSONATE_EMAIL`— **y**
  (2) el asunto no matchea ningún formato de consulta conocido del portal
  (`FORMATOS_DE_CONSULTA`, sacados de las 482 consultas guardadas, no inventados).
- **Por qué doble, y no cualquiera de las dos sola:** solo (1) tiraría consultas
  reales —**MercadoLibre oculta el contacto de quien pregunta**, y Argenprop tiene
  un tercer formato raro ("Felicitaciones… hay alguien interesado") que a veces
  viene vacío y fue un lead real en junio—; solo (2) sería una lista blanca que
  se rompe sola el día que un portal estrene un formato.
- **⚠️ NO usar el triángulo del mensaje como criterio.** Es la salida que parece
  obvia y es la peor: sobre 60 días, de **139 consultas con ⚠️, 129 eran personas
  reales** preguntando por avisos NUESTROS que todavía no están en el mapa
  (publicados a mano, códigos sin cruzar). Callarlas son ~2 interesados perdidos
  por día. El ⚠️ dice "no reconocí el aviso", no "no es una consulta", y está
  puesto justamente para que se note que falta cargarlo.
- **Lo descartado queda anotado** en `portal_emails_descartados` (migración
  `20260925000001`, RLS, lectura para operaciones) con su motivo, y el cron lo
  cuenta en `descartados`. Un filtro que tira en silencio es peor que el problema
  que arregla: el día que un portal cambie el formato, el síntoma sería "dejaron
  de llegar consultas" y esta tabla es el único lugar donde mirar.
- **Detección:** `SELECT * FROM portal_emails_descartados ORDER BY created_at DESC`
  — si aparece algo que era una consulta de verdad, el formato del portal cambió.
  Y al revés: si vuelve a colarse publicidad, mirar qué dato del interesado trajo.
- **Limpieza de las que ya habían entrado (2026-09-25, con el OK del dueño):** se
  sacaron las 10 de `portal_inquiries` con
  `scripts/limpiar-consultas-publicidad.ts`, que NO tiene una lista escrita a
  mano: reusa `esConsultaDeVerdad`, la misma función del cron, y aborta si alguna
  candidata tiene datos de una persona o si son más de 15. Cada una quedó anotada
  en `portal_emails_descartados` antes de borrarse, con respaldo JSON. Septiembre
  pasó de 173 a **163 consultas reales**. Borrar una consulta arrastra en CASCADA
  sus filas de `portal_inquiry_notifications` (los avisos que se mandaron por
  ella): es correcto, eran avisos de algo que no era una consulta.

### La respuesta automática al interesado está FRENADA A PROPÓSITO

**No es un bug. No lo "arregles".** `consulta_respuesta_enabled` está en `true`,
pero `ai_agent_settings.consulta_test_phones` tiene dos números (Diego y Julián)
y `decidirEnvio` (`lib/leads/consulta-envio.ts`) solo le escribe a los de esa
lista mientras tenga algo. Efecto medido el 2026-09-25: en septiembre entraron
148 consultas, 131 con teléfono, y **ningún interesado real recibió el mensaje**.

El dueño lo sabe y es deliberado: **falta la aprobación de Diego para que el
sistema le hable a los clientes** (decisión 2026-09-25). Para activarlo se vacía
esa lista — y recién ahí conviene revisar el resto del camino, porque nunca
corrió contra gente de verdad.

---

## Datos de Mercado por Barrio (tasador) — 2026-07

> **CAMBIO 2026-09-11 (decisión del dueño): los datos POR BARRIO ya NO van en el PDF.** El panel
> "Datos de <barrio>" (precio promedio/usado/pozo/a estrenar/alquiler/renta/deptos + mapa) y la dona
> "Tipos de propiedades en <barrio>" se sacaron de `PDFReport.tsx` (los componentes `BarrioPanelPDF` y
> `TiposPDF` se borraron). Motivo: son precios de avisos públicos, que van por encima de lo que
> realmente se vende, y jugaban en contra en la negociación. El bloque de mercado del PDF quedó en
> **2 páginas** (stock CABA + escrituras) con datos, o 1 legacy con las dos imágenes. Los slots de
> Configuración son ahora solo `stock-departamentos` y `escrituras-caba` (`market-images` y
> `upload-market-image`). El job **`market-data-zonaprop` está DESPROGRAMADO** (migración
> `20260911000001`, aplicada con `scripts/apply-market-data-zonaprop-off-pg.ts`): ya no gasta
> ScraperAPI. `market-data-core` sigue (stock + escrituras); como efecto lateral sigue guardando
> los precios por barrio de Bryn (fetch gratis) en `market_snapshot_neighborhood` — los datos
> quedan por si más adelante se les da otra forma. Para volver a encender los tipos por barrio:
> re-correr `20260701000012` y restaurar el botón "Refrescar tipos (lote)" en Configuración.
> Lo que sigue abajo describe el sistema completo tal como se construyó; lo del barrio aplica solo a
> la ingesta/almacenamiento, no al PDF.

- **Qué es:** las 4 secciones de mercado del PDF (stock, escrituras, datos del barrio, tipos) se ingestan solas y 2 son POR BARRIO. Spec: `docs/superpowers/specs/2026-07-01-datos-mercado-por-barrio-design.md`.
- **Fuentes (las 4 automáticas desde 2026-07-02):** JSON Bryn (precio 48 barrios + kpis; fallback: data-* del SVG del mapa), RSS Colegio de Escribanos (escrituras + imagen a Storage `market-data/escrituras/{period}.jpg`), Zonaprop `/barrios/capital-federal/{slug}` vía ScraperAPI (6 conteos, parser VERIFICADO contra HTML real: los counts viven en `.en-numeros .custom-chart-legend`, no en JSON embebido; slug especial: `nueva-pompeya → pompeya`), e **Infogram (composición del stock) vía ScraperAPI `render=true&wait_for_selector=svg`**: el embed trae 24 charts "live" con `chartData.data` vacío y el endpoint directo `getLiveData` da 401 — pero el render hidratado SÍ expone todo (pie-labels `igc-graph-pie-label` "Inmobiliaria 98.70%" + tabla de tipos en celdas `igc-table-cell`). `parseHydratedInfogram()` en `lib/market-data/sources/infogram.ts`; cada fetch cuesta ~10 créditos (1×/día vía cron). Plan B documentado: `&screenshot=true` expone header `sa-screenshot` con URL de PNG.
- **Tablas:** `neighborhoods` (48+General), `market_snapshot_caba` (UNIQUE period), `market_snapshot_neighborhood` (UNIQUE neighborhood_id+period), `market_data_refresh_state` (observabilidad). Histórico ilimitado; upserts con merge (fallo parcial NUNCA borra lo capturado).
- **Cron pg_cron:** `market-data-core` (diario 09:15 UTC, 3 GETs) y `market-data-zonaprop` (cada 2h, lotes de 12 pendientes, sale temprano si el período está completo). Auth DUAL (env CRON_SECRET o cron_config) — env-only da 403 con los jobs actuales.
- **Congelado:** `appraisals.neighborhood_slug` + `market_period` (se setea al CREAR, nunca en updates). Tasaciones legacy (null) → el PDF renderiza el camino de imágenes de siempre (`market-images`/estáticas). El resolver (`lib/market-data/resolver.ts`) sirve `(slug, period)` con fallback al último período disponible.
- **PDF:** con `marketData` → 4 páginas data-driven (dashboard stock, escrituras, panel+mapa con barrio resaltado, dona de tipos); cada sección cae a su imagen legacy si SU dato falta. Mapa: `lib/market-data/caba-map-paths.ts` (generado por `scripts/extract-caba-map.ts`; fix villa-general-mitre aplicado; los <path> de la fuente NO se autocierran — regenerar solo con el script).
- **Gotcha PDFViewer ("n1 is not a function"):** el host-config de @react-pdf NO implementa `detachDeletedInstance`; el reconciler de React lo llama al ELIMINAR nodos en un update en vivo del `PDFViewer` → crash irreproducible en node/build (un render fresco nunca elimina). Gatillo típico: un prop async (ej. `marketData`) llega DESPUÉS de que el visor montó y cambia la ESTRUCTURA del documento (páginas agregadas/quitadas). Guardas en `PDFPreviewModal.tsx`: (1) el JSX del preview es inline con props crudas estables; (2) el `<PDFViewer>` lleva un `key` derivado de los insumos estructurales async (marketData/advisorPhotoUrl) que fuerza REMONTAR el visor en vez de difear — NO quitar ese key; (3) SEGUNDO gatillo: dos renders de @react-pdf CO-PRESENTES (visor montado + `pdf().toBlob()` de la descarga) comparten estado interno y corrompen el visor vivo → `handleDownload` hace `flushSync(setIsDownloading(true))` y el visor se DESMONTA (branch "Generando el PDF...") mientras se genera el blob — NO quitar ese desmontaje. Verificación real solo en navegador (tsc/build/node-render no lo detectan).
- **Gotcha Infogram/Zonaprop:** parsers FALLAN RUIDOSO ante shape nuevo (estado `failed` en `market_data_refresh_state`, visible en Configuración) — nunca datos a medias. Override manual: Configuración → "Override manual" (los 4 slots legacy siguen operativos).
- **Gate de migraciones/deploy:** las migraciones `20260701000010` y `20260701000011` deben estar corridas en el Dashboard de Supabase ANTES de deployar este código — el INSERT de `appraisals` incluye `neighborhood_slug`/`market_period`, así que sin esas columnas crear una tasación falla en producción. La migración `20260701000012` (pg_cron, jobs `market-data-core`/`market-data-zonaprop`) se corre DESPUÉS del deploy final (necesita que la URL del sitio ya esté sirviendo las rutas `/api/cron/refresh-market-data`).

---

## Descripciones de propiedades: el método de Diego (2026-09-19)

Spec: `docs/superpowers/specs/2026-09-19-descripciones-metodo-diego-design.md`. Plan: `docs/superpowers/plans/2026-09-19-descripciones-metodo-diego.md`.

- **Por qué se rehízo:** el generador viejo (un llamado a DeepSeek/gpt-4o-mini con 8 datos numéricos) escribía genérico e inventaba — Díaz Colodrero salió con "primer piso" (la ficha dice PB) y "un café en tu balcón" (no tiene: el asesor lo había escrito como objeción). Las REGLAS del GPT de Diego (`GPT Portales/`, 5 .docx) se habían copiado, pero se perdió la otra mitad del método: las preguntas (comprador ideal + Checklist), la búsqueda de la zona y los ejemplos reales.
- **Cómo funciona:** tres etapas, UN pedido por etapa y UNA llamada de IA por pedido (ver la regla dura de abajo): **fotos** (OpenAI `gpt-4.1` con visión, las primeras 30 fotos por URL, detalle `low`, salida con esquema JSON) → **zona** (mapa + web en paralelo) → **escribir** (`lib/descripcion/metodo-diego.ts`, los 5 documentos + los 3 ejemplos de Diego). Medido con propiedades reales: fotos 9–13 s, zona 3–9 s, escribir 4–6 s. Todo en `lib/descripcion/`; servicio con IO en `servicio.ts`; rutas `GET/POST /api/properties/[id]/descripcion` y `POST .../descripcion/guardar`; panel en `components/properties/descripcion/`. Probar sin guardar nada: `node --env-file=.env.local --import tsx scripts/descripcion-probar.ts <id o prefijo>`.
- **Dónde está el botón:** en la ficha, SIEMPRE (generar o regenerar), con vista previa editable; nada se guarda hasta "Guardar". Se sacó del alta a pedido del dueño: se genera con la propiedad cargada para que el sistema VEA las fotos. Los asistentes de MercadoLibre/Argenprop toman la descripción de la ficha y solo ofrecen generar si no hay (`DescripcionDelAviso.tsx`).
- **Las distancias salen del MAPA, nunca de la web:** dos búsquedas web sobre la misma dirección dieron 300 m y 800 m al mismo subte. El mapa es el **mapa propio** (ver la subsección de abajo): estaciones con sus líneas, plazas, colegios (sin los de adultos), hospitales y **colectivos que pasan a menos de 400 m** (la web decía "líneas que circulan por Almagro", que no es lo mismo). La web solo aporta carácter del barrio, comercios e hitos, y sus citas/links se limpian (`limpiar-web.ts`).
- **Preguntas UNA sola vez en toda la plataforma** (pedido del dueño): comprador ideal, diferencial, objeción y barrio son las mismas 4 de la visita (Sección 09) y de la landing. `respuestas.ts` junta lo ya contestado en `properties.landing_answers`, en la visita del proceso (`deals.visit_data.landing`) y en `property_landings.wizard_state` (ahí la IA inventaba las preguntas: se clasifican por TEXTO, con reglas calibradas con las reales). El panel pregunta solo lo que falta y lo guarda en `landing_answers` (solo claves vacías), así tampoco se pregunta al crear la landing.
- **Lo que NUNCA llega al prompt:** `reason_for_sale` y `sale_timeframe` de la visita (datos privados del dueño). La **objeción** llega solo como guarda ("no la menciones"). Todo texto de personas o de la web va entre « » sin « » internas.
- **Controles en código, no en el prompt:** disclaimer literal repuesto si el modelo lo cambia; adjetivos prohibidos, rótulos ("Primera parte:") y markdown detectados → el panel pide UNA corrección en otro pedido; aviso al asesor si las fotos muestran más dormitorios/baños que la ficha (`coherencia.ts`).
- **Hallazgo de datos (2026-09-19): Díaz Colodrero 2327 tiene cargadas las 20 fotos de Perón 4227 13° "B"** (huellas md5 idénticas), y su landing está publicada con ellas. No se corrigió: requiere OK del dueño. El aviso de coherencia lo detecta.
- **De paso se arreglaron dos piezas compartidas con el alta:** `parseAddress` no reconocía la altura con el piso pegado ("Perón 4227-13 \"B\"" → altura null) y el geocodificador ahora reintenta sin abreviaturas ("Tte. Gral. Juan D." no resuelve en OSM, "Juan Perón 4227" sí). Esa propiedad nunca se había ubicado en el mapa.
- **Caché:** `properties.descripcion_ia` (migración `20260919000001`, aplicada y verificada): inventario con firma de las fotos (cambia si cambia una URL o el orden), zona con firma de la dirección y el pin (`firmaZona`) y marca `completa` (desde el mapa propio, una zona sin mapa o sin web ya no se guarda: la etapa da error reintentable), notas del asesor y las últimas 3 descripciones reemplazadas (respaldo).
- **Guardar en una propiedad publicada actualiza los portales** (trigger `trg_requeue_listings_on_update`): es lo buscado; el panel lo avisa antes.
- **Variables:** `OPENAI_API_KEY` (ya estaba). Opcionales `DESCRIPCION_MODELO_FOTOS` / `DESCRIPCION_MODELO_TEXTO` (default `gpt-4.1`). Un modelo "con razonamiento" (gpt-5-mini) tardó 36 s en la zona: no sirve para estas etapas.
- **Decisiones del dueño del 2026-09-19 (después de probarlo en Perón 4227: "la diferencia es absurda a favor de la última versión"):**
  - NADA de regeneración en lote ni automática. Cada propiedad se regenera cuando alguien entra a su ficha y toca "Regenerar descripción", con el MISMO proceso completo. Se había diseñado un lote (cola + pg_cron + pantalla de revisión) y se descartó.
  - Las descripciones actuales NO son fuente: las escribió el sistema viejo, mucho más pobre. El proceso nuevo no las lee (hay un test en `entradas.test.ts` que lo garantiza); solo quedan como respaldo al guardar.
- **Terrenos:** piden la superficie del lote (`total_area`) en vez de ambientes y superficie cubierta, y tienen su estructura en el prompt (`TERRENO`, adaptación de la de casa sin recorrido — Diego no escribió una). Usos posibles (zonificación, metros construibles, pisos) SOLO si están cargados; lo obvio de lo que se ve (un lote en un barrio residencial sirve para una casa) sí se puede decir.
- **Escala:** índice `idx_deals_property_id` (migración `20260919000002`, aplicado y verificado con EXPLAIN): la ficha busca la visita del proceso por `deals.property_id` y no tenía índice. Lo demás que consulta la ficha ya estaba indexado; cada generación vive en la fila de su propiedad, nada global crece con la cantidad de propiedades.
- **Sigue vivo el generador viejo** (`lib/marketing/portal-descriptions/`) solo para `portal-description-bridge.ts` (landing/Meta generan al vuelo si la propiedad no tiene descripción). Ninguna pantalla lo usa.

### Mapa propio de la zona: 1.000 de 1.000 (2026-09-19)

Spec: `docs/superpowers/specs/2026-09-19-mapa-propio-design.md`. Motivo: Hipólito Yrigoyen 1550 salió "El mapa no respondió" y el dueño pidió que funcione "1.000 de cada 1.000 veces".

- **Por qué no Overpass en vivo:** los servidores públicos de OpenStreetMap fallaron 1 de 5 en producción (429, 504, 30 s sin respuesta; una vez los dos a la vez). Limitan por IP y Netlify comparte IP. Reintentar mejora pero nunca llega al 100 %.
- **Qué es:** los lugares del AMBA viven en NUESTRA base (PostGIS en el esquema `extensions`): `mapa_lugares` (~68.000 filas: estaciones, paradas, **tramos de recorrido de colectivo como LINESTRING**, plazas, colegios, universidades, hospitales) y `mapa_celdas` (grilla de 0,05°, **532 celdas**, del Gran La Plata a Pilar). La zona consulta la función `lugares_cercanos` (SECURITY INVOKER, solo `service_role`): medido 1.000 de 1.000 puntos al azar, ~0,5 s promedio y 0,9 s el peor, incluida la red. Migraciones `20260919000010`/`11` (aplicadas y verificadas).
- **Colectivos = paradas Y tramos a 400 m.** Solo con paradas faltaban líneas (Perón: la 19 y la 109), porque a muchas rutas de OSM les faltan las paradas pero nunca el trazado. Con los tramos, los colectivos coinciden 100 % con la consulta en vivo en las propiedades comparadas.
- **Pin fuera del recuadro → 409 "corregí la ubicación".** En la práctica es un pin mal puesto: **Almafuerte 2500 (San Martín) tiene el pin en Junín** (-34.58, -60.96). Falta corregirlo en la ficha. Y la zona guardada se rehace si cambia el pin (`firmaZona` = dirección + pin).
- **Nunca un texto sin mapa en silencio:** base caída → 503 (el panel reintenta solo), geocodificador lento → 503, 0 lugares y 0 colectivos → aviso visible al asesor. El mapa se consulta ANTES de pagar la búsqueda web.

**Carga y actualización:**
- **La carga completa (y la actualización confiable) es desde Geofabrik, NO desde Overpass.** La carga celda por celda contra Overpass terminó con la IP bloqueada. Receta (~20 min en esta Mac, `pip install osmium`):
  ```
  curl -o argentina-latest.osm.pbf https://download.geofabrik.de/south-america/argentina-latest.osm.pbf
  python3 scripts/mapa-extraer-osm.py argentina-latest.osm.pbf amba.jsonl
  node --env-file=.env.local --import tsx scripts/mapa-cargar-archivo.ts amba.jsonl
  node --env-file=.env.local --import tsx scripts/mapa-verificar.ts
  ```
  El cargador no toca la base si el archivo no termina en la marca de fin del extractor, o si alguna celda perdería más de la mitad de sus filas (`--forzar` solo sabiendo por qué).
- **Actualización mensual automática = un EXTRA:** pg_cron → `/api/cron/mapa-lugares` cada 5 min, UNA celda por corrida (la más vieja con más de 30 días). Overpass tarda 15–23 s en la celda más densa, y 11–19 s aun con un cuarto de celda (es el servidor, no el tamaño), así que las densas a veces no llegan en el tiempo de Netlify. **Nunca empeora los datos:** si falla, la celda conserva lo que tiene y espera 1 h; una descarga "buena" con menos de la mitad de lo que había cuenta como falla (espejo vacío o recortado); cada escritura reserva la celda (`reservada_hasta`, UPDATE condicional atómico) porque dos a la vez la vaciaban. Job: migración `20260919000012` con `scripts/apply-cron-mapa-lugares-pg.ts` (verifica `?ping=1` y reusa el secreto de `send_report` sin imprimirlo).

**La regla que no se puede romper: Python y TypeScript producen las MISMAS filas.** `scripts/mapa-extraer-osm.py` (carga) y `lib/mapa/overpass-celda.ts` (actualización) aplican las mismas reglas. Si difieren, cada actualización mensual borra o cambia datos buenos.
- Reglas compartidas: nombres (`nombreUtil`: sin caracteres de control y descarte de más de 120 — hay uno con los tags pegados), líneas de tren unidas (`lineaDeRuta`: "Ferrocarril Roca - Rápido" → "Línea Roca"), tipo de estación por sus RUTAS (`tipoDeEstacion`: Plaza Constitución dice "Subte" en la red pero sus rutas son del Roca), asignación de celda por `celdaDe` (un tramo, por su primer punto dentro del AMBA).
- **Verificar después de tocar cualquier regla:** `node --env-file=.env.local --import tsx scripts/mapa-comparar-celda.ts <archivo.jsonl> -34.650_-58.450` → tiene que decir "mismas filas". Verificado el 2026-09-19: 3.145 filas iguales en los 8 tipos.
- **Limitación conocida (aceptada):** un parque de forma rara cuyo centro de caja cae en una celda que el parque no toca se carga desde Geofabrik pero la actualización de esa celda no lo trae y lo borra. Es rarísimo; la próxima carga completa lo repone.
- **Trampa de Overpass:** responde **200 con un `remark`** cuando corta la consulta por tiempo o memoria, con `elements` vacío o a medias. Eso es una descarga fallida, no "no hay nada cerca" (`consultarServidorOverpass`). Y `overpass-api.de` sigue bloqueando la IP de esta Mac; el espejo `maps.mail.ru` responde.

## REGLA DURA: nunca encadenar varias llamadas de IA dentro de UN request

Ya nos mordió **dos veces** (carruseles 2026-07-22, creación de landing 2026-07-29).
Las funciones de Netlify se cortan bastante antes de los 60s y **`export const
maxDuration = 60` NO sirve acá**: es una directiva de Vercel, Netlify la ignora.
Cuando la función se pasa, el gateway devuelve una **página HTML de error 504** →
el `res.json()` del cliente explota con `Unexpected token '<', "<HTML>..."`, un
mensaje que no dice nada del problema real.

- **Síntoma típico:** el botón queda "cargando" 30s y después un toast ilegible.
  En la consola: `Failed to load resource: the server responded with a status of 504`.
- **Trampa:** el bug es INTERMITENTE, así que parece "andar". La creación de landing
  funcionó 3 veces (25 y 27 de julio) y falló a la cuarta. Las 4 propiedades tenían
  las MISMAS 12 fotos y descripciones parecidas — no había diferencia estructural.
  Era una moneda al aire de latencia contra el techo de tiempo.
- **Diagnóstico:** medir CADA etapa por separado con un script tsx contra la base real.
  **OJO:** `.env.local` NO tiene `GEMINI_API_KEY`, así que las etapas de Gemini
  devuelven en 0.0s con su fallback y **la medición local subestima producción**.
  Sumar a mano el techo de cada llamada Gemini (Vision corta a los 15s).
- **Patrón correcto (el que ya usan carruseles y meta-launch-v2):** el POST de
  creación es RÁPIDO y sin IA, deja la entidad usable, y guarda un puntero de
  etapa. Un endpoint aparte hace **UNA etapa por llamada** y el cliente loopea
  mostrando progreso. Un fallo se reintenta solo en su etapa, sin volver a pagar
  las anteriores.
- **Implementación de referencia:** `lib/landing/enrich.ts` (máquina de etapas pura
  y testeada) + `runEnrichStage` en `landing-service.ts` + `POST
  /api/properties/[id]/landing/enrich` + el loop de `LandingSection.tsx`.
  Una etapa por llamada, no dos: `vision` y `description` van separadas justamente
  porque juntas se pasaban cuando la descripción no estaba cacheada.
- **Compatibilidad:** `nextEnrichStage` devuelve `'done'` cuando falta el campo
  `enrich` → una landing vieja NUNCA se re-genera (re-generar pisaría el contenido
  que el asesor pudo haber editado). Un valor desconocido también cae en `'done'`,
  así el loop del cliente siempre termina.
- **Siempre** leer respuestas con un helper tolerante (`readJson` en
  `LandingSection.tsx`): si el body no es JSON, mostrar el error real
  ("el servidor tardó demasiado"), no el `Unexpected token '<'`.

---

## Generador de Carruseles — Sección "Redes Sociales" (2026-07-21)

Genera carruseles de campaña (largo variable, narrativa de curiosidad) a partir de un tema, con la identidad de marca y la metodología entrenadas. Specs: `docs/superpowers/specs/2026-07-20-carruseles-redes-sociales-design.md` (Fase 0) y `2026-07-21-generador-carruseles-plataforma-design.md` (Fase 1). Plan: `docs/superpowers/plans/2026-07-21-generador-carruseles.md`.

- **Motor (todo en `lib/social/`):** `narrative.ts` + `brand-bible.ts` (OpenAI texto→JSON: guion con gancho→bucles→resolución→CTA, semántica de color rojo=pérdida/verde=acción, Diego solo en gancho/cierre, testimonios reales) → `generate.ts` `processNextSlide` (por slide: `openai.ts` gpt-image-2 según `image_kind` → `compose.ts` mapea a los layouts del `kit.ts` → `render.ts` satori/resvg → `storage.ts` a Storage). `testimonios.ts` = biblioteca real (Federico/Pablo/Claudia). Un carrusel de Fase 0 (`scripts/carousel/`) fue el prototipo; `lib/social` es el port server-side. Smoke tests en `scripts/social/`.
- **Flujo un-paso + procesamiento desacoplado:** `POST /api/social/carousels` genera el guion e inserta slides `pending`. `GET /api/social/carousels/[id]` es **lectura instantánea** (status/progress/slides/step/error — NO genera). **`POST /api/social/carousels/[id]/process`** hace el trabajo pesado: **1 slide por llamada** (`processNextSlide`). El front hace loop `process → status` mostrando progreso + paso actual + errores + botón Reintentar (`{retry:true}` resetea failed→pending). `PATCH .../slides/[n]` edita copy (re-render gratis) o `regenerate` (1 gpt-image-2). `POST .../export` = ZIP (fflate). UI en `app/(dashboard)/redes-sociales/`.
- **GOTCHA (por qué el GET no genera):** meter la generación de imagen (gpt-image-2 ~15-40s) DENTRO del request choca con el **límite de tiempo de las funciones de Netlify (~10-26s)** → la función se mata a mitad, sin escribir nada ni error, y el cliente queda colgado en "Cargando…" (síntoma real, 2026-07-22: carrusel con 0 slides procesados, 0% progreso, sin error). Fix: status read-only + `POST /process` 1 slide por llamada + **`OPENAI_IMAGE_QUALITY=medium`** (más rápida) para caber en el límite. Si el slide igual excede el límite, el loop reintenta (visible, no cuelga) pero **cada timeout igual consume 1 imagen en OpenAI** (la llamada completa del lado de OpenAI aunque la función se mate) — bajar a `low` o mover a Netlify Background Function si persiste.
- **OJO billing OpenAI:** las imágenes fallan con `billing_hard_limit_reached` si se agota el límite duro de la cuenta (nos pasó tras ~25 imágenes de prueba el 2026-07-22). Subir el límite en platform.openai.com/settings/organization/billing/limits. Con el fix de visibilidad, ese error ahora se ve en la UI (antes: "Cargando" mudo).
- **Modelos:** `OPENAI_IMAGE_MODEL=gpt-image-2` (NO `input_fidelity` — es de gpt-image-1; el código lo aplica solo si el modelo empieza con `gpt-image-1`), `OPENAI_TEXT_MODEL=gpt-4.1`. `OPENAI_API_KEY` en Netlify (sin ella la sección da 500). Modelos de imagen disponibles en la cuenta: gpt-image-1/-mini/-1.5/-2. gpt-image-2 preserva la cara de Diego EXCELENTE (2 fotos de referencia en `public/social/diego/`).
- **Fuentes satori:** Montserrat/Lato `.woff` en `public/fonts/` (Next siempre incluye `public/` en el bundle — mismo patrón que `lib/marketing/satori-fonts.ts`). satori NO soporta woff2 ni grid (solo flexbox); el kit ya está en flexbox.
- **RLS/roles:** migración `20260721000001_social_carousels.sql` (tablas + bucket privado `social-carousels` + RLS con `is_operations_user()`/`is_lawyer()`). **El abogado NO ve la sección** (nav en `layout.tsx` + `socialAuth` 403). Asesor ve solo los suyos; ops todo. **Correr la migración ANTES de deployar** (el INSERT falla sin las tablas). Aplicada 2026-07-21 vía `scripts/apply-social-carousels-migration-pg.ts`.

### Publicar la landing: el gate protege del copy GENÉRICO, no exige un camino único (2026-08-18)

- **Symptom:** una landing creada, editada a mano y aprobada por el dueño (Coghlan) NO se podía publicar: "Antes de publicar, respondé todas las preguntas…". Las preguntas ni siquiera se ven desde el editor (viven en la ficha), así que desde ahí era un callejón sin salida cuya única salida ofrecida era BORRAR la landing y perder el trabajo. Y como publicar es lo que asigna `public_slug`, la campaña Meta decía "Primero creá la Landing Page" sobre una landing que existía.
- **Root cause:** el gate exigía el camino (a) —responder las preguntas + generar los textos con ellas— como ÚNICA forma de no ser genérico. Pero escribir los textos a mano en el editor cumple exactamente el mismo propósito. Verificado contra la base: la landing tenía `answers: {}`, `copyFromAnswers: false` y un `draft_content` DISTINTO del `content` (= edición manual real).
- **Fix:** `lib/landing/answers-gate.ts` expone `bloqueoDePublicacion(landing)` — única definición del gate, compartida por `publishLanding` y por la UI de la ficha. Devuelve `null` (publicable) si: ya está publicada, no hay preguntas, **fue editada a mano**, o se respondieron las preguntas y se generó el copy. `editadaAMano` compara `draft_content` vs `content` con serialización de claves ORDENADAS — abrir el editor sin tocar nada guarda un borrador idéntico y eso NO cuenta como escribir (comparar con `JSON.stringify` crudo abriría el gate solo por el orden de claves).
- **Mensaje:** dice DÓNDE están las preguntas y cuál es la alternativa. Un gate cuyo mensaje no dice cómo salir es un callejón sin salida.
- **Meta:** `meta-launch-v2/start` ahora distingue "no existe" de "existe sin publicar" (`landingExiste` en el 409) y el wizard muestra "Falta publicar la Landing Page" con el botón correcto. Mandar a *crear* a quien ya creó lo empuja a borrar y perder su trabajo.
- **Regla general:** cuando un gate protege un RESULTADO ("que el copy no sea genérico"), hay que aceptar todos los caminos que lo logran. Atar el gate a un solo procedimiento encierra a quien llegó por otro lado igual de válido.
- **OJO (trampa vecina):** regenerar los textos (`enrich='copy'`) hace `update.draft_content = null` — borra la edición manual. Por eso "respondé las preguntas para desbloquear" NO era una salida aceptable para una landing afinada a mano: le costaba al asesor todo el trabajo.

### El enlace público se puede renombrar sin matar el anterior (2026-08-24)

- **Problema:** el slug se arma con el TIPO de propiedad (`casa-coghlan-roque-perez-3059-37ger2`) y queda congelado al publicar. Si el tipo estaba mal cargado, el enlace público miente — pero ese link ya vive dentro de anuncios pagos, mensajes y mails, y `/p/[slug]` resuelve por coincidencia EXACTA: corregirlo a secas lo mata con un 404 con pauta encima.
- **Mecanismo:** `properties.previous_slugs` (text[] + índice GIN, migración `20260824000001`). `/p/[slug]`: si no hay coincidencia exacta, busca ahí y hace `permanentRedirect` (308) al vigente **conservando la query** — en los `utm_*` y el `fbclid` viaja la atribución que la campaña paga por medir; perderlos deja la conversión huérfana.
- **Herramienta:** `scripts/rename-property-slug.ts <idOPatron> [slugNuevo] [--commit]`. Simula por defecto. Sin `slugNuevo` lo deriva reemplazando la primera palabra del slug por el `property_type` vigente y **conservando el sufijo aleatorio**, así el enlace nuevo es idéntico salvo la palabra corregida. Actualiza también `property_landings.public_slug`/`published_slug` y la `utm_base` congelada.
- **Lógica pura y testeada:** `lib/landing/slug-alias.ts`. `planRenombreDeSlug` saca el slug nuevo de la lista de alias — un alias que apunta a sí mismo es un bucle de redirección infinito (pasa al volver a un slug anterior).
- **ORDEN OBLIGATORIO:** desplegar el código de redirección PRIMERO y recién después cambiar el slug. Al revés queda una ventana con el enlace viejo muerto. Para comprobar que el deploy ya está sin arriesgar nada: poner el slug nuevo como alias SIN tocar `public_slug` y ver que da 308 — el enlace vivo queda intacto.
- **Qué NO se rompe (verificado):** la conversión va por `propertyId`, no por slug. Las métricas agrupan `landing_page_visits` por `funnel_type`, no por slug, así que las visitas históricas del slug viejo siguen contando. Una campaña Meta NUEVA arma el link desde `public_slug` al crearse, así que toma el correcto sola; los anuncios YA creados conservan la URL vieja congelada en Meta — por eso hace falta el alias.

### "Modificar ficha" es UNA sola puerta — no volver a repartirla (2026-08-25)

- **Qué es:** el panel `components/properties/detail/PropertyDetailsEditor.tsx` ("Modificar ficha", en la pestaña Propiedad) es el ÚNICO lugar para corregir los datos de una propiedad ya cargada: **tipo, operación, precio + moneda, comisión, fechas de contrato, ambientes, dormitorios, baños, cocheras, superficies, antigüedad, piso, expensas y descripción**.
- **POR QUÉ ESTÁ TODO JUNTO (la razón de la regla):** esto vivía repartido en editores sueltos por la ficha y **se rompió sin que nadie lo notara**: un cambio que agregó el editor de tipo dejó de renderizar el de características y el de precio, y la ficha volvió a ser de solo-lectura. Una sola puerta es más difícil de romper en silencio. **Antes de sacar un campo de este panel o de partirlo en pedazos, entender que ese fue exactamente el fallo anterior.**
- **Guardado: al SALIR de cada campo, nunca por temporizador.** Para corregir 6 → 5 hay que vaciar el campo, y un guardado por tiempo puede dispararse justo ahí y dejar el dato en blanco. La landing pública lee estos valores en vivo: ese instante se ve. Los desplegables sí guardan al elegir (no tienen estado intermedio).
- **El precio conserva sus cinco defensas** dentro del panel (ver la sección de arriba): se escribe agrupado en miles, un cambio brusco o de moneda pide confirmación con los dos importes a la vista, y mientras el cartel está abierto el campo queda BLOQUEADO. El servidor repite el freno con 409 y el panel lo entiende y ofrece confirmar.
- **Todo pasa por `PATCH /api/properties/[id]/details`** con la lista blanca de `lib/properties/editable-fields.ts`. Lo que no está en esa lista no viaja: el `PUT` genérico manda el body entero al UPDATE, así que editar desde el navegador podría colar `legal_status`, `assigned_to` o `status`. **Al sumar un campo editable hay que tocar los DOS lados:** la lista blanca (con su validación) y el panel.
- **`validarRangoDeContrato` va aparte de `sanearEdicion`** porque necesita las dos fechas: si el formulario manda solo una, la otra la aporta la ruta, que es la única que conoce el valor vigente.
- **Efecto en la landing:** los datos se actualizan solos donde la landing los lee en vivo; los textos que ya escribió la IA NO se reescriben. Los avisos ya publicados en portales no se actualizan solos (decisión tomada, no es un bug).
- **`PropertyTypeEditor` quedó huérfano a propósito** (el tipo se edita en el panel). El componente y su endpoint siguen en el repo y funcionan; no se borraron por si hace falta cambiar solo el tipo desde otro lado.

### Tasador IA — segunda opinión de precio con el MISMO método (2026-09-10)

- **Qué es:** cada tasación puede tener dos valuaciones: la clásica (`valuation_result`, la de siempre) y la del Tasador IA (`ai_valuation_result`). **La IA es el tasador, la calculadora es la misma:** el modelo devuelve calidad, estado de conservación, disposición, piso, antigüedad y coeficiente de ubicación por propiedad (validado con zod, enums exactos, J en [0.70, 1.30]; cualquier violación = `failed`, nunca datos a medias) y `calculateValuation` saca los números.
- **REGLA DEL DUEÑO (2026-09-12): lo que cargó el asesor MANDA al 100%**, en la propiedad tasada y en cada comparable. `fusionarInterpretacion` conserva calidad/estado/disposición/J/piso/antigüedad si están cargados y toma de la IA SOLO lo vacío (en la práctica: el coeficiente de ubicación, que casi nunca se carga, y piso/antigüedad faltantes). El prompt manda `fijadoPorElAsesor` + `aDecidir` por propiedad; si la IA no coincide con un valor fijo, lo dice en la justificación pero no lo cambia. Por eso la huella (`huellaDeInsumos`) INCLUYE esos juicios: cambiar la calidad de un comparable deja la IA "Desactualizada". **Trampa del método que confundió al dueño:** bajar la calidad/estado/ubicación de un COMPARABLE SUBE el precio de la tasada (precio ajustado = precio/m² ÷ N; N más chico → ajustado más alto); bajar la de la TASADA lo baja. No es error de cálculo, es el método. Regenerar todas tras un cambio de regla: `scripts/generar-tasador-ia-historico.ts --todas` (no toca `valuation_source`). Por eso el resultado IA tiene EXACTAMENTE la forma `ValuationResult` y tablas, Mapa de Valor, gastos, escenarios y PDF no distinguen de dónde salió. Spec: `docs/superpowers/specs/2026-09-10-tasador-ia-design.md`.
- **Piezas:** `lib/valuation/tasador-ia.ts` (prompt generado desde `VALUATION_RULES`, validación, `correrTasadorIA` con `chat` inyectable) · `completar-valuacion.ts` (parte del propietario + escenarios, extraída del wizard para que las dos versiones sean comparables) · `huella-insumos.ts` · `valuacion-activa.ts` (`valuacionActiva`, `estadoTarjetaIA`, `preciosDesnormalizados`) · `editar-snapshot-ia.ts` · `components/appraisal/SelectorDeTasador.tsx` · `POST /api/appraisals/[id]/ai-valuation` · `PATCH /api/appraisals/[id]` con `{valuationSource}` o `{aiValuationResult}`.
- **Columnas (migración `20260910000001`, aplicada):** `ai_valuation_result`, `ai_valuation_status` (`pending|ready|failed`), `ai_valuation_error`, `valuation_source` (`calculator|ai`, default `calculator`).
- **Los tres precios desnormalizados SIGUEN al tasador elegido.** `publication_price`, `sale_value` y `money_in_hand` se reescriben solo desde el tasador en uso (`elegirTasador`, `guardarValuacionIA`, y `replaceAppraisalComparables` los omite si la IA está elegida). Así los 12 lectores de `publication_price` (listado, pipeline, contactos, emails, adjunto PDF, captación, `appraisal-access`) siguen la elección **sin cambios**. Si agregás un consumidor nuevo, leé la columna, no el JSONB.
- **Dos snapshots independientes:** editar en línea con la IA elegida (detalle) recalcula SOLO `ai_valuation_result` (features en `ai.comparables[i].features` / `ai.subject.features`); la clásica no se entera, y viceversa. **El wizard NO edita la versión IA** (en modo IA el informe es de solo lectura con aviso): el wizard edita las FILAS y su efecto de recálculo reescribe la clásica; mezclar los dos caminos ahí duplicaba riesgo en un archivo de 1.700 líneas.
- **Huella (`huellaDeInsumos`):** hash cyrb53 de los insumos OBJETIVOS (precios, superficies, descripciones, ubicación, piso, antigüedad, tasas, parte del propietario). NO incluye calidad/estado/disposición/J — eso es lo que cada tasador decide. Huella actual ≠ `ai.inputFingerprint` → tarjeta "Desactualizada" + Regenerar. Se regenera sola SOLO al tocar "Calcular" en el wizard (no en cada autosave: sería una llamada paga por tecla). Corre en servidor y navegador: nada de `node:crypto`.
- **Al cambiar de tasador se BORRAN `report_edits.priceOverrides`** (fueron editados contra los números del otro) y la pantalla lo avisa. El resto de `report_edits` se conserva.
- **Netlify:** una llamada al modelo por request, `timeoutMs` 20 s, `maxTokens` 2000, temperatura 0.2, sin `maxDuration`. Medido el 2026-09-10 sobre una tasación real de 4 comparables: **6,7 s, 2.532 tokens (2.029 entrada / 503 salida), `gpt-4o-mini`**. Un `pending` con `updated_at` de más de 2 minutos se trata como fallido (la función murió a mitad). `TimeoutError` se traduce a "el modelo tardó más de 20 segundos".
- **Proveedor:** `chatCompletion` elige DeepSeek si hay `DEEPSEEK_API_KEY`, si no OpenAI (`gpt-4o-mini` o `AI_MODEL`). Override opcional: `TASADOR_IA_MODEL`. Sin ninguna clave, la ruta responde 503 y la tarjeta dice "Tasador IA no configurado" — nada más falla.
- **Permisos:** mismos dos candados que el PUT (`puedeEditarTasacion` + `canAccessAppraisal`). El abogado recibe la ficha resumida (`COLUMNAS_TASACION_RESUMIDA`), que NO incluye el resultado IA, y ve los importes del tasador elegido.
- **Probar sin UI:** `node --env-file=.env.local --import tsx scripts/probar-tasador-ia.ts <appraisalId>` (sin id lista candidatas; **no escribe**). Tests: `npx vitest run --config vitest.tasador-ia.config.ts` (~4 s). Estados del selector: `node --import tsx scripts/selector-de-tasador.probe.tsx`.
- **Detection:** `SELECT ai_valuation_status, count(*) FROM appraisals GROUP BY 1;` — muchos `failed` = cambió el modelo o el prompt (mirar `ai_valuation_error`); `pending` viejos = la función se corta (bajar `MAX_DESCRIPCION`/`maxTokens` en `tasador-ia.ts`). Si el listado muestra un precio que no coincide con el informe, mirar `valuation_source`: los precios desnormalizados deben ser los del tasador elegido.

### CRÍTICO: NUNCA `select('*')` sobre `appraisals` de muchas filas — tumbó la base (2026-10-10)

- **Symptom:** la plataforma entera caída ~15 min (06:14–06:29): Supabase no respondía ni al login, el pooler no entregaba conexiones ("ECHECKOUTTIMEOUT"), las tareas de pg_cron fallaban con "job startup timeout" y la base terminó reiniciándose sola (`pg_postmaster_start_time()` = 06:29:05).
- **Root cause:** un script de QA pidió `select('*')` de TODAS las tasaciones. La tabla pesa 243 MB y **215 MB son fotos guardadas como texto base64 en `appraisals.property_images`** (67 filas, la más grande 4,7 MB). Armar esa respuesta de >200 MB agotó la base, que es chica (shared_buffers 256 MB, ~1 GB de memoria).
- **Regla:** contra `appraisals` (y cualquier tabla con imágenes incrustadas) pedir SIEMPRE columnas explícitas, sin `property_images`, salvo de UNA fila por id. Vale para scripts, rutas y consultas de diagnóstico.
- **Deuda de fondo:** las fotos del sujeto deberían vivir en Storage (como las de propiedades), no en la fila. Mientras sigan ahí, la tabla es una mina.
- **Detection:** si Supabase deja de responder entero, mirar `pg_postmaster_start_time()` (¿se reinició?) y `cron.job_run_details` (desde qué minuto fallan los jobs de cada minuto) y cruzarlo con lo que se corrió en ese minuto.

### La sesión se valida por su FIRMA, sin viajar a Supabase (2026-10-30, PR #65)

- **Symptom:** todo pedido a la plataforma tardaba ~0,5 s de más: el middleware, el layout y la página le preguntaban a Supabase "¿esta sesión sigue viva?" (`auth.getUser()`, ~0,17 s cada vez, en fila), y el perfil se leía dos veces por pantalla.
- **Fix:** `leerSesion` (`lib/auth/sesion.ts`) usa `auth.getClaims()`, que verifica la firma con la clave pública del proyecto (se baja una vez y queda en memoria 10 min). `getUser` (`lib/auth/get-user.ts`) va envuelta en `cache()` de React: una validación y una lectura del perfil por pantalla. El perfil (rol, `is_active`) se sigue leyendo en CADA pedido.
- **Requisito del lado de Supabase (hecho el 2026-10-30 por la Management API):** el proyecto firma con una clave asimétrica **ES256** (`in_use`); la clave compartida vieja (HS256) quedó como `previously_used`. Con HS256, `getClaims` vuelve a llamar a `getUser` por dentro: seguro, pero sin ganancia.
- **NUNCA revocar la clave vieja (HS256).** Las claves `NEXT_PUBLIC_SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` son tokens firmados con ella: revocarla deja la plataforma entera sin base. Si algún día se quiere revocar, antes hay que pasar a las claves nuevas de API (`sb_publishable_…` / `sb_secret_…`) y cambiarlas en Netlify.
- **Lo que se cedió (decisión del dueño):** una sesión cerrada desde OTRO dispositivo, o robada, sigue valiendo hasta que vence su token (1 hora). Desactivar a alguien o cambiarle el rol sigue frenándolo en el pedido siguiente (verificado en la vista previa).
- **Medido (mediana de 8, con sesión real):** `/api/auth/me` 0,67 s → 0,31 s; `/consultas` 0,89 s → 0,71 s. El piso de Netlify (~0,14 s) no cambia.
- **Detection:** `curl -s https://mncsnastmcjdjxrehdep.supabase.co/auth/v1/.well-known/jwks.json` tiene que traer una clave ES256. Si viene `{"keys":[]}`, alguien volvió a la clave compartida y todo vuelve a tardar ~0,5 s más (sin romperse).
- **Pruebas:** `npx vitest run --config vitest.sesion.config.ts` (114, incluye las del middleware).

### Gotcha CRÍTICO: Turbopack panica por el acento de la carpeta "Gestión" en el path

- **Symptom:** `next build` y `next dev` (Turbopack, default en Next 16) revientan con `TurbopackInternalError: byte index N is not a char boundary; it is inside '\u{301}'` apuntando a `...Gestión - Diego Ferreyra Inmobiliaria_...`. Explota en archivos preexistentes (no es tu código) durante la emisión de chunks.
- **Root cause:** bug de Turbopack manejando el combining accent U+0301 ("ó" de "Gestión") en el path ABSOLUTO del proyecto. Es puramente por el nombre de la carpeta local.
- **Netlify NO lo tiene:** buildea en `/opt/build/repo` (ASCII), así que el deploy funciona normal. Es un problema SOLO local.
- **Workarounds locales:** (1) dev con **`next dev --webpack`** (evita Turbopack; arranca lento ~4min la primera vez pero sirve OK). (2) Verificar el código con `npx tsc --noEmit -p <tsconfig acotado>` (typecheck no toca Turbopack). NO confiar en `next build` local para validar.

---

## Landing pública premium — diseño (E1.7 → E1.9, 2026-07-24)

**Estado actual (E1.9, APROBADO por el usuario):** la landing es un SISTEMA de LUJO replicable nivel "Villa Eva" (referencia que dio el usuario). Template default `luxury` (`lib/landing/templates/luxury.ts`, `buildLuxuryDocument`) que arma el documento en orden curado de alta conversión: **HeroLuxury** (foto/video + oferta + CTA) → **StatsBar** → **StoryBlocks** (3 numerados I·II·III, foto/texto alternados, de los `benefits` del copy) → **CuratedGallery** + lightbox (recorrido completo) → **FloorPlans** (condicional: solo si `property.plans`) → **CtaBand** (mid) → **LocationShowcase** (banda navy; desde 2026-08-06 CON mapa estático no interactivo, ver Landing v2) → **ClosingInvite** (marca, sin asesor) → **FooterBrand** (CUCICBA) + **FloatingCta**. Todo en `components/landing/luxury/`. Copy IA (`conversion-copy.ts`, reusado) con fallback determinístico. Popup único de captura (`LeadCaptureProvider`) para todos los CTAs. Intensidad por tier (`lib/landing/tier.ts`), curación de fotos (`lib/landing/photo-plan.ts`). Decisiones del usuario: **estética navy con la marca (no marfil/oro)**, **sin asesor/persona en la página**, galería = recorrido completo. Specs: `docs/superpowers/specs/2026-07-24-landing-lujo-replicable-design.md` + plan homónimo. Historial de rechazos: E1.7 y E1.8 fueron rechazados por "parecer portal"/no conectar; la referencia Villa Eva desbloqueó la dirección correcta.

**REGLA DURA (2026-11-18): ninguna landing lleva un formulario DENTRO de la página.** Toda conversión pasa por el popup (`LeadCaptureProvider`) que abren los botones "Ver el recorrido de la propiedad". Causa del incidente: el selector ofrecía las plantillas viejas "Editorial Directo"/"Cinematic", que terminaban en un bloque `lead_form`; alguien eligió una para Salta 297 (campaña activa) y la landing salió con formulario. Arreglo en tres capas: (1) `BLOCK_REGISTRY.lead_form` ahora dibuja el mismo botón que `cta` (el tipo queda en el schema solo para LEER documentos viejos); (2) ninguna plantilla ni `legacy-fallback` arma `lead_form`; (3) `SELECTABLE_TEMPLATES` = solo Lujo — las viejas siguen en `TEMPLATES` para armar landings existentes, pero no se ofrecen y `updateLanding` ignora un `templateId` no elegible. Datos: `scripts/quitar-formulario-landings.ts` (prueba por defecto, `--commit` escribe; guarda copia en `scripts/backups/`, que no va al repo). Se corrió el 2026-11-18: Salta 297 y Rogelio Vidal 6136 corregidas, 0 restantes. El componente `LeadForm.tsx` se borró: no reintroducirlo.

**Editor de landing (E1.6, 2026-07-24):** el asesor retoca el CONTENIDO de una landing desde `/(dashboard)/properties/[id]/landing/edit` (botón "Editar landing" en `LandingSection`, solo si la landing existe; abogado gateado). UI = **panel + vista previa en vivo** (`components/landing/editor/`): `LandingEditor` (shell 2 paneles, `fixed inset-0`), `EditorPreview` (reusa `BLOCK_REGISTRY` en `mode='edit'`, envuelve cada bloque en un overlay clickeable que selecciona y bloquea los CTAs internos; clase `.lx-editor-preview` en globals.css apaga las animaciones), `EditorPanel` → panels por tipo (hero/story/gallery/location/closing = texto; stats/floor_plans/footer = InfoPanel), `PhotoPicker` (elige/reordena fotos **por índice** de `property.photos`, @dnd-kit, patrón de `PhotoGallery.tsx`), `SectionToggles` (mostrar/ocultar solo galería/planos/ubicación). **Alcance = solo contenido**: la estructura de lujo (ids canónicos `hero/stats/story/gallery/plans/cta-mid/location/closing/footer`) queda fija; NO se reordenan secciones ni se agregan bloques arbitrarios ni se borran los CTAs (`closing_invite`) → el invariante Zod (≥1 CTA) siempre se cumple. **Borrador seguro:** migración aditiva `property_landings.draft_content jsonb`; el editor autosalva ahí (`useAutosave` debounce 800ms → `PATCH /landing` con `{draftContent}` → `updateLanding`), la pública sigue leyendo `content` → editar NO afecta lo live hasta "Publicar cambios" (`POST /landing/publish` → `publishLanding` promueve `draft_content→content` y lo limpia vía `pickPublishSource`; si no hay borrador, el flujo del wizard queda byte-por-byte igual). Helpers puros testeados: `lib/landing/editor/{block-order,block-patch,editable,promote}.ts`. **Verificación:** `tsc` + probes (`scripts/landing-editor-*.probe.*`: lógica pura + `renderToStaticMarkup` de preview/panels) — el drag/clic/autosave real SOLO en navegador (Turbopack roto local). Spec/plan: `docs/superpowers/specs|plans/2026-07-24-landing-editor*`.

### Landing v2: las respuestas del asesor generan los textos (2026-08-06)

- **El flujo cambió de fondo** (spec `2026-08-06-landing-alta-conversion-design.md`): el enrich automático es `['vision','location','description','avatars']` (`lib/landing/enrich.ts`) y **la etapa `copy` YA NO corre al crear** — la re-arma `POST /landing/answers` (`enrich:'copy'` + `copyFromAnswers:false`) y el mismo loop del cliente la ejecuta. El copy v2 (`conversion-copy.ts`) recibe respuestas textuales + avatar + visión + descripción + insights de zona; fórmula del titular: **tipo + ubicación + beneficio principal** (elegido de las respuestas). Cambiar/ajustar el avatar DESPUÉS de generar re-arma la etapa copy (los textos siguen al avatar elegido).
- **Gate de publicación:** `lib/landing/answers-gate.ts` (`faltanRespuestas` + `GATE_RESPUESTAS_MSG`, compartido UI/server). Con preguntas presentes, `publishLanding` exige TODAS respondidas Y `copyFromAnswers===true` — pero **SOLO en la PRIMERA publicación** (`published_at` null): las landings ya publicadas (incluidas las 3 pre-v2, que tienen preguntas sin responder) re-publican cambios del editor sin gate, porque su UI no ofrece dónde responder (hallazgo del review). Sin preguntas (enrich caído) tampoco bloquea. El PATCH de `/landing` filtra las claves reservadas del gate (`questions`/`answers`/`copyFromAnswers:true`/`avatarCandidates`…) — solo el server las escribe. Cambiar de template o de avatar con textos ya generados re-arma `enrich='copy'` y baja el gate hasta regenerar (los textos siguen a la elección; la etapa copy respeta `template_id` — luxury y conversion aceptan el copy, los 2 legacy se rearman con su builder). La etapa copy también limpia `draft_content` (un borrador viejo del editor pisaría el copy nuevo al publicar). Las preguntas nunca hablan de financiación (prohibido en el prompt de `questions-generator.ts`; hoy no hay crédito relevante).
- **`location_insights`** (migración `20260806000008`, columnas `properties.location_insights/_at`): investigación REAL de la zona SIN IA — Google vía el endpoint **estructurado** de ScraperAPI (`api.scraperapi.com/structured/google/search`, verificado: ~5s, `local_packs` con lugares reales) + datos de `market_snapshot_neighborhood`. Módulo `lib/marketing/location-insights.ts`, endpoint `POST /api/properties/[id]/location-insights` (idempotente, `{refresh:true}` regenera). La consumen: etapa `location` del enrich, el copy de la landing y `buildUserPayload` de portales. Sin `SCRAPER_API_KEY` o sin resultados → `fuente:'sin_busqueda'` y los prompts pasan a modo conservador (prohibido inventar lugares). **Cache anti-envenenamiento:** un resultado vacío NO condena a la propiedad — se reintenta en la próxima llamada pasados 10 min (`esInsightsVacio` + throttle `REINTENTO_MIN_MS`, que también limita `refresh:true`: los créditos de ScraperAPI se comparten con market-data y portales). Los snippets de Google van SANEADOS (sin « », sin saltos de línea) y el bloque entra a los prompts DELIMITADO como dato («…») — contenido web hostil por definición.
- **Descripción de portales v2** (`system-prompt.ts`): la sección Ubicación usa los "Datos REALES de la zona" del payload (nunca más "usá tu conocimiento del barrio"), titular con ejemplos MAL/BIEN, subtitular sin repetir el titular, conexión emocional = mini-relato de la experiencia. El paso Descripción de los wizards ML/AP llama `location-insights` ANTES de `generate-description` (dos requests seriales — REGLA DURA intacta).
- **Mapa en la landing: SÍ** (revierte el "SIN mapa" de E1.9, decisión del usuario 2026-08-06): `StaticMapTiles` (mosaico de tiles OSM server-side + pin SVG, **cero JS, no interactivo por construcción**, atribución obligatoria) dentro de `LocationShowcase` cuando hay lat/lng y `block.showMap` (default true). Verificado con `scripts/landing-map.probe.tsx` (roundtrip del tile central + tile real 200).
- **Cierres:** eyebrows del template luxury = `'Conocela por dentro'` (cta-mid) y `'Vení a recorrerla'` (closing) — nunca "Con cita previa"/"Agendá tu visita". **Área:** hero + StatsBar muestran `total_area` ("m² totales"); `covered_area` solo como fallback con etiqueta honesta. **Poster:** el `<video>` de `/v/[token]` (ThanksMedia) lleva `poster={photos[0]}` — sin él, en el celular el recuadro quedaba vacío varios segundos.
- **Eliminar landing (botón, 2026-08-07):** `deleteLanding` + `DELETE /landing?definitivo=1` (sin el param = despublicar, compat). Es la ÚNICA forma de regenerar de cero (`startCoCreation` es idempotente). Borra la fila (revisiones cascadean); NO toca `property_avatars` (la campaña Meta comparte el primario) ni `properties.public_slug` — el enlace público sigue vivo (cae a la landing determinística) y la landing nueva conserva el MISMO enlace al re-publicar. Botones en `LandingSection`: "Eliminar landing" (publicada) y "Eliminar y empezar de nuevo" (draft), con `confirm()`.
- **QA:** `scripts/qa-landing-flow.ts` (setup/flow/teardown/all, guard `[TEST`) corre el flujo entero contra la base real: verificado 2026-08-06/07 — el gate rechaza sin respuestas, el titular salió con la fórmula usando la respuesta del asesor, insights `fuente:'google'`, publicación OK, y eliminar+regenerar conserva el slug.

Las claves de arquitectura/motion de abajo (E1.7) SIGUEN VIGENTES:

La landing (`app/p/[slug]`) se rediseñó a nivel premium (estilo editorial/lujo, una oferta + un CTA). Claves:

- **Layout propio** `app/p/[slug]/layout.tsx`: carga la serif editorial **Cormorant Garamond** (la MISMA de los anuncios Meta → embudo cohesivo) y envuelve todo en `<div class="landing-root">` — scope aislado del dashboard.
- **Sistema por scope CSS** (`app/globals.css`, bloque `.landing-root`): serif en todos los `h1/h2/h3`, `overflow-wrap:anywhere`, selección de marca, y **scroll suave en el scroller real** (`html:has(.landing-root)`, NO en el div `.landing-root` que no scrollea). Eleva TODOS los bloques sin reescribirlos (usan los tokens Tailwind v4 ya premium: off-white cálido + charcoal + navy `--brand`).
- **Motion 100% CSS, cero framer-motion en la landing** (`Hero.tsx` y `Reveal.tsx` son **server components**). Regla dura aprendida en el review adversarial: **NUNCA ramificar la ESTRUCTURA del DOM según `useReducedMotion()`** (devuelve `null` en SSR y el valor real en la 1ª hidratación → hydration mismatch en React 19), y **NUNCA dejar el contenido con `opacity:0` esperando al JS** (con `whileInView`/`animate` de framer-motion el hero/secciones quedan invisibles sin JS o en conexiones lentas — es tráfico pago). Solución: animación por CSS keyframes (`hero-rise/hero-zoom/hero-cue`) y scroll-driven (`animation-timeline: view()` con fallback `@supports`), todo dentro de `@media (prefers-reduced-motion: no-preference)` → el estado por defecto es SIEMPRE visible.
- **Verificación:** como la carpeta con tilde rompe Turbopack, la landing NO se puede ver con `next dev` local. Se verifica con `renderToStaticMarkup` en un script tsx (estructura + que el texto NO tenga `opacity:0`) + WebFetch de una landing en producción. El look final (tipografía, contraste, motion) SOLO se confirma en un navegador real — pedírselo al usuario.

---

## Reels de Instagram por propiedad — 2026-09-22 (PR #24 y #25)

Tarjeta "Reels de Instagram" en la pestaña **Difusión**, debajo de la landing (con atajo "Ir a
Reels" en la tarjeta de canales). Subir un reel (descripción sin precio) o enganchar uno ya
publicado; ante un comentario con alguna de las palabras → respuesta pública rotada + privado con
botón que lleva a la landing. Specs: `docs/superpowers/specs/2026-09-22-reels-*`. Código:
`lib/social/reels/` (reglas puras, testeadas) y `lib/integrations/instagram/`.

- **Modo del reel = un solo selector** (`lib/social/reels/modo.ts`): Apagado / Modo prueba / En vivo,
  traducido a `automatizacion_activa` + `simulacro` (no hay columna nueva). Los dos interruptores de
  antes no se entendían; "Publicado" en la fila se leía como "ya está activo" → la fila muestra el modo.
  En vivo pide confirmación. Enganchar/Subir dejan el reel Apagado.
- **Revisión obligatoria de mensajes** (`RevisionMensajes.tsx`, paso 2 de Enganchar/Subir y en
  Configurar): 3 frases del comentario + 3 de respaldo (`respuestas_con_privado` / `respuestas_sin_privado`,
  CHECK 1 a 3 de hasta 300), privado, botón y mensaje del enlace. Los textos de fábrica viven SOLO en
  `textos-por-defecto.ts` (los usan la pantalla y el procesador; una prueba los compara con el default
  de la migración 000005). Sin privados habilitados se usan las frases de RESPALDO.
- **Interruptor general en la pantalla** (`InterruptorGeneral.tsx`, arriba de la tarjeta de Reels): lo
  ve todo el equipo, lo cambian solo admin y dueño (`PATCH /api/instagram/ajustes`, 403 al resto). Prender
  pide confirmación con cuántos reels de TODAS las propiedades empiezan a responder; apagar es inmediato.
  Los privados (`dm_habilitado`) NO se cambian desde ahí.
- **"Me gusta" al comentario: NO existe en la API de Instagram** (verificado 2026-09-22: `POST
  /{comment-id}/likes` → "Unsupported post request" con token de sistema y de página, v21 y v25; el
  campo `likes` de un comentario "no existe"). No es un permiso. Las herramientas que lo hacen entran con
  usuario y contraseña, contra las reglas de Instagram: riesgo de bloqueo de la cuenta. No reintentar.
- **Qué frase pública va** (`tienePrivado` en respuestas.ts): las PRINCIPALES si el privado salió ahora
  o si la persona YA lo había recibido por ese reel (es verdad que lo tiene); las de RESPALDO solo si el
  privado nunca salió. Responder "¡Gracias por comentar!" a quien ya tenía el privado fue un error que el
  dueño marcó como grave (2026-09-23). Un privado por persona y por reel, salvo cuentas de prueba.
- **Frenos, todos apagados de fábrica:** `instagram_ajustes.automatizacion_habilitada` (global),
  `.dm_habilitado` (privados), y por reel `automatizacion_activa` + `simulacro`. Activar un reel
  exige **landing publicada** (el botón del privado lleva a ella) y al menos una palabra. Solo actúa
  sobre comentarios posteriores a `automatizacion_desde`.
- **Cuentas de prueba** (`instagram_ajustes.cuentas_de_prueba`, script `scripts/reels-cuentas-de-prueba.ts`):
  con el reel en simulacro, esas cuentas reciben la respuesta REAL y el resto sigue simulado. Se
  reconocen por **nombre de usuario, que su dueño puede cambiar** → vaciar la lista al terminar de
  probar (si el nombre queda libre, otro podría tomarlo y recibir respuestas reales).
- **Varias palabras en la MISMA columna** `palabra_clave`, separadas por coma. El formato vive solo
  en `separarPalabras`; la primera es la que va en la descripción. Cada palabra necesita 2 letras o
  números (`"a"` o `"!"` coincidían con casi todo) y la lista tiene tope de 10 / 200 caracteres
  (también como CHECK en la base).
- **TRAMPA — la hora del comentario:** los avisos de comentarios de Instagram NO traen `timestamp`
  dentro de `value`; la hora está en `entry.time` (segundos). Leyendo solo `value.timestamp`, cada
  comentario real llegaba sin hora, se trataba como anterior a la activación y el sistema **no le
  respondía a nadie, sin ningún error** (el QA del PR #24 no lo vio porque armó los avisos a mano
  con ese campo). **Detection:** filas en `reel_comentarios` con `motivo_ignorado =
  'comentario_anterior_a_la_activacion'` para comentarios que se hicieron después de activar.
- **TRAMPA — alta del webhook:** la app se suscribe al objeto `instagram` con `comments,messages`,
  pero la PÁGINA no tiene campo `comments` (#100) y `messages` exige `pages_messaging` (#200). A la
  página alcanza suscribirla a `feed`. Con el token nuevo: `scripts/suscribir-webhook-instagram.ts --con-mensajes`.
- **El privado: lo que Meta deja y lo que no (verificado 2026-09-23).** Los permisos se asignan al
  USUARIO DE SISTEMA, no al token: al generar uno nuevo con `pages_messaging`, el viejo también lo
  recibió (por eso no se cambió `META_ACCESS_TOKEN`). Con el acceso ESTÁNDAR de la app:
  - `POST /{ig}/messages` da "(#3) Application does not have the capability" con CUALQUIER token →
    el privado sale por `POST /{página}/messages` con el TOKEN DE LA PÁGINA (`paginaFetch` en client.ts).
  - El privado que responde a un comentario SÍ sale (probado con una cuenta sin rol en la app).
  - Lo que NO: el aviso del toque de un botón de respuesta y un segundo mensaje. Meta: "(#200) La app no
    tiene acceso avanzado a instagram_manage_messages y el usuario no tiene ningún rol en ella". Por eso
    el enlace va en el PRIMER privado: botón `web_url` "Ver la propiedad" (`mandarPrivadoConEnlace`), y si
    Meta rechaza ese formato (código 100), el enlace escrito en el texto. Conversar por privado requiere
    pedirle a Meta el acceso avanzado (App Review).
  - El enlace lleva `utm_source=instagram&utm_medium=reel&utm_campaign=propiedad_<slug>&utm_content=reel_<id8>`
    (`lib/social/reels/enlace.ts`); `LandingVisitTracker` ya lo registra.
  - Un comentario borrado da 1893060 "identificador de comentario de respuesta privada no válido": no es
    un problema de permisos (nos confundió una vez).
- **RLS:** el asesor LEE sus reels y comentarios pero no los escribe (todas las escrituras pasan por
  el servidor con la clave de servicio). Estaba en `FOR ALL` y permitía saltearse las reglas por la
  API REST; corregido en `20260922000004` Y en `20260922000001` (si no, re-correr el script de la
  vieja lo revertía).
- **Proceso de publicación:** job `reels-publish` en pg_cron cada 5 min (jobid 19), una etapa de
  Instagram por corrida (crear contenedor → publicar).

---

## Agente de IA que agenda visitas por WhatsApp — 2026-08-03

Plan: `docs/superpowers/plans/2026-08-03-agente-ia-agenda-y-prioridad.md`.
Reportes de implementación: `.superpowers/sdd/2026-08-03-agente-ia/`.

### Los TRES interruptores (arranca APAGADO, fail-closed)

El agente tiene dos mitades y cada una tiene su propio freno, a propósito:
**analizar** es leer y ordenar la bandeja (cuesta tokens, no le habla a nadie);
**agendar** es un bot escribiéndole a un cliente real. Se puede querer lo primero
sin lo segundo — de hecho ese es el orden natural para estrenarlo.

- **Análisis (el que LEE):** `ai_agent_settings.analysis_enabled` (default `false`).
  Sin esto, cada mensaje entrante dispara una llamada paga al modelo DENTRO del
  webhook. El chequeo vive en `analyzeConversation`, que es el chokepoint: `askModel`
  es privada del módulo, así que **no existe camino hacia el modelo que lo esquive**
  (ni hoy ni cuando alguien agregue un cron o un botón "re-analizar").
- **Agente (el que ESCRIBE), global:** `ai_agent_settings.scheduling_enabled` (default `false`).
- **Agente, por propiedad:** `properties.ai_scheduling_enabled` (default `false`
  desde `20260803000006`; nació en `true` y eso habría prendido las 41 propiedades
  de golpe al activar el global).
- Los tres son **fail-closed**: si están apagados, o si no se puede LEER alguno
  (error de red, tabla ausente, RLS), no pasa nada. Nunca se asume "prendido".

**Para estrenarlo, en este orden** (no hay UI todavía; es SQL en el Dashboard):

```sql
UPDATE ai_agent_settings SET analysis_enabled = true WHERE id;              -- 1. mirar cómo prioriza
UPDATE properties SET ai_scheduling_enabled = true WHERE id = '<la de prueba>'; -- 2. elegir UNA propiedad
UPDATE ai_agent_settings SET scheduling_enabled = true WHERE id;           -- 3. recién ahí, dejarlo hablar
```

**Antes del paso 3, dos cosas siguen abiertas** (documentadas, no resueltas):
el presupuesto de tiempo del webhook no cierra con el agente encendido en el peor
caso (el mail al equipo y las queries a Supabase no tienen techo — ver el comentario
de `AI_BUDGET_MS` en el webhook), y el agente asume que la conversación es sobre la
propiedad del lead MÁS RECIENTE de ese teléfono: un comprador con consultas sobre
dos propiedades puede recibir la dirección equivocada.
- **Tope:** `ai_agent_settings.max_messages_per_conversation` (hoy 3). Al llegar,
  `conversation_ai_state.agent_handed_off = true` **para siempre** en esa
  conversación y queda una nota INTERNA en el chat (`status:'agent_handoff'`, no
  sale por Meta). Al cliente NO se le escribe "ahora te atiende un humano".

### Es un agente que ATIENDE, no un formulario de agendamiento (2026-08-06)

El diseño original tenía un prompt de ANALISTA que clasificaba, y la respuesta la
decidía un parser de expresiones regulares. En la primera prueba con una persona
real el agente preguntó "¿qué día y a qué hora?", el cliente contestó "Mañana", y
el sistema no supo qué hacer. **Un agente conversacional no puede depender de que
la gente conteste con la forma exacta que espera un regex.**

Hoy el modelo entiende la conversación Y redacta la respuesta, en UNA sola
llamada — la misma que ya se hacía para ordenar la bandeja. El prompt vive en
`lib/ai/agent-brain.ts` (`DEFAULT_AGENT_PROMPT`).

**La división que hace que esto sea seguro: el modelo decide qué DECIR, el código
decide qué PASA.** El modelo nunca agenda: propone. `validateProposedVisit`
verifica que la fecha exista, sea futura y esté dentro de 90 días antes de que
nada entre al CRM. Los frenos —interruptores, ventana, tope, visita ya
coordinada— se evalúan en código y MANDAN sobre lo que devuelva el modelo.

**Manda material de verdad** (fotos, planos, video): el modelo pide un TIPO
(`send: ["fotos","video"]`) y `archivosParaEnviar` resuelve los archivos reales
de esa propiedad. El modelo nunca produce URLs. Reglas que están en el CÓDIGO y
no en el prompt, porque tienen que ocurrir SIEMPRE:
- **Fotos y video van juntos**, en las dos direcciones (`completarConVideo`).
  Pedir fotos y recibir solo el video dejó a un cliente sin lo que pidió.
- Tope de 3 archivos por turno: es un límite de TIEMPO (cada envío es un
  roundtrip a Meta dentro del webhook), no de gusto.
- Un link de YouTube NO es video mandable: Meta descarga el archivo desde la URL.
  Por eso se migraron los videos a archivo propio (`video_file_url`).

**Lecciones de tono, todas aprendidas rompiéndolas:**
- Empujaba a agendar en CADA mensaje. La causa no era la instrucción sino la
  FALTA DE INFORMACIÓN: el modelo no podía saber que ya lo había preguntado —el
  resumen acumulado no guarda sus palabras—. Se le pasa su mensaje anterior
  (`ultimoMensajePropio`). **Cuando el modelo se porta mal, preguntarse primero
  qué NO puede saber.**
- Contestaba como una ficha ("La casa tiene 3 ambientes, 2 dormitorios..."). Se
  corrigió con ejemplos de MAL y BIEN en el prompt: es lo único que corrige un tono.
- Repetía el mismo material cada turno: se le pasa `yaMandado`.

### La memoria es de una CONVERSACIÓN SOBRE UNA PROPIEDAD, no de un teléfono (2026-08-06)

El bug más caro que tuvo el agente, y el que mejor enseña dónde mirar.

**Síntoma:** en un chat real, el cliente pidió fotos y el agente le mandó el
plano; después le afirmó "ya te envié el video y las fotos" —que nunca
salieron—; y empujó a agendar en cada mensaje inventando "mañana". Parecía que
el modelo interpretaba pésimo.

**Causa, una sola para las tres:** `conversation_ai_state` tenía UNA fila por
teléfono, sin propiedad, y cada análisis reescribe el resumen pisando el
anterior. El 3 de agosto una prueba por Lares de Canning dejó escrito "ya
recibió fotos y un video". El 6, con una consulta nueva por Entre Ríos, el
modelo actualizó el nombre de la propiedad y **se llevó puesta esa frase**. Con
fotos y video dados por entregados, ofrecer el plano era lo único que quedaba, y
corregir al cliente ("ya te lo mandé") era coherente. El modelo razonó bien
sobre un hecho falso que le pasamos nosotros.

**Regla general — cuando el agente se porta mal, mirar PRIMERO el sobre de
información, no el prompt.** Un prompt no inventa que ya mandó un video: eso
estaba escrito en la memoria. Es la segunda vez que pasa (la primera:
`ultimoMensajePropio`), y las dos veces la pregunta correcta fue *qué NO puede
saber* o *qué está creyendo que es falso*.

**Fix (migración `20260806000007`, aplicada y verificada):**
- `conversation_ai_state.property_id` dice de qué propiedad habla el resumen.
- `memoriaVigente` (pura, testeada) descarta el resumen y **reinicia el tope de
  mensajes** al cambiar de propiedad. **NO revierte un apagado manual del
  agente** (`agent_handed_off`): reiniciar el contador recupera una capacidad,
  revertir un apagado mandaría mensajes que una persona decidió frenar. Ante la
  duda, callado.
- El reinicio del contador se **persiste**: el cupo se reserva con la RPC atómica
  `claim_agent_message_slot`, que lee la BASE. Un reinicio que solo viva en una
  variable no libera nada.
- **Sigue habiendo UNA fila por teléfono** a propósito: el Inbox, el panel de
  costo y la prioridad leen esta tabla por teléfono y volverla multi-fila los
  rompería a los tres.

**Dos bugs hermanos que salieron del mismo tirón:**
- `materialYaMandado` deducía el material entregado del PREFIJO del texto
  (`"[Foto] …"`). El plano que viaja en el **encabezado de una plantilla** no
  lleva ese prefijo, así que no contaba como entregado y se re-enviaba. Ahora
  sale de la columna real `whatsapp_messages.media_type`, que `logOutbound`
  ahora sí escribe. **Un dato estructural no se deduce de un texto de
  presentación.**
- `sendWhatsappTemplate` **descartaba `origen` y `aiGenerated`**: se agregaron al
  input pero no a sus cuatro `logOutbound`. Por eso el mensaje de una consulta
  quedaba sin origen (rompía el filtro del Inbox) y sin marca de agente (el
  agente arrancaba ciego, sin reconocer su propio primer mensaje). Los cuatro
  caminos comparten ahora `camposDeRegistro` — un campo nuevo no puede llegar a
  la mitad de las salidas.

### Una visita en agenda frena AGENDAR, no frena HABLAR (2026-08-06)

**Síntoma:** con una visita ya propuesta, el cliente pidió fotos y el agente no
contestó **nada** — solo dejó una nota interna, que el cliente nunca ve. Pasó
dos veces el mismo día, una de ellas con Diego mirando en una reunión.

**Causa:** nadie eligió ese comportamiento. El freno de "ya hay visita" se había
puesto sobre *contestar*, cuando lo único peligroso es correrle la fecha a una
visita que el equipo ya tiene anotada. Y estaba en **tres lugares que se
reforzaban**, así que arreglar uno solo no alcanzaba:
1. `canWrite` incluía `!pendiente` → el modelo recibía "no redactes respuesta";
2. `runSchedulingAgent` cortaba con un `return` antes de mandar nada;
3. el prompt decía literalmente `"reply" va en null`.

**Comportamiento vigente con una visita viva:** contesta y manda material, pero
**nunca** crea, confirma ni mueve la visita — y eso se descarta en el CÓDIGO
(`decideSchedulingAction`, `hasActiveVisit`), no en el prompt: aunque el modelo
proponga una fecha, no llega a crearse nada. Si le hablan de mover o confirmar,
deriva al equipo. La nota interna queda una sola vez por episodio.

**Regla general — un freno tiene que ser del tamaño del riesgo.** El riesgo era
"tocar una visita ajena"; el freno se comió "atender al cliente". Al escribir un
freno, nombrar exactamente qué acción prohíbe, y verificar que no arrastre
otras. Un agente mudo frente a alguien que pidió fotos cuesta el lead entero.

**Regla que se repite:** lo que tiene que pasar SIEMPRE va en el código, no en
el prompt. Acá aplicó en las dos direcciones — el freno de la visita subió al
código, y la orden de callarse bajó del prompt.

### El agente no inventó la mentira: la copió del prompt (2026-08-06)

**Síntoma:** un cliente preguntó "Tienes los planos?" y el agente contestó
*"Plano no tengo a mano, pero te paso el video y ahí se ve bien cómo está
distribuida"*. La propiedad TIENE el plano cargado, y se lo habíamos mandado a
esa misma persona diez minutos antes, en la plantilla de la consulta.

**Causa:** esa frase estaba **escrita en el prompt, textual**, como ejemplo de
cómo declinar algo que no se tiene. El modelo la reprodujo palabra por palabra.

**Antes de acusar al modelo de alucinar, buscá la frase en el prompt.** Un
ejemplo dentro de un prompt no es una ilustración: es una plantilla de respuesta,
y el modelo la va a usar. Todo ejemplo de "qué decir cuando pasa X" se va a
disparar también en algún caso donde X no pasa. Si la frase es peligrosa fuera de
su caso (negar material, prometer un horario, afirmar un dato), **no puede estar
escrita** — hay que describir la situación, no redactarle la respuesta.

**Por qué se disparó fuera de su caso:** el prompt le daba órdenes en conflicto
—"no repitas material ya mandado" contra un cliente pidiéndoselo— y el modelo
resolvió el empate negando que existiera. Y no era un caso borde: `elegirPlantilla`
prioriza el plano, así que **toda consulta de una propiedad con planos arranca con
el plano ya entregado**. El conflicto era el estado normal.

**Qué se hizo:**
- Fuera la frase; entra la sección "NUNCA DIGAS QUE NO TENÉS ALGO QUE SÍ TENÉS".
- `yaMandado` dejó de ser un permiso revocado: es material que la persona YA
  TIENE. El inventario no cambia, y si lo vuelve a pedir se le manda de nuevo.
- Inventario **positivo y con cantidades** ("plano: SÍ. Hay 1 plano cargado").
  Una lista de palabras sueltas es fácil de desoír; un inventario con números no.
- **Garantía de código** (`lib/ai/material-request.ts`): lo que el cliente pide
  con todas las letras y la propiedad tiene, SALE, aunque el modelo lo omita.
  Lee **el mensaje del cliente**, no la prosa del modelo — se evaluó y descartó
  detectar la negación en la salida: la frase real ni siquiera empezaba con la
  negación ("Plano no tengo"), y perseguir paráfrasis del castellano con
  expresiones regulares siempre pierde. Solo agrega material, nunca quita.

**Dos bugs latentes que aparecieron tirando del hilo:**
- `COLUMNAS_MINIMAS` (el plan B del `select`) no traía `photos`/`plans`/
  `video_file_url`. Ante cualquier problema de esquema, `materialDisponible`
  devolvía todo `false` y el agente pasaba a **negarle a todos los clientes el
  material de todas las propiedades**, sin un error visible. No saber si algo
  existe no es lo mismo que saber que no existe.
- `analysis.send` sin valor tiraba "not iterable", el `try/catch` lo convertía en
  `noop` y el agente quedaba mudo en silencio.

### La ficha: el agente no recibía la descripción (2026-08-06)

El dueño rechazó dos veces respuestas tipo "4 ambientes, 3 dormitorios, 80 m²".
La causa no era el tono: `propertyFacts()` armaba una lista de specs sueltos y
**la columna `properties.description` no se le pasaba al modelo**, aunque existía
desde siempre y contiene el recorrido escrito por una persona ("las dos
habitaciones dan al contrafrente, desde donde se accede al encantador jardín…
un quincho"). Contestaba como una ficha porque le dábamos una ficha.

Ahora recibe la descripción entera (recortada a 1200 caracteres: viaja en cada
llamada) y una línea derivada, **`Espacio descubierto (jardín / patio)`** =
`total_area - covered_area`. Ese número estaba en los datos y nadie lo calculaba:
80 m² cubiertos sobre un lote de 180 son 100 m² de jardín, que en una casa es el
argumento de venta más fuerte.

### Palabra de reinicio: `reiniciar prueba`

Se manda por WhatsApp desde un teléfono de `ai_agent_settings.consulta_test_phones`
y la conversación vuelve a foja cero, sin depender de que alguien corra un script.
`lib/ai/reset-prueba.ts`, enganchada en el webhook después de guardar y antes del
pipeline de IA.

- **Limpia** (estado derivado, regenerable): resumen, contador de mensajes,
  `agent_handed_off`, marcadores de análisis.
- **NO BORRA NADA**: los mensajes, el lead y la consulta quedan intactos. Las
  visitas que anotó el AGENTE se **cancelan con una nota que dice por qué**, no
  se eliminan; una visita cargada por una persona no se toca jamás.
- `tokens_used_total` / `analyses_count` **no** se reinician: ese gasto ocurrió y
  el panel de costo tiene que seguir diciendo la verdad.
- Desde cualquier otro teléfono la frase es un mensaje común y el agente contesta
  normal. Fail-closed: sin lista legible, nadie reinicia.
- Tiene que ser la frase EXACTA (se ignoran acentos, mayúsculas y un punto
  final). "habría que reiniciar prueba mañana" no dispara nada.

### Banco de pruebas: `/admin/ai-agent`

Escribís lo que diría un cliente y ves qué contestaría, SIN mandar WhatsApp ni
escribir nada. Muestra respuesta, archivos, si agendaría, lo que anota para el
equipo, y el prompt completo. **Existe porque probar contra el chat real costó
tres rondas de diagnóstico equivocado**: el dueño probaba contra código que
todavía no había deployado y no había forma de verificar sin pedirle otra
prueba. Usalo ANTES de tocar el prompt.

Muestra además **"Con qué información decidió"** (material disponible, material
que cree ya entregado, su mensaje anterior, la memoria previa). Esa mitad es la
que permite distinguir "el modelo entendió mal" de "le pasamos un dato falso" —
que fue lo que pasó las dos veces que el agente falló feo.

**Todo insumo del agente tiene que ser simulable acá.** `yaMandado` estaba fijo
en vacío y por eso el banco **no podía reproducir** el peor bug que tuvo. Un
banco de pruebas que no reproduce la falla real no sirve para diagnosticarla: al
agregar un insumo nuevo al cerebro, agregarle el control en la misma tarea.

Esa ruta esquiva `analysis_enabled` a propósito (no es automática, la dispara
una persona con permiso de configuración): apagar el agente no debe impedir
probarlo.

### La palabra "reiniciar" corre SIEMPRE sobre Roque Pérez

La prueba contra el WhatsApp real se reinicia escribiendo **"reiniciar"** desde un
teléfono de `ai_agent_settings.consulta_test_phones`. Todo vive en
`lib/ai/reset-prueba.ts`.

- **La propiedad es FIJA: `PROPIEDAD_DE_LA_PRUEBA` (Roque Pérez 3059).** No es la
  de la conversación. **Síntoma que lo originó (2026-09-23):** el dueño escribió
  "reiniciar" y el agente le habló de *Díaz Colodrero 2327*, una propiedad que
  solo existía para otro ensayo. **Causa:** el webhook resuelve la propiedad de
  una conversación con el lead **más reciente** de ese teléfono
  (`findLeadIdByPhone`), y el dueño prueba muchas cosas: el último lead era de
  una prueba de landing. **Detección:** si la apertura del reinicio nombra una
  propiedad que no es Roque Pérez, mirá el último `property_leads` de ese
  teléfono.
- **No alcanza con mandar la apertura de Roque Pérez:** el mensaje SIGUIENTE del
  dueño se vuelve a resolver contra el lead viejo y el agente le contesta sobre
  la propiedad equivocada. Por eso `prepararConsultaDePrueba` deja un lead propio
  (`source='prueba:reinicio'`), igual que hace una consulta de portal real.
- **Nunca toca un lead ajeno:** solo reusa el suyo (`esLeadDeLaPrueba`), y el
  `select` filtra por ese origen — Roque Pérez es una propiedad REAL con
  interesados de verdad, y traer "los primeros 200 leads" sin orden dejaba de
  encontrar el propio en cuanto la propiedad creciera.
- **El permiso va primero:** no se escribe NADA hasta que `reiniciarPrueba`
  confirma que el teléfono está en la lista. Para cualquier otra persona
  "reiniciar" es un mensaje común y el agente le contesta normal.
- **Cambiar la propiedad de la prueba** = cambiar el id de esa constante. Va el
  id y no la dirección porque una dirección se edita desde la ficha y rompería la
  prueba en silencio.
- **Efecto lateral asumido:** en la ficha de Roque Pérez aparece un lead de
  prueba junto a los interesados reales. Es UNO solo y se reusa.

### Apagar el agente en UNA conversación

Botón en el chat del Inbox (`ThreadActionsBar`) → `POST
/api/whatsapp/conversations/[phone]/agent`. Escribe la MISMA columna
(`agent_handed_off`) que usa el tope, así no hay dos frenos que se contradigan,
y deja nota interna con quién lo apagó.

### Dónde corre (y por qué no puede correr en otro lado)

`runSchedulingAgent` corre **pegado** a `runConversationAnalysis`, en el MISMO
ciclo del webhook (`app/api/webhooks/whatsapp/route.ts` → `runAiPipeline`).
`wantsToSchedule`/`proposedSlot` **no se persisten en ninguna columna**: viajan
solo en el resultado del análisis. Si alguna vez se mueve el agente a un proceso
aparte que lee la tabla, esos dos datos NO van a estar ahí.

Sigue siendo UNA sola llamada al modelo por mensaje entrante (ver § "nunca
encadenar varias llamadas de IA dentro de UN request"): la misma que ordena la
bandeja, haciendo el trabajo completo.

**Presupuesto de tiempo (`AI_BUDGET_MS`, hoy 5s):** el POST no arranca el
pipeline si ya se consumió ese tiempo. OJO — estuvo en 1s y eso lo mató: guardar
el mensaje entrante ya se lleva más de un segundo, así que el análisis no corría
NUNCA y el agente parecía apagado. El gate es para no arrancar cuando ni el caso
NORMAL entra, no para cubrir el peor caso teórico.

### Contención del costo (la regla que define el diseño)

1. La IA corre **solo ante un mensaje entrante**; un refresco de pantalla NUNCA
   dispara análisis.
2. Nunca lee la conversación completa: lee un **resumen acumulado (≤400 chars)**
   más los mensajes nuevos, y reescribe el resumen en la misma llamada.
3. Cooldown anti-rebote de 2 min (`debeAnalizar`). **Efecto lateral conocido:** si
   el cliente contesta la propuesta de franjas antes de esos 2 min, esa vuelta no
   hay análisis fresco → el agente no responde hasta el mensaje siguiente.
4. Panel de costo en `/admin/ai-usage` (gate `settings.manage`).

### Migraciones (las 6 aplicadas el 2026-08-03, verificadas contra la base)

```
20260803000001_conversation_ai_state.sql          — memoria + interruptores
20260803000002_whatsapp_messages_ai_generated.sql — marca "lo escribió la IA"
20260803000003_property_visits_created_by_ai.sql  — marca "la agendó la IA"
20260803000004_claim_agent_message_slot.sql       — reserva ATÓMICA del cupo
20260803000005_conversation_ai_state_rls.sql      — RLS solo operaciones
20260803000006_ai_analysis_switch.sql             — interruptor del análisis
```

Scripts que las aplican Y **abortan** si algo no cuadra (cantidad de filas,
filas viejas marcadas como IA, un interruptor que quedó prendido):
`apply-ai-agent-migration-pg.ts`, `apply-ai-markers-migration-pg.ts`,
`apply-ai-claim-and-rls-pg.ts`, `apply-ai-analysis-switch-pg.ts`.

**Trampa que ya nos mordió:** esos scripts re-ejecutan el archivo de migración
ENTERO para verificar. Si un arreglo posterior cambia algo que el archivo viejo
define (una policy, un default), hay que actualizar TAMBIÉN el archivo viejo o
"verificar que está todo bien" revierte el arreglo en silencio. Pasó con la RLS
de `conversation_ai_state`. La migración `000006` se defiende sola con un
`DO $$` que detecta si ya corrió.

**Regla del deploy:** el código manda `created_by_ai` **solo** cuando la visita la
crea el agente. El camino del cliente (`/v/<token>/schedule`, en producción) no
menciona la columna → no hay ventana de deploy que lo rompa. Igual, correr las
migraciones ANTES de prender `scheduling_enabled`: sin `ai_generated`, el log de
lo que manda el agente falla en silencio (`console.warn`) y el síntoma sería "el
agente no manda nada", sin error visible.

### Una sola forma de crear una visita propuesta

`lib/leads/visit-scheduling.ts` (`upsertPendingVisit` + `notifyAndAdvancePipeline`)
salió de `app/api/v/[token]/schedule/route.ts` para que el agente reuse
EXACTAMENTE el mismo camino. **No crear una segunda forma**: si hace falta cambiar
cómo se registra una visita propuesta, se cambia ahí y vale para los dos.

### Plantilla que lo dispara

`recorrido_acceso_v3` (UTILITY, aprobada 2026-08-03): botón URL "Ver recorrido" +
**respuesta rápida "Quiero agendar una visita"**. La respuesta rápida es la clave:
al tocarla ENTRA un mensaje del cliente → abre la ventana de 24hs, deja la
intención registrada y le da el pie al agente. Un segundo botón URL no generaría
nada. Se selecciona con la env var `WHATSAPP_TEMPLATE_RECORRIDO` en Netlify.

---

## Agente que coordina la TASACIÓN por WhatsApp — 2026-08-13

> **APAGADO desde el 2026-09-02.** La tasación se coordina **por teléfono**: el
> primer WhatsApp es `tasacion_llamada_v1` (UTILITY), que avisa que llama el
> equipo y no pregunta nada. `ai_agent_settings.tasacion_enabled = false`.
>
> **Y no depende solo de esa columna.** El agente ahora deduce de la PLANTILLA
> vigente si corresponde hablar (`PLANTILLAS_QUE_CONVERSAN` en
> `lib/ai/tasacion-agent.ts`): con una que solo avisa, frena antes de tocar la
> base, el modelo o WhatsApp, aunque el interruptor esté prendido.
>
> Eso salió de un incidente. El 29/8 se cambió la plantilla y el interruptor
> quedó prendido: a un cliente que leyó "te llamará Paula" el bot le pidió día,
> horario y dirección por chat. La combinación estaba advertida en tres
> documentos y pasó igual — **un documento no frena nada; el código sí**.
>
> Todo lo de abajo sigue siendo cierto sobre CÓMO funciona el agente, y vale
> para el día que se vuelva a prender — ver `docs/whatsapp-plantilla-tasacion.md`,
> § "Para volver a la coordinación por chat" (son tres cambios que van juntos, y
> uno es agregar la plantilla a `PLANTILLAS_QUE_CONVERSAN`).

Es OTRO agente, no una variante del que agenda visitas de propiedades. Atiende a
quien pidió una tasación en la landing del embudo.

### Por qué existe: esas conversaciones no tenían quién las contestara

Un lead de tasación entra SIN propiedad asociada (la propiedad del cliente
todavía no existe en el sistema). En `runAiPipeline` esa es justo la rama
`if (!ctx.propertyId)`, que solo analizaba la bandeja y volvía. O sea: recibían
la plantilla y después silencio. El agente se engancha ahí.

### NO agenda — junta datos y se los pasa a una persona (decisión del dueño)

El guion es canal → día y hora → dirección/barrio → cierre. No promete horarios
ni crea visitas: anota todo en el trato + tarea al coordinador y cierra con el
texto textual del dueño ("Te va a estar contactando el asesor para confirmar la
visita..."). Si alguna vez se quiere que agende de verdad, reusar
`lib/leads/visit-scheduling.ts` — NO escribir un segundo camino.

### El modelo entiende Y redacta, en una sola llamada

El guion vive en `lib/ai/tasacion-brain.ts` (prompt) + `lib/ai/tasacion-agent.ts`
(orquestación). Es UNA llamada al modelo por mensaje entrante, y **reemplaza** a
la del análisis de bandeja para esas conversaciones — no las encadena (ver la
regla dura del proyecto sobre encadenar llamadas de IA en un request).

**OJO si leíste una versión vieja de este archivo:** decía que el guion era
`lib/ai/tasacion-flow.ts`, "una máquina de estados PURA sin llamada a ningún
modelo". Ese archivo lo borró el commit `05fe400` el 2026-08-13, cuando el
libreto rígido no entendía a una persona real. La descripción quedó mintiendo
dos semanas.

Lo que sí se mantiene de aquel diseño: el modelo **propone**, el código
**decide**. Ante una pregunta que no puede contestar, una queja o un pedido de
baja, pasa a `derivado` y no vuelve a escribir en esa conversación.

### Separado a propósito del agente de propiedades

Módulo propio (`lib/ai/tasacion-agent.ts`), estado propio (`deals.tasacion_wa_state`,
NO `conversation_ai_state`) e interruptor propio (`ai_agent_settings.tasacion_enabled`,
default `false`). Prender uno no puede prender el otro. Fail-closed: si el
interruptor no se puede leer, no escribe.

El estado se guarda **ANTES** de enviar: si el envío falla, el guion ya avanzó y
no se le repite la misma pregunta a la persona.

### TRAMPA: Meta reclasifica la plantilla a MARKETING por el vocabulario

`tasacion_coordinar_util` se mandó como UTILITY y Meta la **aprobó como
MARKETING** — el clasificador lee "gratuita / sin costo / sin compromiso" como
promoción. No es cosmético: los mensajes de marketing tienen tope de frecuencia
POR PERSONA y Meta puede **no entregarlos**, así que un lead nuevo podría
quedarse sin el primer mensaje.

`tasacion_coordinar_v2` es el mismo mensaje sin esas palabras ("recibimos tu
solicitud de tasación en nuestra web. Para coordinar la visita, ¿cómo preferís
que sigamos?") y Meta SÍ la aceptó como UTILITY. **Regla: en una plantilla de
seguimiento, referirse solo a lo que la persona pidió; ningún adjetivo de venta.**
Se elige con `WHATSAPP_TEMPLATE_TASACION` en Netlify.

**Qué NO dispara la reclasificación (verificado con `tasacion_llamada_v1`, pedida
y aprobada UTILITY el 2026-08-27):** ni el signo de exclamación del encabezado
("¡recibimos tu solicitud de tasación!"), ni un cierre social ("Seguimos en
contacto"), ni un **número de teléfono literal en el cuerpo** —primer caso en
esta cuenta—. El disparador es el vocabulario de venta, no la puntuación. El
encabezado factual sigue siendo buena práctica, pero no es lo que decide.

### Los botones son lo que abre la ventana — y la plantilla del corte no los tiene

En `tasacion_coordinar_*` los dos botones eran de respuesta rápida por el mismo
motivo que en el agente de propiedades: tocarlos hace ENTRAR un mensaje del
cliente, que es lo único que abre la ventana de 24 h y le da el pie al agente.

`tasacion_llamada_v1` **no tiene botones**: avisa que el equipo llama por
teléfono. En cuanto se active, nada abre la ventana y ese WhatsApp pasa a ser una
vía de salida. En el ENVÍO no se rompe nada (el payload nunca incluyó los
botones), pero cambia todo río abajo — por eso el corte apaga el agente en el
mismo movimiento. Detalle completo y camino de vuelta:
`docs/whatsapp-plantilla-tasacion.md`.

### El interruptor y la plantilla se mueven JUNTOS

```bash
# apagar (corte a coordinación telefónica) / prender (vuelta al chat)
node --experimental-strip-types --env-file=.env.local \
  scripts/interruptor-agente-tasacion-pg.ts --apagar
```

El script existe para que no se muevan por separado: imprime cuántas
conversaciones vivas quedan sin respuesta automática antes de tocar nada.

- `tasacion_enabled = true` va con `WHATSAPP_TEMPLATE_TASACION=tasacion_coordinar_v2`
  (la plantilla que pregunta, con botones).
- `tasacion_enabled = false` va con `WHATSAPP_TEMPLATE_TASACION=tasacion_llamada_v1`
  (la que avisa que llaman, sin botones).

**De los dos cruces posibles, uno ya es imposible y el otro no:**

- Plantilla que avisa + interruptor prendido → **el código lo frena** (el agente
  mira la plantilla). Es el que ocurrió el 29/8 y el que le habla de más a un
  cliente.
- Plantilla que pregunta + interruptor apagado → **sigue dependiendo de una
  persona**. La plantilla pregunta y nadie lee la respuesta. Es el lado seguro
  del error, pero deja gente esperando y el síntoma ("el agente no contesta") no
  señala la causa.

Y una trampa nueva: si se estrena otra plantilla que pregunte algo, hay que
sumarla a `PLANTILLAS_QUE_CONVERSAN` además de setear la variable. Si no, el
agente queda callado; el motivo sale por `console.warn` en los logs de Netlify.

### Cuando el agente no actúa, el análisis de bandeja ocupa su lugar

`runAiPipeline` corre `runConversationAnalysis` si el agente devolvió
`actuo:false` **y** `consumioModelo:false`. Sigue siendo UNA sola llamada de IA
por mensaje entrante (la regla dura del proyecto): o el agente, o el análisis.

Sin eso, apagar el agente dejaba a las conversaciones de tasación sin resumen ni
prioridad —el webhook cortaba antes del análisis—, justo cuando pasaron a
atenderse a mano y el orden del Inbox es lo único que tiene el equipo. El campo
`consumioModelo` es obligatorio en la variante `actuo:false` a propósito: hay un
`return` que ocurre DESPUÉS de preguntarle al modelo ("devolvió algo
inservible"), y ahí analizar sería la segunda llamada.

### Un metadato de tracking JAMÁS voltea una conversión (2026-08-15)

- **Symptom:** clientes reales de Instagram reportando "error: datos inválidos" al registrarse en la landing de tasación. Las pruebas internas funcionaban perfecto. Sin rastro en la base (la validación corría antes de cualquier escritura).
- **Root cause:** el schema de `POST /api/funnel/submit` rechazaba el envío ENTERO por metadatos: la cookie `_fbc` del clic real de un anuncio (`fb.1.<ts>.<fbclid>`) supera los 300 chars del tope viejo — y las pruebas internas entran SIN esa cookie, por eso "a mí me funciona" mientras el bug golpeaba exactamente al tráfico pago. También rechazaban: email con typo de celular (punto doble, `juan.@`, acentos), nombre de 1 letra, UTM largo.
- **Fix:** `lib/funnel/submit-schema.ts` (18 tests con los casos EXACTOS de la batería): tracking se recorta o descarta, nunca rechaza; email/teléfono se DEGRADAN (si uno es inservible pero el otro sirve, el lead entra y lo tipeado queda en la nota del deal); solo rebota quien no deja ningún canal usable. `fbc` es "entero o nada" (truncado no matchea en Meta). Todo rechazo queda en `funnel_submit_rejections` (nombre/email/teléfono tipeados, techo 5/hora por IP) para recuperar el lead a mano.
- **Cómo se probó SIN crear leads:** batería de curls con el honeypot relleno (`company`) — la validación corre primero y el honeypot devuelve éxito falso sin escribir. `scratchpad/battery.sh`. Reproducido el 400 exacto antes del fix; todo 200 después.
- **Regla general:** en un endpoint de conversión paga, la validación estricta es un costo, no una virtud. El servidor debe aceptar TODO lo que el formulario acepta; los datos de campaña/analytics se sanean, jamás rechazan.
- **Bonus de la revisión adversarial pre-deploy:** el email permisivo dejaba pasar `%` → comodín LIKE en el `.ilike()` del dedup de contactos → un POST podía colgar un deal del contacto de OTRA persona (verificado contra la base real). SIEMPRE escapar `%_\` antes de un `.ilike()` con input del usuario (`create-funnel-lead.ts`). Y OJO: supabase-js NO lanza ante error de Postgres — devuelve `{error}`; un `await` sin destructurar es una red de seguridad que falla en silencio.

### Teléfonos: NUNCA igualdad exacta — últimos 10 dígitos (`phone_norm`) (2026-08-16)

- **Symptom:** un cliente real de campaña respondió a la plantilla de tasación ("Coordinar por acá", después "Prefiero que me llamen") y el agente NO le contestó nada. El interruptor estaba prendido y el análisis corría.
- **Root cause — el "9" argentino:** el mismo número vive en la base en TRES formatos: `+5491149372737` (E.164 móvil: formulario/WhatsApp), `+541149372737` (sin el 9: imports viejos/GHL), `1149372737` (pelado: CSV). El contacto era de mayo (sin 9); WhatsApp reporta con 9; `buscarTratoDeTasacion` comparaba con `.in('phone', variantes)` exacto → no encontró el trato → silencio. El dedup exacto ADEMÁS venía duplicando contactos (Ada/Susana/Eduardo, verificado: la misma persona dos veces).
- **Fix:** clave canónica = **últimos 10 dígitos** (área+número, inmune a +54/9/espacios). Vive en DOS espejos declarados: `lib/phone/ultimos-digitos.ts` (TS, testeado) y la columna **GENERADA** `contacts.phone_norm` + índice (migración `20260816000001`, aplicada). Usada en: agente de tasación, dedup del embudo (`create-funnel-lead`), y Coordinar Tasación (`/api/deals`). Al reusar un contacto con teléfono distinto al recién tipeado se ACTUALIZA al nuevo (auto-curación de los sin-9). Verificado contra la base real: los 3 formatos de Daniel convergen; colisiones = solo duplicados de la misma persona.
- **Regla:** cualquier lookup nuevo de teléfono usa `phone_norm`/`ultimos10Digitos`, jamás `.eq('phone', ...)`. Si otra tabla necesita buscarse por teléfono a escala, se le agrega su columna generada (patrón de esta migración).

### El webhook de WhatsApp es idempotente por wa_message_id — también el PIPELINE (2026-08-16)

- El upsert por `wa_message_id` protegía la tabla pero NO el pipeline: un reintento de Meta re-corría el agente → respuesta duplicada al cliente. Ahora `persistInbound` devuelve `esNuevo` (el `.select('id')` del upsert con `ignoreDuplicates` devuelve fila solo si insertó) y el pipeline de IA corre SOLO sobre mensajes nuevos. Ante error del insert se asume nuevo (mejor doble respuesta que cliente sin atender).

### Worker del embudo: el trabajo 'whatsapp' tiene ventana PRIORITARIA (2026-08-16)

- El worker (`side-effects-worker.ts`) toma DOS ventanas: primero los `whatsapp` pendientes, después el resto. Sin esto, con backlog (pico de registros o un tercero caído acumulando reintentos) los avisos internos viejos iban por delante y el primer mensaje al cliente —promesa "en los próximos segundos" + apertura de la ventana de 24h— se demoraba decenas de minutos. Bajo carga se atrasan los avisos internos, nunca el saludo al cliente.
- **Auditoría de escala 1000 registros/día (2026-08-16, 20 agentes)** — estado por riesgo:
  - **(RESUELTO 16/08) Monitoreo out-of-band:** `funnel_watchdog_state` + ruta `/api/cron/funnel-watchdog` + job pg_cron `funnel-watchdog` (*/10). Si hay pendientes con >10 min de atraso → email a admins/dueños (dedup 6 h vía `last_alert_at`). `last_check_at` = latido del vigilante. Límite aceptado: si pg_cron entero muere, muere con él.
  - **(RESUELTO 16/08) Tier de WhatsApp:** los códigos 131048/131056/130429/80007 se marcan con `MARCA_LIMITE_DE_VOLUMEN` (jobs-logic) y el worker reintenta cada 4 h (`ESPERA_LIMITE_SEGUNDOS`) en vez de la escalera — 5 intentos cubren ~20 h, dentro de la ventana en que el cupo del tier se renueva.
  - **(PENDIENTE) Throughput del worker:** ~6-8 trabajos/min serial → en picos de 100 registros/hora los avisos internos se atrasan (el WhatsApp al cliente NO: tiene ventana prioritaria).
  - **(PENDIENTE) Resend:** 2 emails/registro = 60k/mes a 1000/día (sobre el plan Pro), sin manejo de 429; el canal de ALERTA del watchdog es el mismo Resend.
  - **(PENDIENTE) IA:** DeepSeek único sin retry/failover (cambiar = env + redeploy manual). OJO: un fallback automático encadenaría dos llamadas de IA en el request del webhook — necesita diseño propio, no un retry naive.
  - Nada de esto muerde a volumen actual; los PENDIENTES muerden antes de 1000/día.

---

## Sistema de visitas — Entrega 1 (en producción 2026-10-14, PR #41)

Spec: `docs/superpowers/specs/2026-10-10-sistema-de-visitas-design.md` (3 entregas; la 2 son
estadísticas en `/visits` + recordatorio, la 3 es la encuesta post-visita). Plan de la 1:
`docs/superpowers/plans/2026-10-10-sistema-de-visitas-entrega-1.md`.

- **Qué hay:** botón "＋ Nuevo" arriba (Agendar visita / Nueva tasación), "Agendar visita" en la
  ficha de propiedad y en el listado (solo si `puedeAgendarVisitaEnPropiedad`), ventana paso a
  paso (`components/visitas/agendar/`), ficha de la visita `/visits/[id]` con acciones y línea de
  tiempo (`components/visitas/ficha/`). Reglas puras en `lib/visitas/` (origen, horario,
  transiciones, acceso, persona, comprador, choques); la base en `lib/visitas/datos.ts`.
- **Toda visita tiene origen** (`portal`, `publicidad_meta`, `publicidad_paga`, `cartel`, `otro`,
  CHECK en la base + `ORIGENES_VISITA`: se tocan juntos) y queda vinculada a un comprador
  (`property_leads`). Las que crean solas el agente y el link del recorrido derivan el origen con
  `origenDeLead` (si la base falla se agendan igual con `origin: null`).
- **Historial por trigger:** `property_visit_events` lo escribe un trigger AFTER SECURITY DEFINER;
  el BEFORE solo toca `NEW`. **Todo escritor de `property_visits` manda `changed_by`**: el usuario
  en las rutas, `null` en procesos automáticos (agente, recorrido, reinicio de prueba). Sin
  mandarlo, el evento queda con el autor de la edición humana anterior.
- **Escritura SOLO desde el servidor** (migración `20261010000003`, aplicada después del deploy con
  `scripts/apply-visitas-escritura-pg.ts --commit`): `anon` y `authenticated` ya no tienen
  INSERT/UPDATE/DELETE sobre `property_visits` (antes un abogado podía crear visitas por la API REST
  y un asesor cambiar estado/asesor/autor salteando las reglas). Lectura por rol
  (`property_visits_select_scoped`): operaciones todo, asesor lo suyo (`advisor_id` o `created_by`),
  abogado nada. **Cualquier escritura nueva va por clave de servicio en una ruta con permisos.**
- **Concurrencia por versión:** cada acción manda `version` = el `updated_at` EXACTO que vino del GET
  (texto, sin re-serializar: PostgREST devuelve microsegundos y `+00:00`); distinto → 409
  `CAMBIO_CONCURRENTE` y la ficha ofrece "Recargar".
- **Rutas:** `POST/GET /api/visits`, `GET /api/visits/[id]`, `POST /api/visits/[id]/estado`,
  `GET /api/visits/agenda-del-asesor`, `GET /api/visits/propiedades`,
  `GET /api/properties/[id]/interesados`. **Se borraron** `PUT /api/visits/[id]` y
  `POST /api/visits/[id]/complete` (no controlaban permisos), `ScheduleVisitDialog`,
  `CompleteVisitDialog` y `createVisit/updateVisit/getVisit` de `lib/supabase/visits.ts`.
- **Email al cliente:** solo si la visita se agenda "confirmada", tiene email y es FUTURA (registrar
  hoy una visita de ayer no le manda "te confirmamos la cita"). Confirmar desde la ficha NO manda
  email (pendiente de decisión del dueño). Nunca WhatsApp en esta entrega.
- **El comprador agendado pasa a `status='scheduled'`** (solo desde `'new'`) DESPUÉS de crear la
  visita, así no suma en "consultas sin responder" (`/api/leads/count`).
- **Límite conocido de teléfonos:** `ultimos10Digitos` no entiende el "15" de celular
  ("011 15 5823-4521" ≠ "11 5823-4521"). Se mitiga guardando el teléfono CANÓNICO
  (`telefonoCanonico`, `+549…`) en todo lo que entra por la ventana; el duplicado compara
  canónicos. Un teléfono viejo cargado con "15" en otra tabla puede no coincidir.
- **Trampa de celular que estaba en TODA la plataforma:** la regla de áreas táctiles de
  `app/globals.css` (`@media (pointer: coarse)`) le ponía `position: relative` a la X de cerrar de
  diálogos y paneles, pisando su `absolute`: en todo teléfono la X caía al FINAL del contenido.
  Ahora aplica solo a `:not(.absolute)`. Y un diálogo con lista larga necesita
  `flex flex-col overflow-hidden` + cuerpo con `min-h-0 overflow-y-auto` (ver
  `AgendarVisitaDialog`): el primitivo scrollea el diálogo ENTERO y el pie queda flotando.
  Esto solo se ve emulando un celular TÁCTIL (`emulate` con `mobile,touch`), no achicando la ventana.
- **Cómo verificar:** `npx vitest run --config vitest.visitas.config.ts` (~10 s, 351 pruebas);
  `npx tsc --noEmit -p tsconfig.visitas.json`. En la base:
  `SELECT origin, count(*) FROM property_visits GROUP BY 1;` y
  `SELECT policyname, cmd FROM pg_policies WHERE tablename='property_visits';` (solo debe quedar
  `property_visits_select_scoped`).

## Sistema de visitas — Entrega 2 (en producción 2026-10-15, PR #43)

Plan: `docs/superpowers/plans/2026-10-15-sistema-de-visitas-entrega-2.md`.

- **Qué hay:** `/visits` (resumen del día, período, filtros, tarjetas, agenda, "Requieren tu acción" con
  acciones ahí mismo, "Cómo vienen las visitas"), `/visits/todas` (lista paginada), pestaña "Visitas" en la
  ficha de propiedad (reemplazó "Feedback de visitas"; se borró `/api/properties/[id]/feedback`), y el
  recordatorio "¿se realizó?" por email al asesor.
- **Las cifras viven en `lib/visitas/metricas.ts`** (puro; 20.000 visitas en ~21 ms) y viajan con su base:
  `valor:null` con base 0 → la pantalla dice "Sin datos", nunca 0; base < 20 → "orientativo". Dos
  criterios deliberados: "Confirmadas" del embudo = `confirmed_at` O realizada (si no, el embudo subía), y la
  base del "% se realizó" incluye las canceladas por adelantado. Lo que depende de la encuesta dice
  "Sin datos — llega con la encuesta" hasta la Entrega 3 (no se lee `visit_questionnaires`).
- **Rutas:** `GET /api/visits` (filtros `desde/hasta/asesor/propiedad/estado/origen`, acepta los nombres
  viejos `from/to/advisor_id/property_id/status`, paginado con `total`) y `GET /api/visits/resumen`
  (exige `desde` y `hasta`; la pantalla resuelve el período). Alcance: asesor = asignadas o creadas por él;
  su `?asesor=` se ignora en el servidor. "Requieren tu acción" mira 90 días hacia atrás.
  **Se borró `lib/supabase/visits.ts`**: Inicio y Pendientes leen la respuesta nueva.
- **"Visitas hoy" excluye canceladas en Inicio Y en /visits** (Inicio resta las canceladas del total: el
  filtro `estado=activas` deja afuera también las realizadas y no sirve para esto).
- **Recordatorio (`/api/cron/visit-reminders`, pg_cron `visit-reminders`, minuto 5 de cada hora):** solo
  visitas `scheduled` que pasaron hace entre 1 y 48 h (la primera corrida no manda ráfagas viejas; una
  "a confirmar" pasada no recibe email pero aparece en "Requieren tu acción"), asesor activo con email.
  Reserva atómica de `reminder_sent_at` antes de enviar; si el email falla se libera y reintenta la hora
  siguiente, **salvo si falló por tiempo** (Resend pudo haberlo mandado): ahí no se libera y se cuenta en
  `vencidas` — se prefiere perder un aviso a duplicarlo. Presupuesto de 10 s por corrida. Escribir
  `reminder_sent_at` cambia `updated_at`: si el asesor tenía la ficha abierta ve un "Recargar" (aceptado).
  Aplicado el 2026-10-15 con `scripts/apply-cron-visit-reminders-pg.ts` (reusa el secreto de `send_report`).
  Se borró la scheduled function de Netlify.
- **Detección:** corrida → `SELECT status_code, left(content,200) FROM net._http_response ORDER BY created
  DESC LIMIT 5;` (el del recordatorio trae `"ventana"`); aviso colgado (la función murió entre reservar y
  enviar) → la consulta del comentario de `lib/visitas/recordatorio.ts`.
- **Trampa de celular encontrada en el QA (arreglada en el `FilterBar` compartido):** un `<select>` toma el
  ancho de su opción más larga; con direcciones de propiedades llegaba a 419 px en un teléfono de 360.
  Ahora `w-full min-w-0 max-w-full h-11` en celular y compacto desde `md` — vale para Contactos, CRM,
  Tasaciones y Propiedades también.
- **Cómo verificar:** `npx vitest run --config vitest.visitas.config.ts` (~45 s en frío, 578 pruebas).

## Sistema de visitas — Entrega 3: encuesta post-visita (2026-10-16)

Plan: `docs/superpowers/plans/2026-10-15-sistema-de-visitas-entrega-3.md`; spec §11 (adenda).

- **Qué hay:** al marcar "Se realizó" se crea el link `inmodf.com.ar/encuesta/<token>` (`visit_surveys`, token de
  22 caracteres, vence) y se decide si se manda por WhatsApp. Página pública estilo Typeform
  (`app/encuesta/[token]`, `components/encuesta/`), guarda paso a paso y cierra con el paso final (WhatsApp/email
  para el regalo). El regalo es UNO por propiedad (`property_survey_gifts`, PDF ≤ 20 MB + portada opcional,
  bucket PRIVADO `visit-survey-gifts`), se carga en la ficha de la propiedad y se baja con URL firmada de 10 min
  SOLO con la encuesta completa y la visita realizada. Configuración en `/settings/encuesta` (admin/dueño).
  Respuestas en la ficha de la visita; "Qué opinan" y el embudo en `/visits`. Se borró el cuestionario viejo
  (`visit_questionnaires*`, 0 filas).
- **Decisión del dueño (2026-10-16):** confirmar una visita desde la ficha NO le manda email al cliente.
- **Variables de entorno nuevas en Netlify solo entran con un deploy nuevo.** El 2026-10-16 se cargaron
  `WHATSAPP_TEMPLATE_ENCUESTA_VISITA`/`_REGALO_VISITA` y `/settings/encuesta` seguía diciendo "Sin
  configurar" hasta el siguiente push a `main`. Esa pantalla es la forma de verificarlo.
- **Textos de las plantillas v1:** los aprobó el dueño SOLO para probar ("no comunican nada, no hablan
  del regalo"). Antes de activar con clientes hay que escribir una v2 que hable del regalo, cuidando
  que Meta no la pase a MARKETING (ver § agente de tasación: el disparador es el vocabulario de venta).
- **TODO arranca apagado** (`visit_survey_settings`): `envio_automatico=false`, `regalo_por_whatsapp=false`.
  Con el envío automático prendido, solo se manda si la propiedad tiene regalo (`solo_con_regalo`) o el teléfono
  está en `telefonos_prueba`. La decisión es pura y cerrada ante la duda (`lib/visitas/encuesta/envio.ts`): si no
  se pueden leer los ajustes, no sale nada. "Copiar link" en la ficha siempre está.
- **Plantillas** (`lib/visitas/encuesta/plantillas.ts`, cuerpo en UN lugar, lo usan el envío y
  `scripts/create-whatsapp-templates-encuesta-visita.ts`): `encuesta_visita_v1` (botón URL a `/encuesta/{{1}}`) y
  `regalo_visita_v1` (encabezado DOCUMENTO). Env vars `WHATSAPP_TEMPLATE_ENCUESTA_VISITA` y
  `WHATSAPP_TEMPLATE_REGALO_VISITA`. Una plantilla configurada que no está en el catálogo NO se manda (sus datos no
  se adivinan, lección del 2026-09-17). **Meta rechaza un cuerpo que empieza o termina con una variable:** por eso
  el de la encuesta cierra con "Diego Ferreyra Inmobiliaria" después del link (hay test). Sin "regalo" en el
  texto: Meta lo leería como promoción.
- **Una sola vez:** el envío de la encuesta se reserva con `send_lock_until` (migración `20261015000003`; reenvío
  simultáneo → 409 "Ya se está enviando"). El final es un UPDATE condicional sobre `completed_at`. Cada aviso
  (equipo, regalo por WhatsApp, regalo por email) se reserva por canal `pendiente → enviando` y lo cierra la
  ruta `/api/public/encuesta/[token]/avisos` o, si la persona cerró la página, el barrido dentro del cron
  `visit-reminders`. Un canal que quedó **`enviando` más de 10 min pasa a `fallido`** con "pudo haber salido":
  nunca vuelve a pendiente (preferimos perder un aviso a duplicarlo). Con la visita reabierta el regalo NO sale y
  queda pendiente; el aviso al equipo sí.
- **Rutas públicas:** solo `/encuesta/` (middleware) y `/api/public/encuesta/[token]/*`. Token mal formado → 404
  igual para todo; vencido → 410; tope de 200 escrituras por token (RPC `visit_survey_registrar`, atómica);
  campo trampa `hp_campo_x` (NO llamarlo "empresa": el autocompletado de Chrome lo llena y una persona real recibe
  un éxito falso). El paso final acepta cualquier WhatsApp/email UNA vez por link (por diseño).
- **El regalo se valida por sus BYTES** (`%PDF-`; portada JPEG/PNG/WebP), no por el `Content-Type`: Storage guarda
  el tipo que declara el navegador.
- **Deuda aceptada:** la descarga del regalo no gasta el tope por token (un límite le impediría bajarlo a quien
  vuelve desde el email días después; la URL dura 10 min). Si la portada no pasa la validación, el PDF ya subido
  queda huérfano en Storage. El barrido mira encuestas completadas en los últimos 7 días (`DIAS_DEL_BARRIDO`)
  y de a 20: si una visita se reabre y se vuelve a marcar realizada más de 7 días después, su regalo queda
  `pendiente` (se ve en la ficha); y más de 20 encuestas con la visita reabierta en la ventana frenarían a las
  nuevas. Con el volumen actual no muerde.
- **Detección:**
  ```sql
  SELECT send_status, send_skip_reason, count(*) FROM visit_surveys GROUP BY 1,2;
  SELECT id, team_notice_status, gift_whatsapp_status, gift_email_status FROM visit_surveys
   WHERE completed_at IS NOT NULL AND 'fallido' IN (team_notice_status, gift_whatsapp_status, gift_email_status);
  ```
  Los avisos que no salieron también se ven en la tarjeta "Encuesta" de la ficha de la visita.
- **Cómo verificar:** `npx vitest run --config vitest.visitas.config.ts` (~25 s, 1109 pruebas).

### Regalo general (la guía de gastos) y plantillas v3/v4 — 2026-10-17/22 (PR #47)

Spec: `docs/superpowers/specs/2026-10-17-regalo-guia-compradores-design.md`.

- **Regalo GENERAL** (`visit_survey_general_gift`, fila única, paths `general/…` con CHECK; migración
  `20261017000001`, aplicada): hoy la guía "Los US$ 7.000 que podés perder antes de comprar" (lienzo
  https://claude.ai/artifact/2GqAtnXuBFpxHfjeZuKZfU). Si existe, **MANDA sobre el regalo de cada propiedad**: los
  mensajes prometen la guía. `datos.leerRegalo` devuelve el que aplica (`regaloQueAplica`, puro) y lo usan los 6
  caminos hacia quien visitó; la ficha administra el suyo con `leerRegaloDeLaPropiedad` y avisa cuando se manda
  el general. Se carga/reemplaza/quita en Configuración › Encuesta (ruta `/api/settings/encuesta-visitas/regalo-general`:
  ver = equipo menos abogado, escribir = `settings.manage`). La validación por bytes reales es común a las dos
  rutas (`verificar-subida.ts`). Borrar la fila = vuelve el comportamiento anterior.
- **PDF de la guía:** se exporta del lienzo con Chrome sin ventana (`--print-to-pdf`, hoja 794×1123); el botón de
  WhatsApp de la última página queda como enlace real a `wa.me/5491159109252` con mensaje armado. Chrome redondea
  la hoja a 794,56 px y deja una línea blanca a la derecha: se tapa escalando el contenido ×1.0015.
- **Meta y la categoría (tres intentos, todos el mismo día):** `encuesta_visita_v2` (dolor + "te mandamos la guía")
  y `regalo_visita_v2` (terminaba ofreciendo "si querés que hagamos la de una propiedad… respondé") cayeron en
  **MARKETING**. `regalo_visita_v3` (sin la oferta) y `encuesta_visita_v3` (presentada como "registramos tu
  visita") salieron UTILITY. **Ofrecer un servicio o un incentivo = marketing**, aunque no haya ninguna palabra de venta.
- **DECISIÓN DEL DUEÑO (2026-10-22): la invitación va como MARKETING, `encuesta_visita_v4`.** La v3 "no comunica
  nada": un mensaje técnico no hace que nadie abra la encuesta. Se acepta el costo (más caro, tope de Meta por
  persona). Texto del dueño palabra por palabra, con emojis y la voz de Diego; se pide como MARKETING desde el
  script (`--create=encuesta-v4`). La entrega del PDF sigue en `regalo_visita_v3` (UTILITY). Variables en Netlify:
  `WHATSAPP_TEMPLATE_ENCUESTA_VISITA=encuesta_visita_v4`, `WHATSAPP_TEMPLATE_REGALO_VISITA=regalo_visita_v3`.
  `regalo_visita_v2` NO está en el catálogo (configurarla no manda nada).
- **Respaldo automático de la invitación (2026-10-22, PR #50/#51):** Meta descarta mensajes de marketing a
  quien ya recibió muchos (**131049** "healthy ecosystem engagement") o a quien bloqueó el marketing (131050), y
  lo avisa MINUTOS DESPUÉS por el webhook de estados (al enviar respondió "aceptado"). Le pasó al dueño en la
  prueba; minutos después la misma v4 sí le llegó: el freno es por persona y cambia, no se puede forzar. El webhook
  (`mandarRespaldoSiCorresponde`, regla pura `respaldo.ts`) manda entonces `RESPALDO_DE_ENCUESTA[v4]` =
  **`encuesta_visita_v6`** (UTILITY). Una sola vez: relee la encuesta CON el candado tomado (revisión adversarial:
  dos reintentos de Meta en paralelo la mandaban dos veces). **`encuesta_visita_v5` (la v4 ordenada como utilidad
  pero CON emojis) Meta la clasificó MARKETING:** el respaldo no puede tener emojis ni el tono de venta de la v4.
  Detección: `SELECT template_name, status, error_code FROM whatsapp_messages WHERE template_name LIKE 'encuesta_visita_%' ORDER BY created_at DESC;`
- **Trampa del QA del deploy:** `curl` a una ruta `/api/…` sin sesión da **401 exista o no la ruta** (el
  middleware corta antes). No sirve para saber si el deploy llegó: preguntar con sesión algo que solo el código
  nuevo responde (acá: `GET /api/settings/encuesta-visitas` → `plantillas[].conocida`).
- **Prueba total del 2026-10-22 (con el teléfono del dueño, en producción):** visita [TEST] → "Se realizó" →
  invitación v3 → encuesta completa → aviso al equipo + guía por WhatsApp (`regalo_visita_v3`) → botón del PDF
  abre el chat con Diego. Datos [TEST] borrados. Falta repetir el primer paso con la v4 cuando Meta la apruebe.

---

## Informe quincenal por propiedad — Entrega 1 (en producción 2026-10-22, PR #52)

Spec: `docs/superpowers/specs/2026-10-22-informe-quincenal-design.md`; plan homónimo. La Entrega 2 (armado
automático el 1 y el 16 + tarea y email a Paula + listado `/informes`) está pendiente.

- **Qué hay:** pestaña "Informes" en la ficha (captadas; el abogado no la ve) con "Nuevo informe" (última
  quincena / ciclo de la propiedad / fechas), y la pantalla `/informes/[id]`: fuentes automáticas, números y
  capturas de Zonaprop/Argenprop/ML/TikTok, información escrita, competidoras, faltantes en naranja, vista previa
  y "Marcar como listo". El PDF (`components/informes/pdf/`) reproduce los informes de ejemplo con sus imágenes
  ORIGINALES (`public/informe-quincenal/`, sacadas de los PDF con PyMuPDF). Lógica pura en `lib/informes/`.
- **Base:** `property_reports` (UNIQUE propiedad+período, ≤120 días, RLS solo lectura por rol), bucket privado
  `property-reports`, y dos funciones atómicas solo para service role: `informe_guardar_fuente` y
  `informe_guardar_captura` (migraciones `20261022000001/2/3`, aplicadas con `scripts/apply-informes-pg.ts` y
  `scripts/apply-informe-captura-pg.ts`). **Antes había leer-modificar-escribir del JSON entero: dos capturas
  subidas a la vez dejaban una sola.** Todo jsonb que se escriba por partes va por una función así.
- **Fuentes, una por pedido** (regla de Netlify): consultas, visitas+ficha, reserva, visitas de ML (aviso de la
  plataforma, del mapa o el que pega Paula), Meta (edad/sexo y plataforma), reels de Instagram (rotulado
  ACUMULADO: Instagram no da el reel por período). Ninguna lanza: `ok` / `sin_datos` / `error`. Techo de 15 s por
  fuente (`TOPE_FUENTE_MS`) y 8 s por llamada: sin techo, una API colgada mataba la función y la fuente quedaba
  "pendiente" para siempre. **Un error nunca se muestra como 0**, ni en la pantalla ni en el PDF.
- **Las consultas se guardan cuando el cron lee el mail (`created_at`), no cuando llegaron:** una recibida el 15 a
  las 23:55 entra el 16. La base se pide con 7 días de margen a cada lado y se recorta por `received_at`.
- **Regla de los totales (la de los ejemplos):** vieron = exposición ZP + visualizaciones AP + visitas ML; entraron
  = visualizaciones ZP + AP + visitas ML. Un portal con `publicado:false` no cuenta ni es faltante.
- **El servidor reemplaza `manual` ENTERO en cada PATCH.** Por eso el editor (a) encola los guardados, (b) valida
  con `sanearCambios` ANTES de aplicar —un aviso de ML mal pegado hacía fallar TODOS los guardados siguientes— y
  (c) si el servidor rechaza, vuelve a lo último confirmado. Las competidoras del scraper se recortan a
  `TOPES_COMPETIDORA` (una sola definición, la usa también el servidor).
- **"Marcar como listo" va con versión:** el navegador arma el PDF con el informe que leyó y manda su
  `updated_at`; `/listo` marca solo si sigue siendo ese (`.eq('updated_at', version)`, verificado contra la base con
  el texto tal cual lo devuelve PostgREST). Si cambió algo mientras se armaba: 409 y el PDF se borra.
- **QA:** `scripts/render-informe-test.tsx` arma el PDF con fuentes reales (react-pdf en Node no lee rutas con
  espacios: copia los assets a una carpeta sin espacios). En el navegador de Claude, `fill` del MCP NO dispara el
  onChange de React en `<input type=date>` ni deja el campo enfocado si su uid quedó viejo: escribir con el teclado
  (`type_text`) después de enfocar por `id`. Para subir archivos, el MCP solo lee dentro de la carpeta del proyecto.
- **Cómo verificar:** `npx vitest run --config vitest.informes.config.ts` (~5 s, 210 pruebas);
  `npx tsc --noEmit -p tsconfig.informes.json`. En la base:
  `SELECT estado, count(*) FROM property_reports GROUP BY 1;`
- **Dato:** una sola propiedad captada no tiene `captured_at` (la [TEST] ad5c6ba9); sin esa fecha no hay "ciclo de
  la propiedad" y la pantalla lo dice.

### Informe quincenal — la plataforma hace el trabajo (2026-10-22, PR #54)

Spec `docs/superpowers/specs/2026-10-22-informe-quincenal-mejoras-design.md`; plan homónimo (la tarea C quedó DESCARTADA).

- **MercadoLibre completo por API** (`lib/informes/fuentes/`): visitas, interesados por canal
  (`/vis/users/{id}/leads/buyers`) y vistas del teléfono (`/items/{id}/contacts/phone_views/time_window`, ventana de
  150 días: si no cubre el período, `vistasTelefono: null`, nunca 0). Se suman TODOS los avisos de la propiedad: el
  de la plataforma, los activos de la cuenta con la misma dirección (`mismaDireccion`: altura + última palabra de la
  calle; `location.address_line`, NUNCA `seller_address`, que es la oficina) y el que pegue Paula (va antes que los
  emparejados: con el tope `MAX_AVISOS_ML=5` nunca se cae). Paula puede excluir uno ("No es de esta propiedad").
  Trampas de la API: `/items/visits` acepta UN id por pedido; leads tiene cupo chico (429) → de a un aviso; los
  avisos AJENOS dan 403 (no sirve para competidoras); `/sites/MLA/search` da 403 a nuestra app.
- **Argenprop no da estadísticas:** `/v1/estadisticas/avisos/{id}` responde 401 AUT005 "Anunciante inválido" con
  nuestras credenciales (pedido hecho a Argenprop por mail el 2026-10-22). Las páginas públicas tampoco sirven: el
  contador de vistas se carga por JS y el de Zonaprop es "últimos 30 días". Argenprop y Zonaprop siguen a mano.
- **Textos escritos por la plataforma** (`lib/informes/redaccion.ts`): UNA llamada a gpt-4.1 por pedido (`POST
  /api/informes/[id]/textos`, ~4 s), solo con los datos del informe y fragmentos reales de los informes de Diego.
  Los números del texto se verifican en código contra los datos; uno sin respaldo marca el campo "revisar" (naranja).
  "Volver a escribir" no pisa lo que Paula corrigió (`combinarTextos`). Se escriben solos al abrir si no hay textos.
- **El cuello del recorrido lo decide el CÓDIGO** (`cuelloDelRecorrido`): <10% entra al aviso → presentación;
  entra y menos de 1 consulta cada 100 → precio; consultas sin visitas → seguimiento; visitas que opinan precio alto →
  ajuste. Viaja como dato y la validación marca para revisar un texto que recomiende fotos/portada si el cuello no
  es la presentación. **Síntoma que lo originó:** con 25% de ingreso y 0 consultas el modelo recomendó "mejorar las
  fotos" aunque el prompt decía lo contrario. Las recomendaciones están redactadas como viñeta final porque el
  modelo a veces las copia tal cual.
- **Competidoras buscadas solas** (`lib/informes/competencia/`): listados de Argenprop y ML del barrio + ambientes
  por ScraperAPI (1 crédito, SIN `country_code`, corte 18 s), un portal por pedido; después se abren las 6 mejores de
  a una para leer disposición y estado (corte 20 s). Puntaje en `puntaje.ts` (ambientes, m², precio, antigüedad,
  disposición, estado); se descartan emprendimientos y "pozo". Guardado atómico con `informe_guardar_candidatas`
  (migración `20261022000004`, columna `candidatas`). Zonaprop: sus listados no pasan ScraperAPI (ni premium) →
  solo link pegado a mano. ML por barrio solo en Capital.
  - **Links de terceros:** el link de cada candidata sale del HTML del portal y termina en "Ver en el portal", en el
    PDF del propietario y en el scraper → `esLinkDelPortal`: https + host EXACTO + largo ≤ el tope de competidora.
  - **Fallo intermitente:** el listado de Argenprop falló dos veces seguidas en la vista previa y a los minutos
    anduvo (desde esta Mac: 5 de 5). La pantalla reintenta una vez sola (en otro pedido) y el error dice qué página
    llegó (`[llegó una página de N KB: «título»]`), para distinguir un bloqueo de un cambio de HTML.
- **Fotos webp en el PDF:** react-pdf solo dibuja JPEG/PNG y los portales sirven webp → las fotos de competidoras
  salían en blanco ("Base64 image invalid format: webp"). `generar.tsx` las pasa a JPEG con un canvas.
- **Arreglo de paso, compartido con el TASADOR:** la ficha de ML cambió la tabla (nombre en `<th>`, valor en `<td>`)
  y `mercadoLibreExtractor` devolvía TODAS las características vacías (superficies, ambientes, antigüedad,
  disposición), también para los comparables de las tasaciones; y leía las expensas de la segunda línea del precio,
  que hoy repite el PRECIO (USD 95.000 → "expensas 95.000"). Verificado contra MLA-2073595273.
- **Informes guardados con la forma de la Entrega 1** (fuente ML `{avisoId}`, manual ML con contactos) se actualizan
  al LEER (`forma-vieja.ts`): uno real tiraba la pantalla.
- **Probar sin UI:** `scripts/_qa-*` no se commitean. `vitest.informes.config.ts` incluye ahora el test del extractor
  de ML (~10 s, 290 pruebas en total).

### Informe quincenal — Entrega 2: el ciclo del 1 y el 16 (en producción 2026-10-24, PR #56)

- **Qué hace:** job pg_cron `informes-quincenales` (`*/2 * 1,2,16,17 * *`, programado el 2026-10-24 con
  `scripts/apply-cron-informes-quincenales-pg.ts`) → `/api/cron/informes-quincenales`. Cada corrida
  (`lib/informes/ciclo-servicio.ts`, dependencias inyectadas en `ciclo-real.ts`): crea los borradores que falten
  de la quincena que cerró (captadas, disponible/reservada, sin `[TEST`; recortado a la captación), trae fuentes
  de a una con presupuesto de 8 s, y cuando la tanda terminó avisa: una tarea `informe_quincenal` por propiedad para
  el rol coordinador + UN email (`emails/InformesQuincenalesEmail.tsx`). Listado `/informes` en el menú; marcar listo
  el último borrador del ciclo de una propiedad cierra su tarea (`cerrarTareasDelInforme`).
- **El día lo decide la ruta en hora de Argentina**, no pg_cron (UTC): las corridas de 00:00–02:59 UTC del 1 salen
  `fuera_de_fecha`, y el 2/17 son repechaje del MISMO período (no duplican: UNIQUE propiedad+período).
- **El aviso NUNCA queda marcado sin haber salido** (hallazgos de la revisión adversarial):
  - `avisado_at` se reclama con un UPDATE condicional (dos corridas no mandan dos emails);
  - la corrida que trajo fuentes NO avisa (gastó su presupuesto; tareas + email pasaban el techo de Netlify
    DESPUÉS de reclamar y el aviso se perdía): avisa la siguiente;
  - `createTaskForRole` NUNCA lanza → `crearTarea` verifica después que la tarea exista (`hayTareaDelInforme`);
    si una tarea o el email fallan, se libera `avisado_at` (`liberarAviso`) y la corrida siguiente repite todo
    (las tareas no se duplican por el índice único);
  - un informe ya `listo` queda avisado sin tarea ni línea en el email; las 6 horas de espera máxima se cuentan
    desde los informes SIN avisar.
- **Probar sin molestar a Paula:** `?propiedad=<id>` corre el ciclo solo para esa ficha (con el secreto). OJO:
  con las dependencias reales la tarea y el email van a TODOS los coordinadores; para el QA se usó un script que
  desvía la tarea y el email al usuario de pruebas. Nunca correrlo con `?propiedad=` sobre una ficha real.
- **Destinatarios:** rol `coordinador` activo. Al 2026-10-24 hay DOS: Paula Pandolfo y "Julian Coordinador"
  (passmail.com, consultado al dueño si es de prueba).
- **Verificación (3 capas):** `SELECT jobname, schedule, active FROM cron.job WHERE jobname='informes-quincenales';`
  → `SELECT status_code, left(content,300) FROM net._http_response WHERE content LIKE '%"creados"%' ORDER BY created
  DESC LIMIT 5;` → `SELECT estado, count(*), count(avisado_at) FROM property_reports WHERE origen='ciclo' GROUP BY 1;`
  Un ciclo sano: borradores creados en los primeros minutos del 1/16 y `avisado_at` lleno ~1 hora después.

### Informe quincenal — autoguardado (en producción 2026-10-24, PR #58)

- **Pedido del dueño:** "es fundamental que el auto guardado funcione perfectamente". Antes se guardaba SOLO al salir
  de cada campo: cerrar o recargar escribiendo perdía lo escrito, y un guardado que fallaba no se reintentaba.
- **Cómo funciona hoy** (reglas en `lib/informes/autoguardado.ts`, campos en `components/informes/editor/campos.tsx`):
  - los campos del informe guardan a los 1,5 s de dejar de tipear (`alTipear`) y al salir del campo; acá SÍ se
    guarda por temporizador porque el informe es un borrador interno (la regla contraria de "Modificar ficha" es
    por la landing, que lee el precio en vivo). Las competidoras guardan al salir del campo: sus campos se
    re-montan al guardar (`key` con el valor) y un guardado al tipear les robaría el foco;
  - un fallo del CAMINO (sin red, 5xx, 401 sesión vencida) no vuelve atrás: lo escrito queda, reintenta solo
    (2, 5, 10, 20, 30 s…) y la barra dice "Sin guardar — reintentando"; un rechazo del DATO (400/403/404/409)
    vuelve a lo confirmado y re-monta los campos (`versionCampos`) para que no muestren algo que no está guardado;
  - cerrar, recargar, cambiar de app en el celular (`visibilitychange`) o salir a otra pantalla: lo pendiente se
    manda con `keepalive` (`guardarAlSalir`) y el navegador avisa antes de cerrar;
  - cuando la plataforma escribe los textos, `mezclarTrasEscribir` junta lo del servidor con lo cargado en el medio
    (antes lo pisaba); no se puede marcar listo con algo sin guardar.
- **Trampa:** los campos comparan contra lo último ENVIADO, no contra lo que llegó de la base: después de un guardado
  por pausa la base tarda en devolver el valor, y volver al texto de antes ("AB" → "A") no se habría mandado.
- **Probado en el navegador real** (vista previa y producción): pausa al tipear, recarga inmediata (el texto llegó
  por keepalive), red cortada (reintentó solo al volver) y salida a otra pantalla. En la base, cada vez.

### Informe quincenal — corregir a mano y competidoras más baratas (en producción 2026-10-29, PR #60)

Spec `docs/superpowers/specs/2026-10-29-informe-ajustes-manuales-y-competencia-design.md` (aprobado por el dueño).

- **Corregir a mano:** cada fuente automática tiene "Corregir a mano" (`AjusteDeFuente.tsx`). Lo corregido va en
  `manual.ajustes` y `aplicarAjustes` (`lib/informes/ajustes.ts`, puro) lo aplica en UN lugar: `datos.aInforme`.
  `informe.fuentes` = con ajustes (lo usan resumen, textos, faltantes y PDF); `informe.fuentesAutomaticas` = lo
  que trajo la plataforma (para "Automático: …" y para saber qué fuentes falta traer). **La base guarda las dos
  cosas por separado: nunca escribir `informe.fuentes` de vuelta** (`aMano` es solo de memoria).
  - Campo vacío = ese dato vuelve a lo automático; un 0 escrito sí es un ajuste.
  - Instagram corregido es UN total (el PDF muestra totales); `cantidadReels` conserva cuántos reels hay de verdad
    para que los textos no digan "1 reel".
  - "Volver a escribir": el aviso sale si hay `ajustesEn` y textos escritos. No compara horas (reloj del navegador
    contra el del servidor): `escribirTextos` BORRA `ajustesEn`, y `mezclarTrasEscribir` no lo revive.
  - **Trampa vista en el navegador:** los campos del ajuste arrancan con lo corregido o, si no hay, con lo
    AUTOMÁTICO en memoria. Si arrancan con `informe.fuentes`, "Volver al automático" mostraba el número viejo hasta
    recargar (la vista llega después). Se re-montan con `versionCampos`.
- **Competidoras más baratas por m²** (`filtroMasBaratas`, `lib/informes/competencia/puntaje.ts`): la búsqueda
  propone solo las de valor del m² ESTRICTAMENTE menor al de la propiedad, en la misma moneda. Sin precio o m² en la
  ficha no se filtra y la pantalla lo dice. Otra moneda se cuenta aparte (una propiedad en pesos pierde casi todo).
  La lista y el conteo de descartadas usan la misma `deduplicarAvisos`. Una competidora pegada a mano no se filtra:
  si vale más por m², la tarjeta lo marca (`masCara`).

---

## Sección Consultas — Entrega 1 (PR #62, 2026-10-29)

Spec `docs/superpowers/specs/2026-10-29-seccion-consultas-design.md`; plan `docs/superpowers/plans/2026-10-29-seccion-consultas-entrega-1.md`.
La Entrega 2 (pestaña Estadísticas, criterio 13) está pendiente.

- **Qué es:** `/consultas` (menú Comercial, entre Inbox y Visitas; también en la barra del celular, donde CRM salió por el tope de 4). Muestra todas las consultas de portales y de landings, filtros en la dirección y agendar en dos toques. `/inbox?tab=consultas` redirige ahí, y `PortalInquiriesClient` se borró.
- **Lectura:** vista `consultas_unificadas` (migración `20261029000001`, `security_invoker`, `REVOKE` a anon) que une `portal_inquiries` + `property_leads source='landing'` (sin bots ni borrados). `GET /api/consultas` trae TODO el período (de a 1000, tope un año) y calcula en TypeScript el estado, las tarjetas, el filtro de estado y el paginado (`lib/consultas/bandeja.ts`). No hay columna de estado: está "con visita" si hay una visita no cancelada con `portal_inquiry_id` (portal) o `lead_id` (landing) = la consulta, **o** misma propiedad + mismo WhatsApp.
- **Regla del 549 (`lib/consultas/telefono.ts`, `leerTelefono`):** un número sin `+` se lee SIEMPRE como argentino (se le antepone `+54` antes de libphonenumber). Si no cierra, queda "a revisar": **nunca se adivina extranjero** (`4571430985` se leía como danés). El "15" lo saca el código, porque libphonenumber no lo saca con `+54` adelante. Se probó con 558 formatos reales anonimizados (`telefono.formatos.ts`).
- **Cambió código compartido:** `telefonoEfectivo` hace ganar al teléfono corregido si el guardado no sirve para WhatsApp (antes ganaba cualquier guardado de 10+ dígitos y la corrección se perdía). `telefonoCanonico` ya no guarda un `+extranjero` inventado: guarda el texto crudo.
- **Agendar = el mismo `AgendarVisitaDialog` + `POST /api/visits`** con `rapido` (arranca en día y hora) y `silencioso`. En modo rápido, si la propiedad no carga, la ventana queda bloqueada con "Cerrar" y NO cae al flujo normal: así la hoja "Listo" nunca muestra los datos de otra persona. La consulta sin propiedad se conecta ANTES de agendar (`POST /api/consultas/[id]/propiedad`, solo operaciones). Ese paso reusa `identificarAviso` (`lib/consultas/identificar.ts`), igual que `/api/portal-inquiries/identify`. Si la propiedad no tiene asesor, conecta solo esa consulta y no "recuerda" el aviso.
- **Nada se manda solo:** "Confirmarle por WhatsApp" es un enlace `wa.me` armado (`lib/consultas/confirmar.ts`).
- **Pruebas:** `npx vitest run -c vitest.consultas.config.ts` (420) y `-p tsconfig.consultas.json`. El QA se hizo en la vista previa con 3 consultas `[TEST QA consultas]` sobre Diaz Velez 3841 (ya borradas). Carga en `portal_inquiries`: `gmail_message_id` es obligatorio.

## Publicaciones — Fase 1: carga, descripciones y calendario (PR #66, 2026-10-30)

Spec `docs/superpowers/specs/2026-10-29-publicacion-masiva-contenido-design.md`; plan
`docs/superpowers/plans/2026-10-29-publicaciones-fase1-carga-descripciones-calendario.md`.
Las fases 2 (Instagram + Facebook), 3 (YouTube + Drive) y 4 (TikTok) tienen planes aparte.

- **Qué hay:** `/publicaciones` (menú Marketing, solo admin/dueño/coordinador; el asesor y el
  abogado reciben 403 de `contenidoAuth`). Nueva tanda → Cargar → Ritmo → Revisar → "Programar N
  videos". Pestañas Programado y Publicado (vacía hasta la fase 2), y Ajustes en el panel lateral.
  **En esta fase NO se publica nada**: `publicacion_ajustes.publicacion_automatica=false` y no
  existe todavía ningún proceso que lea `publicacion_envios`. Ese interruptor lo cambian solo admin
  y dueño, y el servidor lo repite (403).
- **Base:** migración `20261029000010_publicaciones.sql` (aplicada y verificada con
  `scripts/apply-publicaciones-pg.ts`, que aborta si algo no cuadra). Tablas `publicacion_tandas`,
  `_videos`, `_envios` (UNIQUE video+red), `_conexiones` (RLS SIN políticas: tokens de las redes),
  `_ajustes` (fila única) y bucket PÚBLICO `contenido-videos` (200 MB; las redes descargan el video
  por URL). UNIQUE `(tanda_id, nombre_archivo, tamano_bytes)`: soltar el mismo archivo dos veces
  rápido no lo duplica.
- **Una etapa por pedido, siempre** (regla dura de Netlify): el navegador sube por URL firmada y saca
  la miniatura y el audio WAV mono de 16 kHz (no hay ffmpeg en el servidor); `POST
  /videos/[id]/preparar` hace UNA etapa (transcribir con whisper-1, o describir con gpt-4.1) y el
  cliente loopea. Aprender el estilo es igual: leer reels → clasificar de a 50 → escribir la guía.
  Todas las llamadas a OpenAI llevan techo de 20 s (`TECHO_IA_MS`) para fallar limpio antes del corte
  de Netlify. Medido: transcribir 2–3 s, describir 1,5 s, cada etapa del estilo menos de 8 s.
- **Estilo de Diego:** se aprende de su Instagram (392 reels leídos; la IA eligió 100 donde habla;
  la guía usa 40 ejemplos recortados a 1.000 caracteres para no pasarse de tiempo). Queda en
  `publicacion_ajustes.estilo`, se ve y se edita en Ajustes. "Volver a aprender" arranca desde
  cualquier etapa y conserva la guía anterior hasta terminar.
- **TRAMPA (encontrada en el QA real): whisper inventa voz sobre música.** Sobre un tono de 8 s
  devolvió "SUBTITULO SOLOCHILENOS40ALVERNESTO" y la IA escribió una descripción sobre algo que
  nadie dijo. Sus probabilidades NO sirven para detectarlo (`no_speech_prob` de la alucinación era
  MÁS BAJO que el de la voz real de Diego). `tieneVoz` decide por palabras por segundo (≥0,8; Diego
  habla a ~3, la alucinación tenía 0,25) y descarta palabras largas con números pegados. Sin voz →
  `listo` con descripción vacía y el aviso "Sin voz: escribí la descripción".
- **Lo que escribió la persona gana siempre:** `descripcion_editada` y `titulo_editado` (dos marcas,
  una por campo). La IA escribe condicionado a las marcas que leyó; si en el medio la persona tocó
  algo, vuelve a leer y no pisa.
- **Autoguardado:** `ColaDeGuardado` (`lib/publicaciones/cola-guardado.ts`, pura y testeada): un
  pedido por video a la vez (si no, uno viejo puede llegar después y pisar al nuevo), reintento solo
  si falla, y `vaciar` TIRA si algo no se guardó: "Programar" no sigue con un texto viejo. Al cerrar
  la pestaña se manda lo pendiente con `keepalive` y el navegador avisa.
- **"Todos ya" se recalcula al confirmar:** arranca a los 5 minutos y revisar lleva más.
  `confirmarTanda` vuelve a armar los horarios del ritmo que se vencieron (`hayHorariosAutomaticosVencidos`);
  una hora puesta a mano y vencida se rebota con el nombre del video.
- **Pestañas:** la de "Nueva tanda" lleva `forceMount`. Desmontarla al ir a Programado perdía los
  archivos en memoria y dejaba subidas huérfanas.
- **Audio en el navegador de a un video por vez** (`crearTurno`): cada video se carga entero en
  memoria y su audio decodificado pesa otro tanto. Dos a la vez hacen caer la pestaña de un celular.
- **QA (cómo se hizo, para repetirlo):** 3 reels reales de Diego bajados de la cuenta
  (`media_url` de la Graph API) + un tono de 8 s hecho con ffmpeg, guardados en
  `.superpowers/qa-videos/` (dentro del proyecto: el MCP solo sube archivos de ahí). El `<input
  type=file>` está oculto con `aria-hidden`: hay que quitárselo por script para que aparezca en el
  snapshot. El arrastre del MCP NO mueve una lista de dnd-kit (escucha el puntero); el teclado sí:
  foco en el asa, Espacio, flechas, Espacio. Después del QA, `scripts/_qa-limpiar.ts`-style: borrar
  solo tandas cuyos videos son todos `[TEST]`. **Nunca dejar envíos de prueba**: la fase 2 los
  publicaría al prender el interruptor.
- **Detección:**
  ```sql
  SELECT etapa, count(*) FROM publicacion_videos GROUP BY 1;   -- muchos 'error' = mirar ultimo_error
  SELECT estado, plataforma, count(*) FROM publicacion_envios GROUP BY 1, 2;
  SELECT publicacion_automatica, estilo->>'etapa' FROM publicacion_ajustes;
  ```
- **Pruebas:** `npx vitest run --config vitest.publicaciones.config.ts` (~0,5 s, 186) y
  `npx tsc --noEmit -p tsconfig.publicaciones.json`. Render: `scripts/publicaciones-ui.probe.tsx`.
- **Pendiente del dueño antes de las fases 3 y 4:** claves de TikTok y de Google (client id/secret +
  clave de API del Drive), habilitar la API de Drive, sumar los redirect URIs
  `https://inmodf.com.ar/api/oauth/tiktok/callback` y `.../google/callback`, y cargar en Netlify
  `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_API_KEY`.

### Publicaciones — Fase 2: Instagram y Facebook (PR #67, 2026-10-30)

Plan `docs/superpowers/plans/2026-10-30-publicaciones-fase2-instagram-facebook.md`.

- **Cómo sale:** job pg_cron `publicaciones-publicar` cada 2 min → `/api/cron/publicaciones-publicar`
  (auth doble env/`cron_config`, `?ping=1`). Avanza UNA etapa por envío por corrida. Con
  `publicacion_automatica=false` responde `motivo:'apagado'` sin tocar nada.
  Reglas puras en `lib/publicaciones/publicador/` (`maquina`, `redes`, `runner`, `limpieza`).
  Dependencias reales en `servidor/publicador.ts`.
- **Instagram:** contenedor REELS → estado → `media_publish`. Reusa `lib/integrations/instagram/publicar.ts`.
  Un contenedor se publica UNA vez, así que repetir `media_publish` no duplica. Lo único que
  duplicaría es crear otro contenedor, y eso solo pasa si Meta confirma que el anterior venció o dio error.
- **Facebook:** Reels de la Página (`lib/integrations/facebook/reels.ts`): iniciar → `rupload` con
  `file_url` → `finish` → estado. **La API de Reels solo acepta de 3 a 90 s**: los más largos van como
  video normal de la Página (`/{página}/videos` con `file_url`), que publica en UN solo pedido.
- **Las cinco reglas contra el post duplicado (revisión adversarial, todas con prueba):**
  1. Antes de publicar se le pregunta a Meta si ya salió.
  2. El video normal de Facebook se anota ANTES de mandarlo (`ctx.antes`). Si no se sabe qué pasó, queda
     fallido con "Revisá la Página": nunca se reintenta solo.
  3. **"Reintentar" NO borra los identificadores** (`cambiosDeReintento`): deja la marca `reintento` y la
     etapa vuelve a preguntar. Solo arranca de cero si Meta confirma el error. Antes, un envío "fallido"
     que en realidad había salido se publicaba de nuevo al tocar Reintentar.
  4. `finish` de Facebook solo con la subida completa y la publicación sin empezar (`fasesFb`).
  5. Si falla el guardado DESPUÉS de publicar, no se marca fallido: la reserva vence y la corrida
     siguiente lo reconoce.
- **Tiempo:** cada llamada a Meta tiene techo de 8 s (`TECHO_META_MS` en el cliente compartido, vale
  también para reels de propiedades y privados) y un envío solo empieza en los primeros 10 s de la corrida.
  Plazo máximo de 12 h por envío (`PLAZO_MAXIMO_MS`) y hasta 2 contenedores vencidos.
- **Reserva:** `proximo_intento = now + 3 min` con `.eq('updated_at', leído)`. La cola pone primero los
  envíos que nunca arrancaron.
- **Limpieza de 30 días:** función SQL `publicacion_videos_para_limpiar` (solo `service_role`, migración
  `20261030000001`). Filtra en SQL porque los videos con una red pendiente para siempre ocupaban todos los
  lugares. Marca `archivo_borrado_at`; un fallido no cuenta como terminado.
- **Pantalla:** `EstadoRedes` (enlace / motivo + Reintentar / "Esperando: publicación automática apagada").
  Pestaña Publicado con filtros por red y período. Aviso en la revisión para videos de más de 90 s con Facebook.
- **Trampa de QA:** al insertar filas a mano con columnas distintas, supabase-js manda `null` en las
  que faltan y la base rechaza TODO el lote (p. ej. `ids_externos` es NOT NULL). Siempre las mismas
  columnas y mirar el `error`.
- **Verificación:**
  ```sql
  SELECT status_code, left(content,160) FROM net._http_response WHERE content LIKE '%avanzados%' ORDER BY created DESC LIMIT 5;
  SELECT plataforma, estado, count(*) FROM publicacion_envios GROUP BY 1, 2;
  ```

### Publicaciones — Drive, comentarios (IG+FB), YouTube y TikTok (PR #70, 2026-11-04)

Specs: `2026-10-29-publicacion-masiva-contenido-design.md` (Drive/YouTube/TikTok) y
`2026-11-04-publicaciones-comentarios-y-privado-design.md` (aprobado). Planes homónimos en `docs/superpowers/plans/`.

- **Drive:** enlace de carpeta o archivo (host EXACTO `drive.google.com`, id validado: viaja dentro de
  `'ID' in parents`), solo lo compartido "Cualquier persona con el enlace" con `GOOGLE_API_KEY` (lo privado
  exigiría el permiso restringido de Drive). El servidor copia Drive → Storage por partes de 6 MB con la
  **subida reanudable (TUS) de Supabase**, verificada el 2026-11-04: partes de 6 MB exactos, `HEAD` devuelve
  el offset. **Dónde quedó se le pregunta a Storage, nunca a nuestra base.** Un video de Drive solo sale de
  `subiendo` por la copia del servidor (`transicionPermitida(…, 'drive')`).
- **Comentarios y privado desde Publicaciones:** el video guarda `property_id` + `automatizacion` (validada con
  las reglas de los reels). Al publicarse, `conectarAlPublicar` crea (o completa) UNA fila de `property_reels`
  para las dos redes (`ig_media_id`, `fb_video_id`, `fb_post_id`). Sin landing publicada queda Apagado con
  aviso. Nunca tira: un fallo queda en `automatizacion_error` con "Conectar de nuevo".
  - **Tipo (decisión del dueño, 2026-11-04):** No responder / De una propiedad (lista de las de cartera) /
    Personalizado (mensaje + a dónde lleva el botón, https). **Confirmar** en cada video, sin eso no se
    programa (pantalla y servidor). La pantalla muestra SOLO el privado (`RevisionMensajes soloPrivado`):
    las frases públicas quedan las de fábrica. El modo arranca **En vivo** apenas hay palabra y destino
    (el video sale público para todos: el Modo prueba no tiene sentido acá); si se elige otro a mano, se respeta.
  - **El enlace personalizado lleva UTM** (`enlacePersonalizadoConMarcas`): `utm_source` instagram|facebook,
    `utm_medium=reel`, `utm_campaign=publicaciones`, `utm_content=reel_<id8>`. No pisa una marca que la persona
    ya escribió. **WhatsApp (`wa.me`, `api.whatsapp.com`…) no lleva marcas**: no las lee.
  - **Facebook:** el webhook es la misma ruta (`object:'page'`, campo `feed`). La app tiene que estar
    suscrita al objeto `page`. **El alta la hace el servidor:** `POST /api/publicaciones/facebook-comentarios`
    (admin/dueño; `GET` consulta). Existe porque `INSTAGRAM_WEBHOOK_VERIFY_TOKEN` es secreta en Netlify y no
    se puede copiar a `.env.local` (la local es distinta: el script devuelve 403 en el desafío). **Y la de
    Netlify mide más de 64 caracteres: Meta rechaza el alta con "(#100) Param verify_token must be at most 64
    characters long".** Por eso el alta manda `claveDeVerificacionDerivada(META_APP_SECRET)` (48 caracteres) y
    el GET del webhook acepta las dos (`esClaveDeVerificacion`). Los campos del objeto `page` se mandan unidos
    con los que ya tenía (`camposParaAlta`): Meta REEMPLAZA esa lista. La suscripción de la Página no se toca. El reel de la Página tiene `post_id` SIN la página (`1092…`); la publicación del aviso
    es `{página}_{post}` (verificado 2026-11-04). Respuesta pública `POST /{comentario}/comments` con token de
    Página; el privado sale por el MISMO `POST /{página}/messages` (`recipient.comment_id`) que Instagram.
    **En Modo prueba, Facebook siempre simula** (no da usuario para reconocer cuentas de prueba).
- **YouTube:** OAuth Google (`/api/oauth/google/start|callback`, solo admin/dueño, `state` firmado + nonce
  en cookie, solo `youtube.upload` + `youtube.readonly`). Subida reanudable de YouTube por partes de 8 MB.
  **La sesión se anota en la base ANTES del primer byte** (`ctx.anotarIds`): sin eso, un corte en la última
  parte (Google ya creó el video, la respuesta no llegó) hacía subir un SEGUNDO video público. Ante la duda se
  pregunta a la sesión (`bytes */total`). Proyecto sin auditar → YouTube lo deja privado aunque se pida
  público: queda `ids.privado` y la pantalla lo avisa. Falta pedir la auditoría (formulario "YouTube API
  Services – Audit and Quota Extension").
- **TikTok:** OAuth (`/api/oauth/tiktok/*`, `video.upload`), subida en partes a la **bandeja de borradores**
  (`inbox`, `FILE_UPLOAD`: TikTok no baja de una URL de Supabase sin verificar el dominio). Partes de 8 MB y la
  última se queda con el resto. Queda "En borradores" y se termina desde la app. TikTok cambia la llave de
  renovación en cada renovación: **guardarla o la próxima falla**. Pocos borradores pendientes a la vez
  (`spam_risk_too_many_pending_share`): espera y reintenta.
- **Reglas nuevas del publicador:** una red sin conectar deja sus envíos ESPERANDO con el motivo, sin gastar
  intentos (`redPendiente`); un envío que nunca arrancó y está atrasado **más de 24 h no sale solo** (fallido
  con "Reintentar": evita la ráfaga al prender el interruptor o conectar YouTube tarde); YouTube/TikTok se
  rinden a las 12 h; `clasificarError(e, red)` habla de la red correcta.
- **Conectar YouTube/TikTok solo anda en `inmodf.com.ar`**: es el único redirect registrado en Google y TikTok
  (no en las vistas previas de Netlify).
- **Pruebas:** `npx vitest run --config vitest.publicaciones.config.ts` (682, incluye reels e Instagram).

## Sección Consultas — Entrega 2: carga instantánea, conectar avisos y Estadísticas (PR #63, 2026-10-29)

Spec `docs/superpowers/specs/2026-10-29-consultas-rapidas-y-estadisticas-design.md`; plan homónimo.

- **Por qué tardaba ~6 s:** CADA pedido a la plataforma cuesta ~1 s de piso (el middleware y la ruta validan la sesión contra Supabase Auth; hasta `/api/auth/me`, que no lee nada, tarda eso) y la pantalla encadenaba página → `/api/auth/me` → `/api/consultas` (que hacía 2–4 lecturas en dos tandas). **Regla para pantallas rápidas: pedir lo menos posible, no "paginar en el servidor".**
- **Cómo es ahora:** `page.tsx` arma el período en el servidor (`cargarPeriodo` en `lib/consultas/servicio.ts`) con UNA llamada a la función SQL `consultas_del_periodo` (migración `20261029000002`, solo `service_role`, el alcance del asesor lo fija el servidor). Filtros, búsqueda, "Ver más" y Estadísticas se calculan EN MEMORIA (`lib/consultas/vista.ts`, `estadisticas.ts`; 3.000 consultas en < 50 ms). Solo cambiar el período vuelve a pedir (`GET /api/consultas`), y cada período visto queda guardado. Tope 3.000 por período con aviso.
- **TRAMPA — `router.replace` vuelve a pedir la página entera:** con una página dinámica, cada cambio de filtro por el router de Next re-renderiza en el servidor (~1 s). `useFiltrosUrl({ soloNavegador: true })` escribe con `history.replaceState`, que Next sincroniza con `useSearchParams` sin ir al servidor.
- **TRAMPA dentro de la trampa — el estado tiene que ser `null`:** `history.replaceState(window.history.state, …)` NO actualiza `useSearchParams`: Next reconoce su propio estado interno (`__NA`) y trata el cambio como suyo. La dirección cambiaba y la lista no se filtraba. Las pruebas no lo agarraron (el simulacro lee `location`); se vio recién en la vista previa.
- **Conectar avisos (una conexión, todas las consultas):** las consultas sin propiedad se agrupan por portal + código (`codigoAgrupable` en `lib/consultas/avisos.ts`). NO agrupan: vacío, `https`/`www`/algo con `.:/`, y en ZonaProp un número de 9+ dígitos (es la REF, cambia en cada mail). Hoja "Avisos sin propiedad" (`/api/consultas/avisos`, solo operaciones) con sugeridas por calle/barrio. Ya no existe la casilla "Recordar": conectar una consulta con código conecta el aviso entero.
- **Se conectan SOLO las consultas sin propiedad** (hallazgo de la revisión adversarial): una que ya tenía otra propiedad —quizás con visita agendada— no se mueve; reconectar una consulta corrige solo esa. `identificarAviso(…, { soloSinPropiedad: true })`; la pantalla vieja `/api/portal-inquiries/identify` sigue corrigiendo todo el aviso.
- **Enlaces a avisos:** `enlaceSeguro(url, portal)` exige `https` y el dominio EXACTO del portal o un subdominio (nunca `includes`).
- **Lector de ZonaProp:** `CÓD:https://…` / `CÓD:www.…` ya no se toman como código (cae a la REF) y `DF-101` se toma entero.
- **Celular — `<fieldset>` no se achica:** por defecto mide al menos su contenido (`min-inline-size: min-content`); con direcciones largas las tarjetas del buscador medían 511 px en una hoja de 390. Todo `<fieldset>` dentro de un flex lleva `min-w-0`.
- **QA en la vista previa con la Mac cargada:** el 2026-10-29 la Mac tenía carga promedio 130–158 en 8 núcleos y el navegador de pruebas se trababa en CUALQUIER pantalla (tareas de 10–33 s con la página quieta, también en `/visits`). Antes de culpar al código: `uptime` y comparar con otra pantalla. Las mediciones de `chrome-devtools` que esperan dentro de `evaluate_script` cortan por tiempo: lanzar la medición dentro de la página (guardar en `window.__x`) y leerla en otra llamada. La vista previa de Netlify además estuvo inestable (`/api/auth/me` 10–57 s) mientras producción respondía en ~1 s: la velocidad final se mide en producción.
- **Pruebas:** `npx vitest run -c vitest.consultas.config.ts` (556). Script de QA de avisos (no se commitea): consultas `[TEST` con un código propio, conectar desde la hoja, `matchProperty` real para la consulta siguiente, y borrar consultas + fila del mapa.

## Consultas — conectar avisos viendo el aviso y eligiendo quién la muestra (PR #68, 2026-10-30)

Spec `docs/superpowers/specs/2026-10-30-conectar-avisos-design.md`; plan homónimo.

- **DECISIÓN DEL DUEÑO: quién la MUESTRA no es quién la CAPTÓ.** Son comisiones distintas: si la captó Diego y la muestra Lucas, Lucas cobra el 20 %; si la captó Lucas, el 50 %. Quién la muestra vive en `portal_property_map.assigned_to` y `portal_inquiries.assigned_to` (a esa persona le manda el WhatsApp `notify.ts`). Quién la captó es `properties.assigned_to`. **Conectar un aviso nunca escribe `properties`**, y hay un test que lo verifica.
  - **Síntoma que lo originó:** `conectarAviso`/`conectarConsulta` copiaban `properties.assigned_to` al aviso. La plataforma mezclaba las dos cosas.
  - **Trampa encontrada en la revisión:** `syncPortalPropertyMap` (al publicar en ML o Argenprop) escribe al CAPTADOR en el aviso. Por eso `quienMuestraLaPropiedad` salta a quien coincide con `properties.assigned_to`. Si de verdad la muestra quien la captó, se elige a mano.
  - `muestraId` es obligatorio en `POST /api/consultas/avisos` y en `POST /api/consultas/[id]/propiedad`. Tiene que ser un asesor o dueño activo, validado en el servidor. El aviso se recuerda aunque la propiedad no tenga asesor.
- **Todas las propiedades están cargadas** (dueño). Un aviso sin propiedad es solo un cruce que no se hizo, nunca una "propiedad no cargada". Por eso se sacó "Avisos por identificar" (`/avisos` → `/consultas?avisos=1`, que abre la hoja solo para operaciones). El cartel de Inicio cuenta `GET /api/consultas/avisos`.
- **Hoja:** foto + "Ver aviso en <portal>" → nuestra propiedad (lo principal) → "¿Quién la muestra?" → conectar. Pegar el link es la salida secundaria (`resolve-link`, solo sirve para avisos publicados desde la plataforma). En el celular, al elegir la propiedad la hoja baja sola hasta el selector: quedaba debajo de las 36 propiedades y el botón gris no se entendía (visto en el QA).
- **El enlace y la foto del aviso salen del MAIL** (`lib/integrations/portal-inquiries/aviso-del-mail.ts`), en `property_url` y `property_photo_url`. La segunda es una columna nueva, migración `20261030000001`, solo https.
  - Argenprop: el lector ya armaba `argenprop.com/aviso--N`. La foto es la primera de `www.argenprop.com/static-content/`.
  - ZonaProp no pone el enlace del aviso: pone redireccionadores `http://link.zonaprop.com.ar/ls/click?upn=…`. El cron los sigue con `redirect:'manual'` (nunca descarga la página) y acepta solo `https://www.zonaprop.com.ar/propiedades/clasificado/…html`, sin utm. La foto es de `imgar.zonapropcdn.com/avisos/`.
  - Se prueba primero el enlace que más se repite en el mail (el del aviso aparece ~7 veces), con tope de 4. **Nunca** se sigue uno de "darse de baja" o "preferencias": con un redireccionador, el GET ya ejecuta la acción. **Nunca** se toca `/wf/open`, el píxel de apertura.
  - Solo para consultas SIN propiedad, en los primeros 5 s de la corrida, con 3 s por consulta y 5 s por corrida. El enlace no puede demorar el aviso al asesor.
  - Los mails de ZonaProp "vieron tu teléfono" (código = la REF de 9 dígitos) no traen el aviso: quedan sin enlace.
- **Relleno:** `scripts/completar-enlaces-avisos.ts [--commit]` lee un mail por aviso y completa enlace y foto sin pisar lo que hay.
- **Detección:** `SELECT portal, count(*), count(property_url), count(property_photo_url) FROM portal_inquiries WHERE property_id IS NULL GROUP BY 1;`. Si las consultas nuevas de ZonaProp entran sin enlace, mirar `sinEnlaceAviso` en `portal_inquiry_poll_state.last_run_stats`.
- **Pruebas:** `npx vitest run -c vitest.consultas.config.ts` (622). Las 2 de `page.movil.test.tsx` fallan desde antes de este PR, por el entorno de pruebas: en el navegador real el detalle de una consulta sí abre en el celular (verificado en la vista previa).

## CRM — Ficha de contacto y llamadas (PR #92, 2026-11-26)

Change `openspec/changes/crm-ficha-y-llamadas/` (proposal, design D1–D10 + Risks, tasks,
`auditoria.md`). El siguiente del módulo es **`crm-cartera-por-rol`** (specs ya aprobadas por el
dueño): se construye DESPUÉS de mergear este, desde `origin/main` actualizado.

- **Qué hay:** la ficha `/contacts/[id]` (cabecera, último contacto, alerta, Detalles, Procesos,
  Archivos, Tareas e historial de llamadas, notas y WhatsApp), con "+ Nota", "Registrar llamada",
  "Marcar WhatsApp enviado", coordinar una tasación desde la ficha y "Deshacer" un perdido.
  Lectura en `GET /api/contacts/[id]/ficha` (`leerDatosDeFicha`); reglas puras en `lib/crm/`.
- **Tabla `contact_activities`** (migración `20261125000001`, aplicada y verificada con
  `scripts/apply-contact-activities-pg.ts`): `kind` = `note|call|whatsapp_sent`, `call_outcome`
  (5 valores, catálogo en `lib/crm/tipos.ts`), `callback_at` solo con "volver a llamar",
  `voided_at` para anular (nada se borra), `client_token` único contra el doble guardado (mismo
  token con otros datos → 409) y `automatic` para las notas del sistema. Los CHECK van con
  `DROP CONSTRAINT IF EXISTS` + `ADD` FUERA del `CREATE TABLE`: dentro de un
  `CREATE TABLE IF NOT EXISTS`, re-correr el script ignoraría en silencio un CHECK cambiado. Al
  sumar un valor se tocan JUNTOS el CHECK y el catálogo.
- **RLS de SOLO LECTURA:** la tabla tiene política de `SELECT` (operaciones todo; asesor, lo de
  sus contactos y procesos) y NINGUNA de escritura. Toda escritura va por rutas con permiso y
  clave de servicio (`/api/contacts/[id]/activities` y `…/[activityId]`). Escribir ahí con la
  sesión del usuario falla: es a propósito, no "falta una policy".
- **Cadencia:** las REGLAS en `lib/crm/cadencia.ts` (puro: racha de "No atendió" → "Llamada N+1";
  dos seguidas → "Enviar WhatsApp"; qué cierra cada intento, `tareasACerrar`) y la APLICACIÓN
  contra la base en `lib/supabase/cadencia.ts`. La tarea nueva vence el día hábil siguiente de
  Argentina a las 9:00 (`lib/crm/horario-laboral.ts`). **La cadencia NO cambia la etapa del
  proceso ni manda mensajes**: solo crea y cierra tareas; perder o coordinar son acciones
  explícitas. Un intento fuera de orden (cargado con hora anterior a otro) se guarda pero no crea
  ni cierra nada. Una llamada sobre un proceso cierra también lo pendiente ligado SOLO al contacto
  (hallazgo A1-1: todo "+ Tarea" de la ficha nace así); sobre un proceso ajeno o sin proceso, un
  asesor cierra solo lo suyo (`cierraSoloPropias`). Anular un intento reabre lo que cerró, por
  `closed_by_activity_id`.
- **Columnas nuevas de `tasks`:** `source_activity_id` (la creó la cadencia; índice único: un
  intento crea una sola tarea) y `closed_by_activity_id`. Las escribe SOLO el servidor: el trigger
  `trg_tasks_columnas_cadencia_solo_servidor` (migración `20261126000002`,
  `scripts/apply-tasks-cadencia-solo-servidor-pg.ts`) rechaza con 42501 a una sesión de usuario
  que las toque y deja pasar la acción de las FK `ON DELETE SET NULL` (`pg_trigger_depth() > 1`;
  sin esa excepción, borrar un contacto con tareas de la cadencia fallaba). El resto de las
  columnas de `tasks` sigue escribible con sesión propia por la API de la base (policies viejas;
  anotado para `crm-tareas-y-campanita`).
- **Permiso de contactos por proceso:** `canAccessContact` (`lib/auth/entity-access.ts`, reglas en
  `contact-access.ts`): operaciones ve todo; el asesor, si el contacto es suyo o lo creó **o si
  tiene un proceso o una tasación de ese contacto a su nombre**; abogado y roles viejos, nada
  (falla cerrado). Por eso las rutas que vinculan un contacto a un proceso o a una tasación piden
  también permiso sobre el contacto. Son **cinco** las rutas que escriben `contact_id`: dos por id
  (`PATCH /api/deals/[id]/contact` y `PATCH /api/appraisals/[id]/contact`, exigen
  `canAccessContact` antes) y tres por email o teléfono (`POST /api/deals`, `POST /api/deals/manual`
  y `PUT /api/deals/[id]/cliente`). **Una ruta nueva que escriba `contact_id` tiene que elegir:**
  pedir permiso sobre el contacto, o dejar rastro (como `/cliente`, que deja una nota automática
  cuando un asesor queda enganchado a alguien que antes no podía ver).
- **Todo cambio de etapa por `update` directo** (fuera de `advance`) escribe `stage_changed_at` y
  `updated_at` y sincroniza Mailchimp. Lo hacen coordinar desde la ficha y `undo-lost`.
- **Coordinar desde la ficha:** `POST /api/deals` con `from_deal_id` convierte la solicitud que ya
  existe en vez de crear otro proceso (las notas viejas no se pisan: lo nuevo va al final).
  **Deshacer un perdido:** `POST /api/deals/[id]/undo-lost`, dentro de los 10 minutos, sin pasar por
  `advance` (que dejaría `lost_at` cargado y podría pedir datos del cliente).
- **El email del contacto se guarda en minúsculas y sin espacios** (`sanearDatosContacto`), que es
  como lo busca `encontrarOCrearContacto`; si no, `/cliente` no lo encontraba y duplicaba.

**Trampas encontradas en este change (no repetirlas):**
- **"Archivos" cuelga del PROCESO, no de `appraisals.contact_id`.** Síntoma (QA): el bloque casi
  nunca aparecía. Causa: en la base real casi ninguna tasación ni propiedad tiene `contact_id`;
  cuelgan de `deals.appraisal_id`/`deals.property_id`. Fix: se suman las de los procesos del
  contacto, sin repetir, con columnas explícitas (nunca `property_images`: ver § "NUNCA
  `select('*')` sobre `appraisals`") y con el mismo filtro por asesor.
- **Checkbox ovalado en pantallas táctiles.** Síntoma: el tilde de las tareas medía 17×22 en un
  celular. Causa: la regla `@media (pointer: coarse)` de `app/globals.css` le ponía `relative` a
  todo checkbox y le ganaba al `absolute inset-0` del input. Fix: salta también los checkbox y
  radio `.absolute` (`:not(.absolute)`, como la X de los diálogos). Solo se ve emulando un celular
  TÁCTIL, no achicando la ventana.
- **"Hoy" en hora de Argentina en `getMyTasks` y `/tasks`.** Síntoma: de 21 a 24 h la "Llamada 2"
  de mañana figuraba como de hoy (se cortaba en UTC). Siguen en UTC `POST /api/tasks` y
  `AddTaskDialog` (anotado para `crm-tareas-y-campanita`).
- **`PUT /api/tasks/[id]` ahora exige ser el dueño de la tarea u operaciones** (antes cualquiera
  logueado completaba la tarea de otro). Un id que no es uuid da 404 (`esUuid`,
  `lib/crm/id-valido.ts`) en las rutas de contactos, de tareas y en `undo-lost`: antes Postgres
  respondía 22P02 y la ruta, 500.
- **Quién MUESTRA vs quién CAPTÓ** (§ Consultas, PR #68) **no aplica acá:** la ficha y la cadencia
  trabajan con `deals.assigned_to` y `contacts.assigned_to`, no con `portal_property_map`.

**Datos de prueba — receta `scripts/_qa-ficha-datos.ts`** (base de PRODUCCIÓN; la vista previa usa
la misma). Siempre en este orden, porque `crear` corta si ya hay datos de prueba:
```
node --env-file=.env.local --import tsx scripts/_qa-ficha-datos.ts borrar            # 1. limpiar lo propio
node --env-file=.env.local --import tsx scripts/_qa-ficha-datos.ts verificar         # 2. tiene que dar 0
node --env-file=.env.local --import tsx scripts/_qa-ficha-datos.ts crear solicitud   # 3. armar el caso
```
Todo va a nombre de `[TEST] Ficha QA`, con `origin` vacío (no cuenta en métricas ni entra a Meta),
tareas solo a cuentas de prueba, insertado directo (no sale email ni WhatsApp). **Antes de crear un
proceso suprime los dos emails de prueba en `mailchimp_suppressions`:** `undo-lost` y
`reconcileMailchimp` darían de alta al email en la audiencia real. `borrar` filtra por los ids que
guardó `crear` o, sin ese archivo (otra sesión), por el nombre y los emails exactos, nunca por un
patrón `[TEST%`. `verificar` controla también `mailchimp_sync_state`/`_log`. Las situaciones base y
aditivas están en el encabezado del script.

**Pruebas:** `npx vitest run --config vitest.crm.config.ts` (~13 s, 1.450) y
`npx tsc --noEmit -p tsconfig.crm.json`. Por iCloud (§ "iCloud vacía los archivos") se corren en
una copia local: `rsync -a --exclude node_modules --exclude .git <worktree>/ /private/tmp/claude-501/wt-crm-local/`
y desde ahí; se edita siempre en el worktree.

**Detección:**
```sql
SELECT kind, call_outcome, count(*) FROM contact_activities WHERE voided_at IS NULL GROUP BY 1, 2;
SELECT policyname, cmd FROM pg_policies WHERE tablename = 'contact_activities';  -- solo SELECT
SELECT tgname FROM pg_trigger WHERE tgname = 'trg_tasks_columnas_cadencia_solo_servidor';
```

## CRM — Cartera por rol: `/crm` y `/contacts` según quién mira (PR #96, 2026-11-27)

Change `openspec/changes/archive/2026-11-27-crm-cartera-por-rol/` (archivado; specs vigentes en `openspec/specs/crm-cartera` y `crm-sistema-diseno`) (proposal, maqueta aprobada, design D1–D12 +
"Diferencias con lo aprobado" + Risks, tasks, `auditoria.md`). Reemplaza la pantalla vieja de
`/crm` (tarjetas + Kanban) y la lista de `/contacts`.

- **Cada rol ve lo suyo, y lo decide el SERVIDOR:** coordinación → Solicitud, Coordinada y No
  realizada abiertos + Descartado sin asesor (sin clases gratuitas); asesor → sus procesos
  (`assigned_to`); admin y dueño → todo, más "Lo que está trabado" (sin movimiento = `SIN_MOVIMIENTO_DIAS` = 14 días;
  un proceso sin asesor cuenta como trabado). La regla vive en `vistaPara` + `procesoEnVista`
  (`lib/crm/cartera-vista.ts`); la ruta y la página llaman al MISMO servicio
  (`cargarCartera` / `cargarContactos`, `lib/supabase/cartera.ts`), así no hay dos lecturas
  que puedan divergir.
- **`FilaCartera` se arma en el servidor y se filtra en memoria:** `armarFilasCartera` (puro)
  entrega una fila por proceso con el próximo paso ya elegido para la persona de la vista y el
  último contacto ya resuelto; los dos segmentos (abiertos y cerrados) viajan juntos. El
  navegador filtra, agrupa, ordena y pagina con `lib/crm/cartera.ts` — ninguna ruta recibe
  filtros, así no hay parámetro que ensanche el alcance. Solo vuelven a pedir datos
  "Reintentar", "Ver como" y volver a la pestaña tras 5 minutos.
- **Lectura:** dos tandas en paralelo con un SOLO plazo de 15 s para todo
  (`PLAZO_LECTURA_MS`; un techo por lectura sumaba más que los ~26 s de Netlify), paginadas de
  a 1000 con tope `TOPE_FILAS = 3000`. Pasado el tope, **procesos o perfiles** (y en Contactos también personas o
  tasaciones) → `truncado: true` y aviso en pantalla; **tareas, (d) o último contacto** → ese
  dato en `'error'` + `console.warn('[crm] tope de 3000 filas en …')` (con un corte, qué fila
  falta es al azar: "Nada agendado" sería falso). La lectura (d) solo corre en la vista del
  dueño y en Contactos con alcance `todos`. Si
  falla la lectura de procesos, error con "Reintentar"; si fallan tareas o último contacto, las
  filas salen igual con `'error'` en ese dato (nunca un vacío que parezca "no hay"). Medido en
  la base: 984 procesos en 2,4 ms; el tiempo lo pone la red.
- **Último contacto = función `crm_ultimos_contactos(p_contactos uuid[])`** (migración
  `20261127000001_crm_cartera.sql`, aplicada con `scripts/apply-crm-cartera-pg.ts`): una fila
  por persona con la llamada / WhatsApp marcado / visita (`deals.visited_at`) más nueva. Va por
  RPC con los ids en el CUERPO porque 900 ids en la dirección revientan el tamaño del pedido
  (`UND_ERR_HEADERS_OVERFLOW`, ver "Buscar texto en Postgres").
- **`INICIO_REGISTRO_CONTACTOS = '2026-11-26'`** (`lib/crm/ultimo-contacto.ts`): el día que
  empezó a existir el registro de llamadas (`anteriorAlRegistro`, por DÍA de Argentina). Un
  proceso que entró ANTES y no tiene contactos dice "Sin contacto registrado" en vez de "Sin
  contacto todavía", y su último contacto suma "· antes del registro de llamadas"
  (`lib/crm/cartera-pantalla.ts`): antes de esa fecha las llamadas no se anotaban, y afirmar
  que nadie la llamó sería falso. Tampoco cuenta como "sin primer contacto" en lo trabado.
- **Copias de tareas de coordinación:** `createTaskForRole` crea una copia por coordinadora;
  si una ya la completó, la otra copia no debe salir como pendiente. Se lee la "lectura (d)"
  (completadas con `created_at` ≥ la copia pendiente más vieja **menos 60 s**) y se consideran
  copias las de ≤ 60 s de diferencia, SIN truncar al minuto (12:00:59,9 y 12:01:00,1 son
  copias). Vale igual en `/contacts`.
- **"Ver como" es solo lectura:** admin y dueño eligen una persona activa (coordinación o
  asesor) y ven SUS filas y SUS tareas (`?ver=<uuid>` / `ver_como`). Sin "Seleccionar" ni
  "Lo que está trabado", y abrir una ficha usa los permisos de quien mira: no hay suplantación.
  Un asesor con `ver_como` → 403 en la ruta; en la página, el `ver` se ignora y arma su vista.
- **`?volver=`:** cada fila enlaza a `/contacts/<id>?volver=<dirección actual>`; la ficha
  dibuja "‹ Volver al CRM / a Contactos" con `enlaceVolver` (solo caminos internos de `/crm` y
  `/contacts`, nunca un dominio ajeno) y el menú marca la sección de origen
  (`seccionDeOrigen` en `lib/nav/`). No se usa `router.back()`: en otra pestaña no habría a
  dónde volver.
- **Rutas viejas que quedaron sin pantalla (NO borradas, las cubren tests y scripts):**
  `GET /api/deals` (sus contadores por etapa cortan en 1000 filas) y `GET /api/contacts`
  (corta en 200 y al asesor solo le filtraba por `assigned_to`). Las pantallas usan
  `/api/crm/cartera` y `/api/crm/contactos`. Un marcador con los parámetros viejos de `/crm`
  (`origin`, `from`/`to`) se traduce con `redirect` (`traducirParametrosViejos`).
- **Celular:** un solo árbol con *container queries* sobre la lista (tabla desde 44rem de
  contenedor, tarjeta debajo), 44 px tocables y 16 px en campos con `pointer: coarse`. La
  barra inferior del celular NO se tocó (decisión del dueño).
- **Detección:** si "No se pudieron cargar las tareas" no se va con "Reintentar", buscar
  `[crm] tope de 3000 filas` en los logs de Netlify: un tope alcanzado no se arregla
  reintentando. Si la lista avisa "se muestran los más recientes", correr
  `select count(*) from deals;` contra el tope de 3000: llegó la hora de paginar por vista en
  el servidor, detrás de la misma forma de `FilaCartera`. Si en Contactos aparece una tarea de
  coordinación que alguien ya hizo, mirar la lectura (d) y la ventana de 60 s.
- **Pruebas:** `npx vitest run -c vitest.crm.config.ts`; tipos con `tsconfig.crm.json`. Receta
  de datos de QA: `scripts/_qa-cartera-datos.ts crear|borrar|verificar` (base de producción,
  solo `[TEST] Cartera QA <n>`).

## CRM — Línea de tiempo de la ficha (PR #98, 2026-11-27)

Change archivado en `openspec/changes/archive/2026-11-27-crm-linea-de-tiempo/` (specs, design, auditoría con 3 rondas y el QA).

- **Qué muestra:** además de las notas, las llamadas y el WhatsApp marcado, la línea suma registro en la landing (con el anuncio), cambios de etapa, tareas creadas y completadas, WhatsApp con el número de la persona y video visto. Se lee en el momento de sus tablas, sin copias: `lib/crm/linea-de-tiempo.ts` (puro) + `lib/supabase/linea-de-tiempo.ts` + `GET /api/contacts/[id]/activities`, que devuelve `items` (ya no `actividades`).
- **Fuera por decisión del dueño:** los emails (hoy no se le escribe ninguno al lead) y las consultas de portal.
- **Autor desde 2026-11-27.** `deals.stage_changed_by` y `tasks.completed_by`. Las seis funciones que escriben `deals.stage`, más `updateDealSchedule`, reciben `autorId` como parámetro OBLIGATORIO (`null` = el sistema). **Trampa:** el valor queda guardado en el proceso. Un escritor nuevo de `stage` que no lo mande hace que el historial le atribuya el cambio a la persona anterior. Cualquier escritor nuevo de `stage` o `scheduled_date` tiene que pasar el autor. La prueba está en `lib/supabase/deals.autor.test.ts`.
- **El historial tiene una fila `scheduled → scheduled`.** El trigger (`20261127000002`) también escucha `scheduled_date`: poner el primer día a una solicitud que ya estaba en `scheduled` (para la plataforma es Solicitud) la vuelve Coordinada, y antes eso no dejaba rastro. `metadata` guarda `{scheduled_date, scheduled_date_antes}`. Las métricas toman la primera llegada a cada etapa y no cambian. **Excepción:** `get_funnel_stage_timings` usa `LAG` y la contaría; hoy no la llama nadie.
- **WhatsApp falla cerrada.** No se muestra nada si el teléfono es del equipo. Del equipo son los que están en `profiles.phone`, en `WHATSAPP_CC_PHONES` o `WHATSAPP_FALLBACK_PHONE`, o los que recibieron alguna vez `consulta_portal*`. Tampoco se muestra si otro contacto tiene el mismo teléfono, o si los 10 dígitos coinciden con más de un número completo (otro país). Solo 2 de 8 perfiles tienen teléfono. **Si se crea otra plantilla que va al equipo con datos de otros interesados, sumarla a `PLANTILLAS_INTERNAS`.**
- **El asesor** no recibe ni por la red las etapas, el registro ni las tareas de un proceso de otro asesor (la misma regla que los bloques "Procesos" y "Tareas"). Lo de la persona (WhatsApp y video) sí lo ve, aunque la bandeja de WhatsApp no se lo muestre.
- **Paginación entre fuentes** (cursor `antes` + `antes_id`):
  - **Microsegundos:** las fechas de la base tienen microsegundos, así que se corta con `<` al milisegundo siguiente.
  - **Margen de empates:** cada fuente lee 20 filas de más.
  - **Piso:** si una fuente vino cortada, lo anterior a su fila más vieja leída espera a la página siguiente.
  - **Aperturas:** su evento va en la fecha del proceso, no en la de la fila, así que se leen todas, sin corte. 654 aperturas se escribieron al cargar datos viejos.
- **Datos sucios vistos:**
  - Hay un `meta_ad_name` con `{{ad.name}}` (la plantilla de Meta sin completar), que no se muestra.
  - 6 contactos tienen el teléfono cargado con el "15" del celular y no coinciden con ningún WhatsApp.


## CRM — Tareas y campanita (PR #100, 2026-11-27)

Change archivado en `openspec/changes/archive/2026-11-27-crm-tareas-y-campanita/` (3 rondas de auditoría y QA en `auditoria.md`).

- **Piezas:**
  - reglas puras en `lib/tareas/agenda.ts` (tipo, grupo, cuándo suena, posponer, entrada del lead) y `lib/tareas/enlace.ts`;
  - lecturas en `lib/supabase/agenda-tareas.ts`;
  - rutas `GET /api/tasks/agenda`, `GET /api/tasks/avisos` y `PUT /api/tasks/[id]` con `reopen` y `posponer`;
  - pantalla en `components/tareas/` (`Campanita` en el layout, `Pendientes` en `/tasks`, `NuevaTarea`, `HojaPosponer`).
- **`AddTaskDialog`** quedó como envoltorio del formulario único. Sus pantallas no cambian.
- **El Inicio** usa la misma agenda desde `crm-inicio` (PR #102; ver la sección siguiente).
- **Cuándo suena:** con hora, a esa hora. De todo el día, desde las 9:00. Sin fecha, nunca. Antes de `INICIO_AVISOS` (00:00 del 27/11/2026), tampoco.
- **Toda mutación de tareas emite `tareas:cambio`** (`components/tareas/acciones.ts`) para que la campanita se actualice. Una pantalla nueva que cree, complete o posponga tareas tiene que usar esas acciones o emitir el evento.
- **La tarea de entrada de una solicitud de TASACIÓN nace con fecha** (`tareaDeCoordinacion`, a partir de `registradoEn`) y canal `call`:
  - si entró en horario hábil, vence en el registro y se lee "Espera hace…";
  - si no, vence el día hábil siguiente a las 9:00.
- **La de la clase gratuita nace sin fecha, a propósito.** Su proceso nunca pasa por Solicitud: si tuviera fecha, sonaría para siempre.
- **Trigger `trg_deals_cerrar_tareas_de_entrada`** (`20261127000003`, aplicado y verificado con `scripts/apply-tareas-entrada-pg.ts`):
  - completa las tareas de entrada nuevas (`update_contact` + `call`) cuando el proceso sale de Solicitud;
  - en "Deshacer perdido" reabre solo las que él cerró.
  - **Sin esto, la campanita se llena:** de 126 tareas de entrada en 60 días se había completado 1.
- **Copias de la coordinación:** completar una copia de la entrada completa la otra, y "Deshacer" las reabre (salvo que el proceso ya haya salido de Solicitud).
- **Netlify:** la vista previa falló dos veces en el primer build de un commit nuevo y pasó al reintentar sin cambios. Si un deploy falla y el build local (`npx next build` en `~/Dev`) anda, reintentar primero.
- **Falla vieja, no de este PR:** `app/(dashboard)/inicio/page.test.tsx` ("2 avisos sin identificar") ya fallaba en `main`. La arregló `crm-inicio`.

## CRM — Inicio por rol (PR #102, 2026-11-27)

Change archivado en `openspec/changes/archive/2026-11-27-crm-inicio/` (auditoría de artefactos, revisión de código, QA y cierre en `auditoria.md`).

- **Piezas:** reglas puras en `lib/crm/inicio.ts`; lectura en `lib/supabase/inicio.ts` (`leerInicio`); `GET /api/inicio`; pantalla en `components/inicio/Inicio.tsx`. La página `app/(dashboard)/inicio/page.tsx` es de SERVIDOR y le pasa al cliente solo el rol (un string).
- **Quién ve qué:** coordinador, asesor, admin y dueño ven el Inicio nuevo (admin y dueño, la misma "vista del dueño", de solo lectura). Los demás roles siguen con `components/inicio/InicioClasico.tsx`. El abogado entra igual a `/properties/review`.
- **La cola "Para llamar ahora" es UNA para las dos coordinadoras:** lee las tareas de llamada de TODAS las coordinadoras. Para eso la coordinación lee la cartera COMPLETA (vista del dueño) en el servidor, y cada bloque devuelve solo lo suyo. **No pasar la cartera completa al navegador.**
- **Toda lectura que pueda pasar de 1000 filas va con `todas()`** (de a 1000, orden por id, tope 20.000 y error al pasarlo). La revisión encontró tres lecturas que PostgREST cortaba en silencio.
- **Ningún bloque muestra vacío o cero en vez de error:** si una fuente de la cartera falla o viene cortada, los bloques que dependen de ella llegan con `ok:false`. Cada bloque tiene 15 s de plazo.
- **"Registrar" abre `/contacts/<id>?registrar=1`:** la ficha abre "Registrar llamada" y saca el parámetro de la dirección.
- **Trampa de la hoja del celular (`HojaAgregar`):** al abrirla directo en una vista desde `onOpenAutoFocus`, `flushSync` no llega a dibujarla y el foco quedaba en la página. Se reintenta en el cuadro siguiente. **happy-dom no lo reproduce:** solo se ve en el navegador real.
- **Teléfonos:** hay guardados como `1155550142` y como `+5491155550142`. Para mostrar, usar `telVisible` (de `components/inicio/Inicio.tsx`), que normaliza los dos.

## CRM — Estadísticas de llamadas en el Tablero (PR #105, 2026-11-28)

- **Dónde:** sección **5** del Tablero de `/metrics` ("Llamadas a las solicitudes"), al final — NO se renumeraron las secciones 1-4 que aprobó el dueño. Solo admin y dueño (`metrics.view`): **la coordinación NO ve Métricas**.
- **Población:** las MISMAS personas de tasación que el Tablero llama "Solicitudes" (`armarPersonas`: sin pruebas, colegas ni repetidas), creadas desde `INICIO_MEDICION_LLAMADAS` (26/11/2026 21:04:52 AR). Reglas puras en `lib/crm/metricas-llamadas.ts`; armado en `lib/metrics/tablero/llamadas.ts` (una sola lectura extra de `contact_activities`, en paralelo y con su propio try/catch → si falla, la sección dice "No se pudo cargar" y el resto del Tablero sigue).
- **Qué llamada es de una solicitud:** ocurrida desde que se creó, sin anular, ligada a ese proceso o sin proceso del mismo contacto. **Por proceso, como numera la ficha** — una llamada de otro proceso del contacto NO cuenta. Los WhatsApp del Inbox, plantillas y agente IA NO son intentos (por eso los nombres dicen "llamada" y "registrado").
- **Nombres honestos (auditoría):** "Atendieron una llamada" (no "contactados") y "Agendaron en una llamada" ≠ "Agendadas" del embudo (que cuenta cualquier vía).
- **Horas hábiles NUNCA en días:** `duracion` pasa a días de 24 h; un día hábil tiene 9 h. La sección usa `horasHabiles` ("45 h").
- **QA:** el Tablero excluye a propósito los contactos `[TEST`, así que el estado con llamadas NO se puede ver en la vista previa. Se prueba con `scripts/_qa-llamadas-reglas.ts`-style: casos `[TEST]` dentro de una transacción con ROLLBACK, leyendo con el mismo filtro y corriendo las reglas.
- **Otra métrica parecida:** el Inicio del dueño tiene "Tiempo medio a la primera llamada" (semana, procesos del embudo, solo promedio). No es la misma población; unificarlas queda para cuando el dueño lo pida.
- **Al 28/11/2026 no había NINGUNA llamada registrada** en producción: la sección dice "todavía no hay llamadas registradas" hasta que la coordinación registre.

## CRM — Cadencia de la coordinación y horario 10 a 14 (PR #109, 2026-11-28)

- **El proceso real de Paula (dueño, 2026-11-28):** tres llamadas antes del WhatsApp; la primera lo antes posible; trabaja de **10 a 14** (Argentina).
- **Reglas (`lib/crm/cadencia.ts`, `cuandoLaSiguienteLlamada`):** por RACHA, no por número. Tras la 1.ª no atendida cargada un día hábil antes de las 12:00 → la siguiente esa tarde a las **13:30**; si no → día hábil siguiente 10:00. Tras la 2.ª → día hábil siguiente 10:00. Tras la 3.ª → "Enviar WhatsApp" que vence **ya** si es horario (`enHorarioOProximo`, compartida con la tarea de entrada de un lead). Siempre con la hora de CARGA (`created_at`), no la corregida.
- **`HORARIO_LABORAL` = 10:00–14:00** para todo: tarea de entrada, día hábil siguiente, `minutosHabilesEntre` (esperas del Inicio/CRM y "horas hábiles" de Métricas: un día hábil = 4 h). **Excepción:** las tareas "todo el día" avisan desde las 9:00 (`HORA_AVISO_TODO_EL_DIA` en `lib/tareas/agenda.ts`) y "Posponer · Mañana a las 9:00" no cambió.
- **Avisos:** "para ahora" si la tarea ya venció (60 s de margen por el reloj del navegador); el historial ("Tarea creada sola") muestra día y hora exactos si ya pasó (`vencimientoEnHistorial`). Atajos de "Volver a llamar": Hoy 13:30 · Mañana 10:00 · Mañana 13:00.
- **Las tareas creadas con la regla vieja (9–18, WhatsApp tras 2) no se migraron:** se ordenan solas al cerrarse.

## Radar de referencias de Instagram (2026-11-28)

- **Qué es:** un trabajo diario que mira cuentas de Instagram y trae a **Referencias** los reels que rinden muy por encima de la mediana de SU cuenta (multiplicador), con video, guion y análisis del porqué. Objetivo: ≥ 80 % contenido inmobiliario argentino (regla 80/20 semanal en `radar/mezcla.ts`). **Desde 2026-11-28 Bruno/OpenClaw NO alimenta Referencias**: sus scripts de `video_refs` están en `~/.openclaw/workspace/diego-data/_retirado/`. Si aparece una referencia que no vino del radar, algo los re-encendió.
- **Dónde corre:** en la Mac de Julián, NO en Netlify (necesita un navegador con sesión de Instagram). Clon propio en `~/.radar-referencias/app` (fuera de iCloud), job launchd `ar.inmodf.radar-referencias` disparado cada hora de 8 a 20 bajo `caffeinate -i`: el primero que encuentra la Mac despierta y con red corre, los demás salen. **Por qué cada hora (2026-12-01):** el 29/11 launchd lo disparó en un *despertar a medias* (DarkWake: tapa cerrada a batería, la Mac revisa el correo 2 s y se duerme); el proceso quedó congelado ~40 min y falló sin red, sin reintento ese día. `radar/arranque.ts` detecta el DarkWake con `pmset -g systemstate` (despierta de verdad lista `Graphics`) y sale SIN abrir corrida. `yaCorrioHoy` cierra el día tras una corrida ok/parcial/**frenada** (no insistirle a Instagram) o **3 errores** (el watchdog manda un mail por corrida con error: sin tope serían 13 por día). Cambiar el plist exige re-correr `radar instalar` (el `fetch` diario NO reescribe `~/Library/LaunchAgents`). La rama que sigue el clon está en `~/.radar-referencias/rama`; `correr-diario.sh` hace `fetch` + `merge --ff-only` antes de cada corrida → **lo que se pushea a esa rama es lo que corre mañana**.
- **Comandos** (`node --import tsx radar/cli.ts …`): `login` (abre Chrome con ventana, se entra a mano como "Julian Parra"), `capturar <usuario>` (lee una cuenta y guarda muestras saneadas), `correr [--seco] [--forzar]` (`--seco` no escribe; `--forzar` ignora "ya corrió hoy"), `instalar [--rama X]`, `desinstalar` (no toca perfil ni `.env`). Semilla de cuentas: `scripts/seed-radar-cuentas.ts` (idempotente). Prueba de punta a punta sin publicar: `RADAR_TOPE_CUENTAS_PRUEBA=1 ~/.radar-referencias/app/radar/correr-diario.sh --seco --forzar`.
- **IA:** por defecto la CLI `claude` con el **plan de Julián** (consume su cupo; no factura aparte). `RADAR_IA=gemini` (+ `GEMINI_API_KEY`) la pasa a API. Corre aislada: `Read` solo sobre los cuadros `./imagen-*.jpg` del temporal, sin settings ni MCP, y sin `ANTHROPIC_API_KEY`. **El texto de Instagram lo escribe cualquiera: es DATO, nunca orden** (lo dice el system prompt). Las citas textuales y el multiplicador que devuelve el modelo se **verifican en código** (`radar/ia/analizar.ts`): una cita que no está en las fuentes sale como "[cita no verificada]".
- **Qué cuentas mira:** `cuentasParaRevisar` (`radar/db.ts`) llena el tope diario (`topeCuentas`, 25) con semillas hasta ceil(60 %) → inmobiliarias descubiertas → otras; si estas no llenan su parte, el sobrante vuelve a las semillas. Sin ese techo, con 30+ semillas las cuentas que descubre el radar no se revisarían nunca.
- **Cómo diagnosticar (en este orden):** (1) `select * from radar_corridas order by inicio desc limit 5` — `estado` (`ok`/`parcial`/`frenada_por_instagram`/`error`), `paso` y `mensaje`; (2) `~/.radar-referencias/logs/AAAA-MM-DD.log` (la corrida) y `logs/launchd.log` (lo que vio launchd); (3) `launchctl print gui/$UID/ar.inmodf.radar-referencias` (¿está cargado?, último código de salida). El vigilante `radar-watchdog` (pg_cron cada hora → `/api/cron/radar-watchdog`) manda un email si el radar se frena, falla o pasan 36 h sin corrida.
- **Sesión vencida / desafío de Instagram:** una **sesión vencida** cierra la corrida `estado='error'` con `paso='sesion'` (mensaje "corré `radar login`"); un **desafío o límite** de Instagram la cierra `frenada_por_instagram`. En los dos casos llega el email. Se arregla con `radar login` en la Mac (a mano: es la cuenta real de Julián). El radar **solo lee**: nunca da like, comenta ni sigue. La detección (`radar/instagram/bloqueo.ts`) mira la URL por **segmentos** (una cuenta `/challengeinmobiliario/` no es un desafío) y del cuerpo solo los campos de primer nivel del JSON (un caption con "Please wait a few minutes" no es un límite); un 401/403 pelado en una respuesta GraphQL es error de ESA cuenta, no sesión vencida.
- **80/20 = argentino:** el 80 % es solo `inmobiliario_ar`. `inmobiliario_otro_pais` comparte el 20 % con `formato_otro_rubro` (`radar/mezcla.ts` y `semanaPublicada` en `radar/db.ts`, misma regla en los dos).
- **Errores y reintentos:** un reel que falla (IA, descarga, subida) queda `error` en `radar_vistos` y **se reintenta en las corridas siguientes durante 7 días** desde el primer error (`DIAS_REINTENTO_ERROR`; un error repetido no renueva `visto_at`); después se abandona. Tras 3 fallas **seguidas** de la IA la corrida deja de clasificar y publicar; si hubo candidatos y **todas** las llamadas a la IA fallaron, cierra `error` con `paso='ia'` ("Claude no respondió: ¿límite del plan o sesión de `claude` cerrada?") y avisa el vigilante. Una cuenta que falla igual cuenta como revisada (no se queda primera en la cola; una descubierta se apaga a la 4ª sin destacados, una semilla nunca).
- **Cómo lee Instagram:** las rutas v1 de perfil, feed y búsqueda (`web_profile_info`, `feed/user`, `topsearch`, `fbsearch/web/top_serp`) dan **404 con sesión válida** (verificado 2026-11-28). Perfil, reels y búsqueda se leen **navegando** y capturando las respuestas GraphQL de la propia web (`x-fb-friendly-name`); comentarios, explorar y `media/info` siguen por v1 con `fetch` desde la página. Tabla completa en `radar/README.md`. Si un parser tira "forma inesperada", Instagram cambió la forma: recapturar con `capturar` y ajustar.
- **Gotchas aprendidos:** (1) `correr-diario.sh` se actualiza a sí mismo con `git merge` mientras bash lo está leyendo → todo va dentro de `main()` y el archivo termina en UNA línea `main "$@"; exit $?`; si después de esa línea hay algo, bash lee bytes del archivo nuevo y ejecuta basura. (2) launchd no hereda el PATH de la terminal: el plist pone uno que incluye `~/.local/bin` (ahí vive `claude`) y Homebrew; un binario nuevo que use el radar hay que sumarlo ahí o llamarlo por ruta absoluta. (3) `git fetch` sin red colgaba la corrida: va con `GIT_TERMINAL_PROMPT=0` y corte por velocidad baja.
- **Olas (tendencias) y vía rápida (2026-12-01):**
  - **Qué es una ola:** un grupo de reels que se repiten en varias cuentas (un mismo tema o formato). La IA los agrupa en UNA llamada (`radar/ia/agrupar.ts`), pero la **decisión la toma el código** (`radar/olas/verificar.ts`): hacen falta ≥ `olas_min_cuentas` cuentas distintas dentro de `olas_dias`, contadas por `publicado_at`. Una ola de tema exige esa cantidad de cuentas `inmobiliario_ar`. Una ola nueva que comparte más del 50 % de sus reels con una oculta se descarta. Una ola activa pasa a `terminada` cuando su reel más nuevo es más viejo que `olas_dias`, aunque la IA siga citándola.
  - **Dónde se ve:** la franja "Olas" arriba de `/referencias`, solo cuando hay olas activas. API: `GET /api/radar-olas` y `POST /api/radar-olas/[id]/ocultar`. Una ola oculta **nunca se reactiva**, y una ola nueva que comparte más del 50 % de sus reels con ella se descarta.
  - **Tablas:** `radar_olas` (estado `activa|terminada|oculta`; `shortcodes` y `cuentas` solo crecen; `ejemplos` ≤ 3 videos/fotos bajados al bucket `video-refs` como `radar/<sc>.mp4/.jpg`; `ejemplos_limpios_at` marca la retención ya hecha). `radar_clasificados`: una fila por reel clasificado (upsert), incluye `tema_detalle`; se backfilleó desde `video_refs` con `fuente='radar'`. `radar_vistos` y `marcarVisto` NO cambiaron.
  - **Retención:** 30 días después de `terminada`/`oculta` se borran los videos de ejemplo. Nunca se borra un `.jpg` ni un video referenciado por `video_refs` o por una ola activa.
  - **Paso `olas`:** corre después de `publicar` y antes de `limpiar`. Cualquier falla suya deja la corrida `parcial` —nunca `error` ni `frenada`— y no escribe nada a medias.
  - **Vía rápida:** Explorar corre PRIMERO en `descubrir` (antes de las búsquedas) y aporta hasta `VIA_RAPIDA_MAX` (5) de las 15 cuentas nuevas (`MAX_CUENTAS_NUEVAS`), las de reel más fuerte primero; esas se miden el mismo día en vez de esperar la rotación. Las búsquedas llenan el resto del cupo. Si Explorar fuera después, las búsquedas llenaban las 15 y la vía rápida no entraba nunca.
  - **Fechas:** SIEMPRE por `publicado_at`, nunca por cuándo el radar lo vio.
  - **Ajustar umbrales** (valores de ejemplo):
    ```sql
    UPDATE radar_config SET valor='10'::jsonb WHERE clave='olas_dias';
    UPDATE radar_config SET valor='3'::jsonb WHERE clave='olas_min_cuentas';
    ```
  - **Trampa:** `scripts/apply-radar-referencias-pg.ts` exigía exactamente 9 claves en `radar_config`; hoy hay 11, así que ahora chequea `>= 9`. No volver a un número exacto.
  - **Migración:** `20261201000001_radar_olas.sql`, se aplica con `scripts/apply-radar-olas-pg.ts` (verifica y aborta si algo no cuadra).
  - **Gate de deploy:** correr `node --env-file=.env.local --import tsx scripts/apply-radar-olas-pg.ts` y confirmar que da OK ANTES de mergear a `main`. El clon de la Mac hace fast-forward en cada corrida de launchd: sin las claves `olas_dias`/`olas_min_cuentas`, `configDesdeFilas` tira y TODAS las corridas cierran `error` en el paso `config`.

## CRM — Tablero de tarjetas (PR #110, 2026-11-28)

- **Maqueta aprobada por el dueño:** https://claude.ai/artifact/1iMRXkkrmFUdnawM7X2d1E (tablero, lista, arrastrar, celular). Se entrega en 3 changes: `crm-tablero-tarjetas` (este, EN PROD), `crm-mover-tarjetas` (arrastrar con confirmación y los datos de cada paso) y `crm-lista-retoque`.
- **`/crm` abre en el Tablero** (`FiltrosCartera.modo`, por defecto `'tablero'`). Se ve la Lista con `modo=lista`, en Cerrados o con una `etapa` puesta (`mostrarLista`). La **Lista quedó igual** (grupos, "Lo que está trabado", Seleccionar). Las pruebas viejas de la Lista arrancan con `?modo=lista`.
- **Reglas en `lib/crm/cartera-tablero.ts`:** columnas = etapas abiertas de la vista que son del embudo; en cada columna lo urgente primero con los MISMOS predicados de `agrupar` (exportados), después el orden elegido; trabados +30 días plegados (filtro nuevo `trabado=viejo`). Números de arriba por vista; un número cuya fuente falló dice "No se pudo contar", nunca 0; lo vencido no cuenta trabados.
- **"En qué llamada va" NO está en la tarjeta:** leído del título de la tarea mentía ("4 de 3"). Vuelve cuando el servidor cuente la racha con `estadoCadencia`.
- **Rendimiento:** el tablero y los números se calculan con `useMemo` por clave (datos+filtros); la paginación de cada columna se reinicia solo con los filtros (el refresco de 5 min no pliega nada).
- **Reintentar un deploy de producción:** un commit VACÍO no sirve con `gh pr merge --rebase` (GitHub lo descarta y main no cambia: pasó con el PR #111). Hace falta un cambio real, aunque sea una línea de documentación.
- **Riesgo anotado para `crm-mover-tarjetas`:** la tarjeta entera es un `<Link>`; arrastrar necesita distinguir clic de arrastre.

## CRM — Mover tarjetas del tablero (PR #113)

- **Arrastrar** (asa a la izquierda de "Mover", solo mouse) o **"Mover"** (menú; teclado y celular) abre `MoverTarjeta`. En la ventana solo los pasos simples: coordinar (si el proceso pasa `faltaParaCoordinar`, que usa `validarDatosCliente` y las reglas de `POST /api/deals`; clase gratuita / sin persona → formulario), No realizada, Entregada (si hay tasación) y Descartar. Visita, reagendar y seguimiento LLEVAN al proceso (tienen su formulario y su tarea). Para atrás / salteando: no.
- **`POST /api/deals/[id]/advance` cambió:** (1) acceso con `puedeCerrarProceso` (403 a un asesor ajeno y al rol viejo `agent`); (2) `desde` (EtapaCRM) → 409 `YA_CAMBIO_DE_ETAPA` si el proceso ya no está ahí; (3) `nota` se AGREGA a las notas. **`notes` las REEMPLAZA** (lo usa la página del proceso con el texto entero): desde el tablero nunca se manda `notes`.
- "Deshacer" tras descartar usa `undo-lost` y saca la nota "Descartado desde el tablero: …" si es lo último de las notas.
- **QA:** coordinar con datos completos NO se prueba en la vista previa: manda el email "Tasación agendada" a personas reales. Los `[TEST]` van sin email (cae en "Falta el email", que es otro caso a probar).
- Radix: abrir un Dialog desde `onSelect` de un DropdownMenu pelea por el foco → `setTimeout(0)` + `onCloseAutoFocus` con `preventDefault`. dnd-kit: el asa sin `attributes` (role/tabIndex) si es solo de mouse, o `aria-hidden` sobre un elemento enfocado da advertencia.

## Navegador de Claude y usuario de pruebas (2026-09-10)

- **El protocolo de las seis etapas está ARRIBA de todo en este archivo**; la versión narrativa en `docs/proceso-de-desarrollo.md`. Se aplica a todo pedido, por chico que sea.
- **QA de UI = navegador de Claude**, no el perfil default de `chrome-devtools-mcp` (ese lo abre la primera sesión y las demás fallan con "The browser is already running"; pasó el 2026-09-10 con sesiones paralelas). Es un Chrome aparte con perfil `~/.cache/claude-browser` y `--remote-debugging-port=9222`: `scripts/navegador-claude.sh abrir|cerrar|estado`. La herramienta se conecta con `--browserUrl http://127.0.0.1:9222`. **Se abre para el QA y se cierra cuando el desarrollo ya está desplegado**; no queda abierto de forma permanente.
- **Usuario "Claude · pruebas"** (rol `admin`, activo) creado el 2026-09-10 con `scripts/crear-usuario-claude-qa.ts` (idempotente); sus datos de acceso están en `.env.local`, fuera de git. Todo lo que Claude hace en la plataforma queda a nombre de ese usuario.
- **Entrar al navegador de Claude (verificado 2026-09-10):** `node --env-file=.env.local --import tsx scripts/navegador-claude-login.ts`. Canjea un magic link en el servidor (`verifyOtp` con `hashed_token`) y escribe la sesión en las cookies del navegador por CDP con el formato de `@supabase/ssr`; antes **borra las cookies previas** (el dueño se había logueado a mano en esa ventana y el QA habría corrido con SU usuario, no con el de pruebas). Termina verificando que `/inicio` no rebote a `/login` y que la cookie sea de `claude.qa@inmodf.com.ar`. **Lo que NO anda y por qué:** el flujo normal del magic link redirige a `http://localhost:3000` (Site URL del proyecto; inmodf.com.ar no está en las redirecciones permitidas de Supabase Auth), y `/login#access_token=…` no sirve porque la pantalla crea el cliente de Supabase recién al enviar el formulario. Tipear la contraseña desde un script lo bloquea el clasificador de permisos.
- **Push, PR y merge a `main` los hace Claude, nunca el dueño.** En la Mac hay DOS cuentas de GitHub en `gh`: `Sujupar97` (sin permisos) y `sujupar` (admin del repo). Si `gh api user -q .login` devuelve `Sujupar97`, correr `gh auth switch --user sujupar` (así se resolvió el 2026-09-10 el "must be a collaborator" de `gh pr create`). Las ramas sin PR NO se publican en Netlify (404 verificado): siempre abrir el PR para tener la vista previa.
- **Dónde se prueba:** en la vista previa de Netlify del PR, `https://deploy-preview-<N>--inmobiliariadiegoferreyra.netlify.app` (verificado: el bot de Netlify la publica en cada PR). No en localhost (Turbopack roto por la tilde) ni en producción salvo el humo post-deploy. **OJO:** la vista previa usa el MISMO Supabase de producción — no hay staging. Marcar `[TEST` lo que se cree y usar los modos de prueba de WhatsApp/email.

### A/B de `/tasacion-directa`: "siempre me abre la B" NO es un bug del reparto (2026-09-19)

- **Symptom:** el dueño abre `inmobiliariadiegoferreyra.com/tasacion-directa` y ve SIEMPRE la variante B; concluye que todo el tráfico va a la B.
- **Root cause (del síntoma):** hasta el 2026-09-19 el reparto era por VISITANTE: el middleware dejaba un número 0–999 en la cookie `df_lp_roll` por 90 días y la página decidía con `roll*100 < split_b`. Quien había sacado un número < 500 veía la B cada vez que entraba desde ese navegador. Repartía bien (verificado: 30 `curl` sin cookies → corte exacto en 500), pero para el dueño "no funcionaba".
- **DECISIÓN DEL DUEÑO (2026-09-19, reafirmada tras escuchar el reparo): el reparto es POR CLIC**, como el split test de GoHighLevel. Cada apertura se sortea de nuevo: `variantePorClic()` en `lib/funnel/ab-test.ts`, llamada desde `page.tsx`. Ya no hay cookie ni participa el middleware. **No volver al reparto por visitante sin que él lo pida.** Lo que se cede, medido ese día: el 17,6% de las personas entra más de una vez (20% de las visitas son re-visitas) y puede ver las dos versiones; un registro se anota a la versión donde se llenó el formulario. La medición sigue siendo honesta POR PÁGINA SERVIDA porque `landingVariant` viaja fijo en cada landing (submit y `LandingVisitTracker`), no sale de ninguna cookie.
- **TRAMPA del reparto por clic — la caché:** el sorteo ocurre en el servidor en cada pedido. Si la página se cacheara (Next o la CDN de Netlify), TODOS verían la variante del primer pedido y el test quedaría 100/0 **sin ningún error**. Antes lo evitaba de rebote la lectura de `cookies()`; ahora lo garantiza `export const dynamic = 'force-dynamic'` en `page.tsx` — NO sacarlo. `getExperiment` puede cachear la CONFIG, nunca la variante.
- **Cómo verificar el reparto sin opinar:** N `curl` CON el mismo tarro de cookies (`-b jar -c jar`, o sea "la misma persona") leyendo el `landingVariant` del HTML → tienen que salir las dos variantes cerca del porcentaje del panel; y `curl -I` → `cache-control: private, no-cache, no-store` y ningún `set-cookie: df_lp_roll`. Para ver una variante puntual: `?lp=A` / `?lp=B` (OJO: esa visita se registra con esa variante). Datos reales: `landing_page_visits.landing_variant` por día, filtrando `is_bot`.
- **El bug REAL que había detrás de "no convierte":** en `TasacionNetaClient.tsx` el botón verde (`Cta`) estaba declarado DENTRO del render. El primer gesto llama a `prime` → cambia estado → re-render → `Cta` es un tipo NUEVO → React desmonta y remonta el botón en pleno toque → el clic se pierde. En compu el hover precarga antes y anda; **en celular los dos botones pedían DOS toques**. Del 15 al 19/9: 59 visitas a la B (86% celular), 0 registros reales. Fix: `Cta` a nivel de módulo, como en la A. Test: `TasacionNetaClient.test.tsx` (nodo del DOM idéntico tras `mouseEnter` + abre al primer clic).
- **Regla general:** NUNCA declarar un componente dentro de otro (`const X = () => <…/>` adentro del render). Cualquier cambio de estado del padre lo remonta: se pierde foco, clics en curso y estado interno. Si necesita datos del padre, van por props.
- **Detection:** `click` del MCP y el mouse NO lo reproducen (el hover precarga). Hay que mandar un toque táctil real por CDP (`Emulation.setTouchEmulationEnabled` + `Input.dispatchTouchEvent` touchStart/touchEnd) y mirar si aparece `[role="dialog"]` al PRIMER toque. Bloquear `*/api/*` y `*facebook*` con `Network.setBlockedURLs` para no registrar visitas ni eventos del Píxel durante el QA.
- **Caída de tráfico del 16/9 (no es de la plataforma):** con el mismo gasto (~$12.500/día) Meta pasó de 55–100 clics/día a 27–47 y de ~20 visitas a la página a 3–12. `meta_ads_daily` y `landing_page_visits` coinciden → la medición está bien; es entrega de Meta (mirar en Ads Manager qué cambió el 14–16/9; el 14/9 hubo una tormenta de robots: 201 marcados + ~230 visitas "humanas" anómalas).

### Mapa de calor: el dato se guardaba y ninguna pantalla lo pedía (landing B, 2026-09-19)

- **Symptom:** la landing B registraba su calor como `tasacion-neta` desde el 15/9 (59 sesiones, 50 clics) y no había forma de verlo. Nada fallaba.
- **Root cause:** la lista de "páginas con calor" estaba copiada a mano en CUATRO archivos (API de lectura, página del visor, panel resumen, API de métricas) y en ninguno figuraba la B. La escritura (`POST /api/track/heatmap`) acepta cualquier `page`. Otra vez "se cambió el productor y se olvidó el consumidor".
- **Fix:** catálogo ÚNICO en `lib/funnel/heatmap-pages.ts` (página, embudo, variante, secciones, `heatmapPreviewSrc`). Lo leen los cuatro. `heatmap-pages.test.ts` lo compara contra el CÓDIGO de las landings: recorre `app/(funnels)` entera buscando `<FunnelHeatmapTracker page=…>` y exige que cada nombre y cada `data-hm` (en orden, sin contar comentarios) estén en el catálogo. **Al agregar una landing o una sección, esa prueba se pone roja: se arregla sumándola al catálogo, no aflojando la prueba.**
- **Dónde se ve:** Embudos → detalle de Tasación → tabla de calor con selector Versión A / Versión B (`HeatmapPanel`, nunca suma una con la otra), y el visor `/embudos/heatmap/tasacion` | `/embudos/heatmap/tasacion-neta` con interruptor. El visor arma el iframe con `hm_preview=1` (no registra visita, calor, video ni Píxel — verificado con la red) y `lp=A|B` (el A/B reparte por clic: sin forzar, saldría una versión al azar bajo el calor de la otra).
- **Tres defectos VIEJOS de la medición que el selector A/B dejó a la vista** (los encontró la revisión adversarial; los tres hacían engañosa la comparación):
  1. **Clics multiplicados por etapa (SQL).** `heatmap_section_stats` agrupaba las secciones por etapa pero contaba los clics SIN etapa, y el join tampoco la miraba → cada fila de etapa de los "registrados" repetía el total. Las pantallas suman filas: la A mostraba **720 clics contra 390 reales**; la B daba bien solo porque todos sus registrados estaban en una etapa. Migración `20260919000003_heatmap_clics_por_etapa.sql` (clics con etapa + `IS NOT DISTINCT FROM`, porque la etapa de los anónimos es NULL). Aplicada y verificada con `scripts/apply-heatmap-clics-por-etapa-pg.ts`: las tres páginas coinciden exacto con `heatmap_clicks`. **Regla general:** si una consulta agrupa por una columna y le pega un agregado calculado SIN esa columna, y después alguien SUMA las filas, el agregado sale multiplicado.
  2. **"Sección vista" imposible para secciones altas (tracker).** La regla era `intersectionRatio >= 0.5`; una sección más alta que dos pantallas nunca muestra su mitad. "Testimonios" (2.110 px en celular) daba 0 de 829 en la A y 0 de 50 en la B, con clics adentro y con el botón de MÁS ABAJO mostrando llegada. Ahora: media sección **o** media pantalla (`lib/funnel/heatmap-visibility.ts`, 6 pruebas) y umbrales cada 5% (con `[0, 0.5, 1]` el navegador no avisaba a mitad de una sección alta). **Las sesiones anteriores al 19/9 quedaron medidas con la regla vieja.**
  3. **Sección dentro de sección (landing B).** `data-hm="hero"` estaba en el `<section>` y envolvía a `video`, `qualifier` y `cta-1`. El bloque medía 1.133 px en celular → el "hero" de la B parecía perder 18 puntos más que el de la A, y la caída hero → video del panel no significaba nada. Ahora envuelve solo título y texto (537 px), en un `<div>` sin clases: maquetación verificada IDÉNTICA contra producción en 390 y 1440 px. En la B esa fila se llama "Título y texto" (`sectionLabel(section, page)`), porque ahí el video es otra sección.
  - Y uno del visor: los clics SIN sección (los del formulario, que se abre por fuera de toda `data-hm`) caen todos en una celda central "fantasma" (116 clics en la A contra 7 de la celda real más caliente). El overlay no la dibuja pero calculaba la intensidad contra ella → ninguna mancha pasaba de naranja pálido. El visor ahora la descarta.
- **Cómo probar el tracker SIN escribir en la base** (la vista previa usa el Supabase de producción): `Page.addScriptToEvaluateOnNewDocument` que reemplaza `fetch` y `navigator.sendBeacon`, guarda el body en `window.__capturados` y devuelve un OK falso; emular celular, `Page.bringToFront` (en segundo plano el IntersectionObserver no dispara), recorrer la página de a ~280 px y disparar `pagehide`. Así se vio "Testimonios: NO vista" en producción y "vista" en la vista previa.
- **Pendientes que dejó esa revisión:** (a), (b) y (c) se hicieron el mismo día (sección siguiente). Queda (d): `pageHeatGrid` viaja en `/api/funnels/metrics` y nadie lo consume (peso muerto, sin riesgo).

### Video de A y B mezclado, formulario vivo dentro del visor, y el tope de 1000 filas (2026-09-19, PR #22)

- **Video — Symptom:** Embudos mostraba UN solo bloque "Video del hero" para tasación, con la retención de las dos landings mezclada. **Root cause:** A y B usaban el mismo `trackKey="hero-tasacion"` para dos videos distintos (196 s y 711 s): la B se armó copiando la A. La tabla es `unique (anon_id, video_key)` y Embudos arma un bloque por clave. **Fix:** la B usa `hero-tasacion-neta`; catálogo único `lib/funnel/video-keys.ts` (nombre + orden, A antes que B). Su prueba recorre `app/(funnels)` y falla si dos landings comparten `trackKey` o si una clave no está en el catálogo. **Al copiar una landing para hacer otra versión, cambiarle el `trackKey` y el `page` del `FunnelHeatmapTracker`: son la identidad de sus métricas.**
- **Lo ya mezclado se separó por la DURACIÓN del video**, no adivinando: migración `20260919000004_video_key_landing_b.sql` (`duration_s > 400`, acotada a `first_at < 2026-09-21`), aplicada con `scripts/apply-video-key-landing-b-pg.ts` DENTRO de una transacción (si la verificación no cuadra hace ROLLBACK). 90 filas antes y después; 9 pasaron a la B. Límites conocidos, escritos en la migración: `duration_s` guarda la ÚLTIMA duración reportada (no la máxima), así que 1 de las 9 es en realidad una vista de la A de julio pisada por la B (un contacto registrado: alguien del equipo probando); y una fila escrita con la clave vieja entre la migración y el deploy queda trabada bajo la A por el UNIQUE — se detecta con `select count(*) from video_view_state where video_key='hero-tasacion' and duration_s > 400` (tiene que dar 0).
- **Formulario en el visor — Symptom:** el visor del mapa de calor embebe la landing REAL con `?hm_preview=1`. Eso apagaba visita, calor, video y Píxel, pero el formulario seguía vivo: llenarlo "para probar" creaba un lead real + aviso al equipo + conversión a Meta + un registro en el A/B. **Fix (dos barreras):** `FunnelLeadForm` corta al inicio de `handleSubmit` con un mensaje; `POST /api/funnel/submit` rechaza con 400 si `eventSourceUrl` o el `Referer` son del visor, ANTES de la reserva, y **registra el rechazo** (`motivo: 'visor_mapa_calor'`) como exige esa ruta desde el 14/8. El visor tiene el enlace "Abrir la landing real ↗" (`heatmapRealHref`, sin `hm_preview`).
  - **Es la única excepción a "un metadato de tracking jamás voltea una conversión"** (`submit-schema.ts`). El único falso positivo posible es que alguien comparta o ponga en un anuncio la dirección del iframe (clic derecho → "abrir marco en pestaña nueva" CONSERVA `hm_preview=1`). Por eso el rechazo se registra con los datos de contacto: ese lead se ve en `funnel_submit_rejections` y se recupera a mano. **Nunca usar una dirección con `hm_preview=1` fuera del visor.**
  - `isHeatmapPreview()` (navegador) ahora delega en `esVistaPreviaDelMapa(url)` (pura, parsea la URL): antes era una regex suelta que también saltaba con `?hm_preview=11` o `?next=/y?hm_preview=1`.
  - **Cómo se probó sin crear leads:** en el navegador, `Network.setBlockedURLs(['*/api/funnel/submit*'])` durante todo el QA (dentro del visor: 0 pedidos; visita normal: 1 pedido, frenado por el bloqueo). Contra el servidor: un envío SIN email ni teléfono, que rebota igual más adelante — si responde el mensaje del mapa de calor, la barrera actuó primero.
- **Tope de 1000 filas de PostgREST — Symptom (medido, no supuesto):** con un rango de 90 días `funnel_video_heatmap` devolvía 1000 de 1300 filas, status 206, sin error; las que se caían eran TODAS las del video de la B → "Vistas: 9" con la curva de retención plana en 0 %. A 30 días quedaba margen para 3 combinaciones (video, segmento, etapa) más. **Root cause:** `safeRpc` hacía una sola llamada sin orden ni paginación y filtraba en JavaScript. **Fix:** `lib/supabase/rpc-paginado.ts` (páginas de 1000, orden OBLIGATORIO por las columnas que identifican la fila, techo de páginas que avisa `truncado`). Lo usan las 8 RPC de `/api/funnels/metrics` y las 3 de `/api/funnels/heatmap`. **Regla general:** toda RPC o `select` que pueda pasar de 1000 filas se pagina CON orden; sin orden fijo, paginar repite o saltea filas.
- **De paso:** `FunnelLeadModal.test.tsx` estaba ROTO en `main` (esperaba textos que el formulario ya no tiene y no esperaba el envío asíncrono). Nadie lo corría. Y las pruebas del formulario no pueden afirmar "no envió" con un `setTimeout`: el envío carga `libphonenumber` de forma asíncrona. Lo firme es que nunca aparezca "Enviando...", que se pone de forma sincrónica.
- **Dato para leer el video con cuidado (no se tocó):** 37 de 81 "vistas" de la A y 4 de 9 de la B son filas con `watch_seconds=1`, `play_intents=0`, `playback_started=false`: inflan "Vistas" y bajan la profundidad media en las dos versiones por igual.

### Lista del CRM: dirección provisoria y color de etapa (crm-lista-retoque, 2026-12-01)

- **La "dirección" de ~360 de ~500 procesos abiertos NO es una dirección:** el embudo guarda "Solicitud de tasación — {nombre}" / "Clase Gratuita — {nombre}" y la importación de GHL "[Importado GHL] {nombre}" (`property_address` es NOT NULL). `lib/crm/direccion-real.ts` (`direccionReal`) los vacía para MOSTRAR y para BUSCAR; el dato guardado no se toca. Cualquier pantalla nueva que muestre `direccion` de un proceso tiene que pasar por ahí.
- **El color de cada etapa vive en `lib/crm/color-etapa.ts`**: lo usan la rayita de la columna del tablero y el punto de la fila. No duplicarlo.
- **"Entró"** (`cuandoEntro` en `formato-fecha.ts`) es el mismo texto en la lista y en la tarjeta.

---

## Video de bienvenida de tasación (`/t/<código>`) — en producción 2026-12-01

Change OpenSpec `tasacion-video-bienvenida` (PR #103). El primer WhatsApp a quien pide una tasación lleva un enlace PERSONAL a `inmodf.com.ar/t/<código>`, con el video de Diego, medido por persona (`video_bienvenida_enlaces` + `video_view_state` con `anon_id = bv:<código>`). Panel en `/metrics`; marca en la cartera del CRM.

- **Plantilla elegida por el dueño: `tasacion_video_ahorro_v1`, que Meta aprobó como MARKETING** (por "ahorrar miles de dólares"). Se decidió usarla igual, con este respaldo: si Meta la frena (131049/131050, llega por el webhook de estados), a esa persona le sale sola `tasacion_llamada_v1` (`lib/video-bienvenida/respaldo.ts`). Se activa con `WHATSAPP_TEMPLATE_TASACION` en Netlify; sin la variable no sale nada con video. **Revisar a la semana** cuántos envíos frenó Meta: si son muchos, pasar a `tasacion_video_sobria_v1` (UTILITY). `scripts/create-whatsapp-template-tasacion-video.ts` sin flags muestra el estado (su "recomendación" solo mira UTILITY: ignorarla mientras la decisión sea la de marketing).
- **Los textos de la página** viven en `lib/video-bienvenida/contenido.ts` (titular, valor, referencias, CTA a Instagram). Las referencias son los testimonios REALES de `funnel_testimonials`; no inventar otros.
- **El video arranca solo SIN sonido** (`autoplaySilenciado` en `FunnelClickToPlayVideo`): los celulares solo permiten autoplay mudo. Lo mudo NO se mide; al tocar "Tocá para escucharlo" vuelve a 0 con sonido y recién ahí cuenta como reproducción. "Qué pasa ahora" aparece a los 30 s reproducidos (mudos incluidos).
- **Probar un envío real:** `scripts/probar-bienvenida-envio.ts enviar <plantilla> <tel E.164 sin +>` (con `--require ./scripts/precarga-server-only.cjs`); `… borrar` limpia el contacto `[TEST]`.
- **Gotcha de deploy:** el merge con `gh pr merge --merge` queda a nombre de `sujupar <…noreply…>` y Netlify NO lo despliega. Fusionar con `--rebase`/`--squash` o empujar después un commit de `Sujupar <redstyle50@gmail.com>`.

---

## Limpieza del CRM (`/crm/limpieza`, 2026-12-03)

Procesos quietos hace más de 30 días, por causa (GHL, copias, frenados). Solo dueño y admin. Spec:
`openspec/specs/crm-limpieza`. Reglas puras en `lib/crm/limpieza.ts`; todo se aplica y se deshace
por tanda con dos funciones de base (`crm_limpieza_aplicar` / `crm_limpieza_deshacer`).

- **No cuenta como pérdida del mes:** restaura `lost_at` después del trigger. Un descarte normal sí cuenta.
- **No pasa por Mailchimp** (hoy apagado): cerrar una copia sacaría de la secuencia a alguien con otro proceso vivo.
- `undo-lost` de la ficha responde 409 sobre estos descartes: se deshacen desde Limpieza (reabre tareas y saca la nota).
- **`deals.visited_at` no prueba un contacto:** la importación de GHL lo trajo en casi todos los seguimientos.
