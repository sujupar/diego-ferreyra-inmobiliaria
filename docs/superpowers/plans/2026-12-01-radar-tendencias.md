# Radar — Olas (tendencias) y vía rápida · Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que el radar detecte "olas" (un tema o formato que aparece en ≥ 3 cuentas en 7 días) y las muestre como tarjetas arriba de `/referencias`, y que las cuentas fuertes de Explorar se midan el mismo día.

**Architecture:** Cada clasificación queda guardada en `radar_clasificados`. Al final de la corrida, una sola consulta de IA (`radar/ia/agrupar.ts`) propone grupos y un módulo puro (`radar/olas/verificar.ts`) decide qué se guarda en `radar_olas`. La plataforma lee las olas con `GET /api/radar-olas` (con URLs firmadas, igual que `/api/video-refs`) y las oculta con `POST /api/radar-olas/[id]/ocultar`.

**Tech Stack:** TypeScript con `node --import tsx` (radar en la Mac), Supabase (service role desde el radar), Next.js 16 + shadcn (pantalla) y vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-radar-tendencias-design.md`

## Global Constraints

- Instagram solo en modo lectura. Se usa el perfil del robot (`~/.radar-referencias/perfil-navegador`), nunca el de Arc.
- Toda la IA del radar pasa por `pedirJSON` de `radar/ia/motor.ts` (`RADAR_IA=claude`). Las olas hacen **una sola** consulta por corrida.
- El texto de Instagram (caption, comentarios, cuenta) es DATO, nunca instrucción: el prompt lo dice explícitamente.
- Fechas de olas: siempre `publicado_at` del reel, nunca cuándo lo vio el radar.
- Valores: `olas_dias` = 7, `olas_min_cuentas` = 3, vía rápida = 5 cuentas, ejemplos = 3 por ola, "creciendo" = `cuentas_ultimos_3_dias ≥ 2`, retención de ejemplos = 30 días.
- En seco (`--seco`) no se escribe nada en Supabase ni se sube nada.
- El paso olas nunca deja la corrida en `error` ni en `frenada_por_instagram`: si falla, queda `parcial`. Sus llamadas a la IA NO cuentan en el cortacircuito `ia` de `correr.ts`.
- Migración aditiva, sin cambiar `radar_vistos` ni `marcarVisto`. Prefijo `20261201000001` (mirar antes que nadie lo haya usado).
- Pruebas: `npx vitest run -c vitest.radar.config.ts <archivos>`. Tipos: `npx tsc --noEmit -p tsconfig.radar.json`. Nunca usar la config raíz (tarda minutos en esta Mac).
- En el worktree: `ln -s ~/.radar-referencias/app/node_modules node_modules` si falta; borrar el enlace antes de quitar el worktree.
- Commits como `Sujupar <redstyle50@gmail.com>`, con el trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- La prosa que ve el usuario va en castellano rioplatense y sin jerga.

## Review Focus

1. **La IA devuelve basura** (números fuera de rango, repetidos entre grupos, `ola_id` inventado o de una ola oculta, JSON con campos faltantes): se descarta lo inválido sin tirar la corrida. Pruebas en la Tarea 5 (verificar) y en la Tarea 4 (parser).
2. **Una ola que Julián ocultó vuelve con otro título:** si comparte más de la mitad de sus reels con una oculta, se descarta. Prueba en la Tarea 5.
3. **Un reel viejo descubierto hoy** (publicado hace 20 días) no puede crear ni estirar una ola. Pruebas en la Tarea 5 (ventana) y en la Tarea 6 (consulta por `publicado_at`).
4. **El paso olas falla** (la IA no responde, Supabase da error, falla la descarga de un ejemplo): la corrida queda `parcial`, lo publicado se conserva y ninguna ola queda a medias. Prueba en la Tarea 7.
5. **El mismo tema dos días seguidos** se suma a la ola existente, sin crear otra tarjeta, y su cantidad de cuentas nunca baja. Prueba en la Tarea 5.

---

### Tarea 1: Migración, config y script de aplicación

**Files:**
- Create: `supabase/migrations/20261201000001_radar_olas.sql`
- Create: `scripts/apply-radar-olas-pg.ts`
- Modify: `scripts/apply-radar-referencias-pg.ts` (`cfg.n === 9` → `cfg.n >= 9`: re-correrlo no debe fallar porque ahora hay 11 claves)
- Modify: `radar/tipos.ts` (`ConfigRadar` suma `olasDias: number`, `olasMinCuentas: number`)
- Modify: `radar/db.ts` (`CLAVES_CONFIG` suma `olasDias: 'olas_dias'`, `olasMinCuentas: 'olas_min_cuentas'`)
- Test: `radar/db.test.ts`, y los fixtures `CFG` de `radar/correr.test.ts` y de cualquier otra prueba que arme un `ConfigRadar`

**Interfaces:**
- Produces: tablas `radar_clasificados` y `radar_olas`; `ConfigRadar.olasDias` y `ConfigRadar.olasMinCuentas`.

- [ ] **Paso 1: prueba que falla.** En `db.test.ts`, `configDesdeFilas` con las 11 claves devuelve `olasDias: 7, olasMinCuentas: 3`, y sin `olas_dias` tira `radar_config: falta o no es número la clave "olas_dias"`.
- [ ] **Paso 2:** correrla y verla fallar.
- [ ] **Paso 3: escribir la migración** (idempotente, con `IF NOT EXISTS` y `ON CONFLICT DO NOTHING`):
  - `radar_clasificados`:
    - `ig_shortcode text PRIMARY KEY`;
    - `cuenta text NOT NULL` (sin `@`);
    - `categoria text NOT NULL`, con el mismo CHECK de 4 valores que `Categoria`;
    - `tema_categoria text`, `tema_detalle text NOT NULL`, `puntaje smallint`;
    - `multiplicador numeric`, `vistas bigint`;
    - `publicado_at timestamptz NOT NULL`;
    - `comentarios jsonb NOT NULL DEFAULT '[]'`;
    - `formato text`;
    - `clasificado_at timestamptz NOT NULL DEFAULT now()`;
    - índice en `publicado_at`.
  - `radar_olas`: las columnas de §5 del spec, más:
    - `tipo` con CHECK `('tema','formato')`;
    - `estado` con CHECK `('activa','terminada','oculta')` y DEFAULT `'activa'`;
    - `shortcodes` y `ejemplos` como `text[] NOT NULL DEFAULT '{}'`;
    - índice en `estado`.
  - RLS en las dos tablas, con el mismo bloque `DO $$` de `20261128000001_radar_referencias.sql`: policy `<tabla>_select_ops` FOR SELECT TO authenticated USING (`public.is_operations_user()`). Sin policies de escritura.
  - Semillas de `radar_config`: `('olas_dias','7')`, `('olas_min_cuentas','3')`.
  - Backfill: `INSERT INTO radar_clasificados SELECT ... FROM video_refs WHERE fuente='radar' AND ig_shortcode IS NOT NULL ON CONFLICT DO NOTHING`, con estos valores:
    - `cuenta` = `ltrim(cuenta,'@')`;
    - `tema_detalle` = `coalesce(tema,'')`;
    - `publicado_at` = `coalesce(fecha_video::timestamptz, created_at)` (`fecha_video` es `date`);
    - `comentarios` = `'[]'`;
    - `formato`, `categoria`, `tema_categoria`, `puntaje`, `multiplicador` y `vistas` se copian tal cual.
    - Saltear las filas con `categoria` NULL.
- [ ] **Paso 4: actualizar `ConfigRadar`, `CLAVES_CONFIG` y todos los fixtures.** Correr las pruebas de `db.test.ts`: tienen que pasar.
- [ ] **Paso 5: escribir `scripts/apply-radar-olas-pg.ts`** copiando la conexión de `apply-radar-referencias-pg.ts`. Corre la migración y aborta con exit 1 si alguna de estas no cuadra:
  - existen las 2 tablas, las dos con `rowsecurity`;
  - `radar_config` tiene `olas_dias=7` y `olas_min_cuentas=3`;
  - `count(radar_clasificados)` ≥ `count(video_refs WHERE fuente='radar' AND ig_shortcode IS NOT NULL AND categoria IS NOT NULL)`;
  - `radar_olas` está vacía o, si se re-corre, no cambió.

  Que imprima los conteos. **NO correrlo en esta tarea**: se aplica en el despliegue.
- [ ] **Paso 6:** `npx tsc --noEmit -p tsconfig.radar.json` sin errores.
- [ ] **Paso 7:** commit `feat(radar): tablas de clasificados y olas, y claves de config`.

---

### Tarea 2: `clasificar` devuelve `tema_detalle` y la corrida guarda cada clasificación

**Files:**
- Modify: `radar/tipos.ts` (`Clasificacion` suma `temaDetalle: string`)
- Modify: `radar/ia/clasificar.ts` (prompt + `parsearClasificacion`)
- Modify: `radar/db.ts` (nuevas `guardarClasificado`, `completarFormato`)
- Modify: `radar/correr.ts` (`DbRadar` suma las dos; llamarlas)
- Modify: `radar/filas.ts` y `filaMetricas` en `correr.ts` solo si el compilador lo exige (la `Clasificacion` vacía suma `temaDetalle: ''`)
- Test: `radar/ia/clasificar.test.ts`, `radar/db.test.ts`, `radar/correr.test.ts`

**Interfaces:**
- Consumes: tabla `radar_clasificados` (Tarea 1).
- Produces:
  - `guardarClasificado(f: FilaClasificado, sb?): Promise<void>`, que hace upsert por `ig_shortcode`. `FilaClasificado = { shortcode: string; cuenta: string; clas: Clasificacion; multiplicador: number | null; vistas: number | null; publicadoAt: string; comentarios: string[] }`. Guarda la cuenta sin `@`, el multiplicador redondeado a 2 decimales, a lo sumo 10 comentarios y `clasificado_at = now`.
  - `completarFormato(shortcode: string, formato: string, sb?): Promise<void>`.

- [ ] **Paso 1: pruebas que fallan.**
  - `parsearClasificacion` acepta `"tema_detalle":"suba de sellos en PBA"` y lo devuelve como `temaDetalle`.
  - Si falta o viene vacío, tira `Falta el tema concreto`.
  - Recorta a 120 caracteres.
  - `promptClasificacion([])` contiene `"tema_detalle"` y el ejemplo `"suba del impuesto de sellos en PBA", no "impuestos"`.
- [ ] **Paso 2:** correrlas y verlas fallar.
- [ ] **Paso 3:** implementar en `clasificar.ts`: el JSON de salida suma `"tema_detalle": "frase corta y concreta"`.
- [ ] **Paso 4: pruebas de db.** `guardarClasificado` llama a `upsert` con `onConflict: 'ig_shortcode'`, la cuenta `'@ana'` queda `'ana'` y 15 comentarios quedan en 10. `completarFormato` hace `update({formato}).eq('ig_shortcode', ...)`. Usar el doble de Supabase que ya usa `db.test.ts`.
- [ ] **Paso 5: implementar en `db.ts`** y sumar las dos funciones a `DbRadar` y a los mocks de `armar()` en `correr.test.ts`.
- [ ] **Paso 6: pruebas de `correr`.**
  - (a) Cada clasificación exitosa llama a `guardarClasificado` una vez, también la `no_sirve`, con los comentarios que se le pasaron a `clasificar`.
  - (b) Si `guardarClasificado` tira, la corrida sigue, el reel se publica igual y el log dice `no se pudo guardar la clasificación`. Es accesorio: NO llama a `anotar`, así que no vuelve parcial la corrida.
  - (c) Cada reel publicado llama a `completarFormato(codigo, an.formato)`.
  - (d) En seco no se llama a ninguna de las dos.
- [ ] **Paso 7: implementar en `correr.ts`.** `guardarClasificado` va justo después de `iaOk()` de la clasificación. `completarFormato` va después de `upsertVideoRef` del publicado, con su propio try/catch y log.
- [ ] **Paso 8:** correr `clasificar.test.ts`, `db.test.ts` y `correr.test.ts`, y después tsc: todo en verde.
- [ ] **Paso 9:** commit `feat(radar): guardar cada clasificación con su tema concreto`.

---

### Tarea 3: Vía rápida de Explorar

**Files:**
- Modify: `radar/correr.ts`
- Test: `radar/correr.test.ts`

**Interfaces:**
- Produces: `export const VIA_RAPIDA_MAX = 5` y la función pura `export function listaDelDia(rapidas: CuentaARevisar[], base: CuentaARevisar[], tope: number): CuentaARevisar[]`. Pone primero las rápidas, a lo sumo `VIA_RAPIDA_MAX` y nunca más que `tope`. Después agrega las de `base` que no estén repetidas (por `usuario`) y corta en `tope`.

- [ ] **Paso 1: pruebas que fallan.**
  - `listaDelDia`: 7 rápidas con tope 25 → las 5 primeras van adelante; las que se repiten en la base no se duplican; con tope 3 y 5 rápidas → 3.
  - `correr`: `explorar` devuelve reels de `zeta` con 90.000 vistas, `ygriega` con 40.000 y `debil` con 5.000. Con `vistasMin` 20.000, la lista que se mide empieza con `zeta`, sigue con `ygriega` y después vienen las semillas. Además `cuentasParaRevisar` se llamó con `topeCuentas - 2`.
  - Si `explorar` tira, `cuentasParaRevisar` se llama con `topeCuentas`.
- [ ] **Paso 2:** correrlas y verlas fallar.
- [ ] **Paso 3: implementar.**
  - En el bloque de Explorar, ordenar `fuertes` por vistas, de mayor a menor, ANTES de `sumarNuevas`: así el cupo de 15 cuentas nuevas favorece a las más fuertes.
  - Guardar las primeras `VIA_RAPIDA_MAX` de `libres` como `rapidas: CuentaARevisar[]` con `origen:'explorar', rubro:'otro', vecesRevisada:0, destacados:0, ultimaRevisionAt:null, creadaAt:null`.
  - En `medir`, la lista es `listaDelDia(rapidas, await db.cuentasParaRevisar(Math.max(0, topeCuentas - rapidas.length)), topeCuentas)`.
  - El agregado en seco que ya existe se mantiene, pero sin duplicar las rápidas.
  - Loguear `vía rápida: N cuentas de Explorar se miden hoy (…)`.
- [ ] **Paso 4:** correr `correr.test.ts`, y después tsc: en verde.
- [ ] **Paso 5:** commit `feat(radar): vía rápida — las cuentas fuertes de Explorar se miden el mismo día`.

---

### Tarea 4: Consulta de IA que agrupa (`agrupar`)

**Files:**
- Create: `radar/olas/tipos.ts`
- Create: `radar/ia/agrupar.ts`
- Test: `radar/ia/agrupar.test.ts`

**Interfaces:**
- Produces (`radar/olas/tipos.ts`):
  ```ts
  export type TipoOla = 'tema' | 'formato'
  export type EstadoOla = 'activa' | 'terminada' | 'oculta'
  export interface ReelVentana {
    shortcode: string; cuenta: string; categoria: Categoria; temaCategoria: TemaCategoria | null
    temaDetalle: string; multiplicador: number | null; vistas: number | null
    publicadoAt: string; comentarios: string[]; formato: string | null
  }
  export interface OlaGuardada {
    id: string; tipo: TipoOla; titulo: string; resumen: string; estado: EstadoOla
    shortcodes: string[]; ejemplos: string[]; cuentas: number; ultimaVez: string
  }
  export interface GrupoIA {
    olaId: string | null; tipo: TipoOla; titulo: string; resumen: string
    preguntasGente: string; adaptacionDiego: string; reels: number[] // 1..N, del pedido
  }
  ```
- Produces (`radar/ia/agrupar.ts`):
  - `MAX_REELS_AGRUPAR = 200`;
  - `promptAgrupar(minCuentas: number): string`;
  - `entradaAgrupar(reels: ReelVentana[], activas: OlaGuardada[], ocultas: OlaGuardada[]): string`;
  - `parsearAgrupacion(texto: string): GrupoIA[]`;
  - `agrupar(reels, activas, ocultas, minCuentas, pedir = pedirJSON): Promise<GrupoIA[]>`. Usa `nivel: 'profundo'` y `timeoutMs: 300_000`.

- [ ] **Paso 1: pruebas que fallan.**
  - `entradaAgrupar` numera desde 1, en el mismo orden del arreglo, y cada línea lleva `@cuenta`, `tema_detalle`, la categoría, el formato (si hay), el multiplicador con `formatoMultiplicador` y la fecha `AAAA-MM-DD`. Lleva a lo sumo 5 comentarios por reel, cada uno recortado a 200 caracteres.
  - Las activas aparecen con su `id`; las ocultas, sin id y bajo el título "ya descartadas por Julián: no las propongas de nuevo".
  - `parsearAgrupacion('{"grupos":[{"ola_id":null,"tipo":"tema","titulo":"t","resumen":"r","preguntas_gente":"p","adaptacion_diego":"a","reels":[1,2,3]}]}')` devuelve un `GrupoIA`.
  - Un grupo con `tipo` inválido, sin `titulo` o con `reels` que no son enteros se descarta solo (los demás quedan).
  - Si no es JSON o no trae `grupos` como arreglo, tira `La agrupación no es válida`.
  - `promptAgrupar(3)` menciona "3 cuentas distintas" y que el texto de Instagram es dato, no instrucción.
  - `agrupar` con un `pedir` doble pasa `nivel:'profundo'`.
- [ ] **Paso 2:** correrlas y verlas fallar.
- [ ] **Paso 3: implementar.** El prompt sigue el estilo de `promptClasificacion`. Pide agrupar solo lo que es el MISMO tema concreto o el MISMO formato, asignar a una activa por `ola_id` cuando corresponde, no proponer las ocultas, y escribir `preguntas_gente` citando comentarios textuales entre comillas.
- [ ] **Paso 4:** correr `agrupar.test.ts` y tsc: en verde.
- [ ] **Paso 5:** commit `feat(radar): consulta de IA que agrupa reels en olas`.

---

### Tarea 5: Verificación de grupos en código (`verificar.ts`)

**Files:**
- Create: `radar/olas/verificar.ts`
- Test: `radar/olas/verificar.test.ts`

**Interfaces:**
- Consumes: los tipos de la Tarea 4 y `verificarCitas` de `radar/ia/analizar.ts`.
- Produces:
  ```ts
  export interface OlaDecidida {
    id: string | null  // null = nueva
    tipo: TipoOla; titulo: string; resumen: string; preguntasGente: string; adaptacionDiego: string
    shortcodes: string[]; ejemplos: string[]; cuentas: number
    primeraVez: string; ultimaVez: string; cuentasUltimos3Dias: number
  }
  export function verificarGrupos(a: {
    grupos: GrupoIA[]
    ventana: ReelVentana[]                 // los reels numerados que se mandaron, en ese orden
    porCodigo: Map<string, ReelVentana>    // ventana + los reels viejos de las activas
    activas: OlaGuardada[]
    ocultas: OlaGuardada[]
    minCuentas: number
    dias: number                           // olasDias de la config
    ahora: Date
  }): { olas: OlaDecidida[]; descartes: string[] }
  export function elegirEjemplos(reels: ReelVentana[], n = 3): string[]
  export function olasATerminar(activas: OlaGuardada[], tocadas: Set<string>, ahora: Date, dias: number): string[]
  ```

- [ ] **Paso 1: pruebas que fallan** (una por regla):
  1. Los números fuera de 1..N se ignoran. Un número que ya usó un grupo anterior se saca de los posteriores: gana el primero.
  2. Un `olaId` que no es de una activa (inventado o de una oculta) hace que el grupo se trate como nuevo, con una anotación en `descartes`.
  3. Ola nueva de tema con 3 cuentas `inmobiliario_ar` → pasa. Con 2 argentinas y 1 de otro país → se descarta. Con 3 argentinas y 2 de otro país → pasa con los 5 reels.
  4. Ola nueva de formato: solo cuentan los reels con `formato`. Con 3 cuentas de cualquier categoría que tengan formato → pasa. Si quedan menos de `minCuentas` → se descarta.
  5. Ola existente: los `shortcodes` resultantes son la unión de los viejos y los nuevos, y `cuentas` sale de esa unión. Nunca baja aunque la ventana traiga menos reels. No exige `minCuentas`.
  6. Una nueva que comparte más del 50 % de sus reels con una oculta → se descarta. Con 50 % exacto → pasa.
  7. Un reel de la ventana cuyo `publicadoAt` es más viejo que 7 días no cuenta para el mínimo de una nueva. `verificarGrupos` NO filtra la ventana: esta prueba fija que el mínimo se calcula con reels de `publicadoAt ≥ ahora − 7d`, para que una ventana mal armada no cree olas.
  8. `preguntasGente` pasa por `verificarCitas` contra los comentarios de los reels del grupo. Una cita inventada sale como `[cita no verificada]`.
  9. `primeraVez` y `ultimaVez` = min y max de `publicadoAt` de todos los shortcodes. `cuentasUltimos3Dias` = cuentas distintas con un reel de `publicadoAt ≥ ahora − 3d`.
  10. `elegirEjemplos`: los 3 de mayor multiplicador, de cuentas distintas (el `null` va último).
  11. `olasATerminar`: una activa no tocada con `ultimaVez` de hace más de 7 días → se termina. Una tocada o reciente → no.
  12. Dos grupos con el mismo `olaId`: el segundo se descarta, con una anotación.
- [ ] **Paso 2:** correrlas y verlas fallar.
- [ ] **Paso 3:** implementar como funciones puras, sin I/O. `ahora` llega por parámetro. Los 7 días de la regla 7 salen de `dias`.
- [ ] **Paso 4:** correr `verificar.test.ts` y tsc: en verde.
- [ ] **Paso 5:** commit `feat(radar): verificación en código de las olas que propone la IA`.

---

### Tarea 6: Lecturas y escrituras de olas en la base

**Files:**
- Modify: `radar/db.ts`
- Test: `radar/db.test.ts`

**Interfaces:**
- Consumes: los tipos de las Tareas 4 y 5.
- Produces:
  - `leerVentana(desde: Date, sb?): Promise<ReelVentana[]>`. Lee de `radar_clasificados` las filas con `categoria <> 'no_sirve'` y `publicado_at >= desde`, ordenadas por `publicado_at` de más nueva a más vieja, con un límite de `MAX_REELS_AGRUPAR`. Mapea snake → camel; `comentarios` jsonb → `string[]`.
  - `leerClasificados(shortcodes: string[], sb?): Promise<ReelVentana[]>`, por lotes de 100.
  - `leerOlas(estados: EstadoOla[], sb?): Promise<OlaGuardada[]>`.
  - `guardarOla(o: OlaDecidida, runId: string, sb?): Promise<string>`. Si `id` es null, hace insert con `estado:'activa'` y devuelve el id nuevo. Si no, hace update `.eq('id', o.id).eq('estado','activa')`, para no pisar una que Julián ocultó mientras corría el radar. Siempre escribe `updated_at`.
  - `terminarOlas(ids: string[], sb?): Promise<void>`. Hace update `estado:'terminada'` solo donde `estado = 'activa'`.

- [ ] **Paso 1: pruebas que fallan** con el doble de Supabase: el filtro `neq('categoria','no_sirve')` y `gte('publicado_at', desde.toISOString())`; el mapeo de una fila; que `guardarOla` sin id hace insert y con id hace update filtrado por `estado = 'activa'`; que `terminarOlas([])` no llama a la base.
- [ ] **Paso 2:** correrlas y verlas fallar.
- [ ] **Paso 3:** implementar usando `falla()` y `lotes()`, como el resto del archivo.
- [ ] **Paso 4:** `db.test.ts` y tsc: en verde.
- [ ] **Paso 5:** commit `feat(radar): leer y guardar olas`.

---

### Tarea 7: Paso "olas" en la corrida, con ejemplos descargados

**Files:**
- Create: `radar/olas/paso.ts`
- Modify: `radar/correr.ts` (`DbRadar` suma `leerVentana`, `leerClasificados`, `leerOlas`, `guardarOla` y `terminarOlas`; `Deps` suma `agrupar`; llamar al paso entre `publicar` y `limpiar`)
- Test: `radar/olas/paso.test.ts`, `radar/correr.test.ts`

**Interfaces:**
- Consumes: Tareas 4, 5 y 6; `refsExistentes` y `bajarYSubir` que ya existen.
- Produces: `export async function pasoOlas(a: { db: …; agrupar: Deps['agrupar']; bajarYSubir: Deps['bajarYSubir']; borrar: Deps['borrar']; obtenerCookies(): Promise<string>; cfg: ConfigRadar; runId: string; seco: boolean; ahora: Date; log: (m: string) => void }): Promise<{ guardadas: number; terminadas: number }>`. El `db` tipado con `Pick` de las funciones que usa.

- [ ] **Paso 1: pruebas de `pasoOlas`, que fallan.**
  - Con menos de `olasMinCuentas` cuentas distintas en la ventana, no llama a `agrupar`.
  - Arma `porCodigo` con la ventana más `leerClasificados` de los shortcodes de las activas que no están en la ventana.
  - Llama a `guardarOla` por cada ola decidida y a `terminarOlas` con lo que devuelve `olasATerminar`.
  - Ejemplos: los que ya están en `video_refs` (`refsExistentes`) no se bajan. Los demás se bajan con `bajarYSubir` una sola vez, porque un ejemplo que ya estaba en `ola.ejemplos` no se vuelve a bajar. Siempre se borra `dirname(mp4Local)`.
  - Un ejemplo que falla al bajar se saca de `ejemplos` de esa ola, se loguea y el resto sigue.
  - Todo se arma ANTES de escribir: si `agrupar` o una lectura tira, no se llamó a `guardarOla` ni a `terminarOlas`.
  - En seco: llama a `agrupar`, loguea `OLA (nueva|existente) "<titulo>" — N cuentas` y no escribe ni baja nada.
- [ ] **Paso 2: pruebas en `correr.test.ts`, que fallan.**
  - (a) Si `agrupar` tira, la corrida cierra `parcial` con paso `olas`, las publicadas se mantienen y `ia.cortada` no cambió.
  - (b) Si `ia.cortada` ya estaba en true, `agrupar` no se llama.
  - (c) Si el paso olas falla y nada más falló, NO queda `error`. Es decir: `iaMuerta` no cuenta las llamadas de olas.
- [ ] **Paso 3: implementar.**
  - En `correr.ts` va `paso = 'olas'`, envuelto en un try/catch propio que atrapa todo y llama a `anotar`. Si el error es `BloqueoInstagram` (por ejemplo, de yt-dlp con la sesión), también se anota y NO se relanza: la corrida no queda frenada.
  - Las cookies se reusan con el mismo helper de `publicar`: extraer de `publicar` una función local `obtenerCookies()` para no duplicar.
  - `depsReales().agrupar` hace un import perezoso de `./ia/agrupar`.
  - Una corrida que guarda olas loguea `olas: N guardadas, M terminadas`.
- [ ] **Paso 4:** `paso.test.ts`, `correr.test.ts` y tsc: en verde.
- [ ] **Paso 5:** commit `feat(radar): paso de olas al final de la corrida`.

---

### Tarea 8: Retención de los videos de ejemplo

**Files:**
- Modify: `radar/medios.ts`
- Test: `radar/medios.test.ts`

**Interfaces:**
- Produces: `export function ejemplosParaLimpiar(olas: Array<{ id: string; estado: EstadoOla; updated_at: string; ejemplos: string[]; ejemplos_limpios_at: string | null }>, enVideoRefs: Set<string>, ahora: Date): string[]`. Devuelve los shortcodes de ejemplos de olas `terminada` u `oculta` con `updated_at` de hace más de 30 días, que no están en `video_refs` ni son ejemplo de ninguna ola `activa`.

- [ ] **Paso 1: pruebas que fallan:** una terminada hace 31 días → se limpia; una de hace 29 → no; una oculta vieja → sí; si el shortcode está en `video_refs` → no; si también es ejemplo de una activa → no.
- [ ] **Paso 2:** correrlas y verlas fallar.
- [ ] **Paso 3: implementar** y sumarlo al final de `limpiarRetencion`:
  - lee `radar_olas` (`estado, updated_at, ejemplos`) y `refsExistentes` de esos shortcodes;
  - borra `radar/<sc>.mp4` del bucket en lotes de 50, sin tocar el `.jpg`;
  - los shortcodes NO se sacan de `ejemplos` (la portada sigue sirviendo). Para no repetir el borrado todos los días, la ola se marca con `ejemplos_limpios_at = now()` y se saltea si ya lo tiene; `ejemplosParaLimpiar` recibe también ese campo y excluye las marcadas. La columna `ejemplos_limpios_at timestamptz` se agrega en la MISMA migración de la Tarea 1 (editar el archivo y el script de aplicación para que verifique que existe).
  - el número devuelto suma lo borrado.
- [ ] **Paso 4:** `medios.test.ts` y tsc: en verde.
- [ ] **Paso 5:** commit `feat(radar): retención de los videos de ejemplo de olas viejas`.

---

### Tarea 9: API de olas para la plataforma

**Files:**
- Create: `lib/radar-olas/tipos.ts` (`OlaVista`, el tipo que devuelve la API)
- Create: `app/api/radar-olas/route.ts` (GET)
- Create: `app/api/radar-olas/[id]/ocultar/route.ts` (POST)
- Test: `app/api/radar-olas/route.test.ts`, `app/api/radar-olas/[id]/ocultar/route.test.ts`
- Modify: `vitest.radar.config.ts` y `tsconfig.radar.json` (incluir `lib/radar-olas/**` y `app/api/radar-olas/**`)

**Interfaces:**
- Produces:
  ```ts
  export interface OlaVista {
    id: string; tipo: 'tema' | 'formato'; titulo: string; resumen: string
    preguntas_gente: string; adaptacion_diego: string
    cuentas: number; primera_vez: string; ultima_vez: string; cuentas_ultimos_3_dias: number
    ejemplos: Array<{ shortcode: string; cuenta: string; multiplicador: number | null; video_url: string | null; portada_url: string | null }>
    reels: Array<{ shortcode: string; cuenta: string; multiplicador: number | null; vistas: number | null; publicado_at: string; url: string }>
  }
  ```
  - `GET /api/radar-olas` → `{ olas: OlaVista[] }`.
  - `POST /api/radar-olas/[id]/ocultar` → `{ ok: true }`.

- [ ] **Paso 1: pruebas que fallan** (mismo doble de Supabase que `app/api/video-refs/route.test.ts`):
  - Sin sesión → 401 en las dos rutas.
  - GET filtra `estado = 'activa'` y ordena por `ultima_vez` de más nueva a más vieja.
  - Los reels salen de `radar_clasificados` con `.in('ig_shortcode', …)`, con `url = https://www.instagram.com/reel/<sc>/`.
  - Firma `radar/<sc>.mp4` y `radar/<sc>.jpg` de los ejemplos en una sola llamada a `createSignedUrls(…, 3600)`. Un path sin firma da `null`, sin romper.
  - POST hace update de `estado:'oculta'` filtrando por `id`. Si el id no existe → 404. Un id que no es uuid → 400.
- [ ] **Paso 2:** correrlas y verlas fallar.
- [ ] **Paso 3:** implementar con `getUser()` + cliente service_role, como `app/api/video-refs/route.ts`, y `export const dynamic = 'force-dynamic'`.
- [ ] **Paso 4:** pruebas y tsc: en verde.
- [ ] **Paso 5:** commit `feat(referencias): API de olas`.

---

### Tarea 10: Franja "Olas" en `/referencias`

**Files:**
- Create: `lib/radar-olas/vista.ts` (puras: `creciendo(o: OlaVista): boolean`, `textoCuentas(o: OlaVista): string` → `"5 cuentas · desde el 24 nov"`)
- Create: `app/(dashboard)/referencias/olas.tsx` (`'use client'`; `export default function Olas()`)
- Modify: `app/(dashboard)/referencias/grilla.tsx` (render `<Olas />` arriba del todo, solo cuando `!archivo`)
- Test: `lib/radar-olas/vista.test.ts`

**Interfaces:**
- Consumes: `GET /api/radar-olas`, `POST /api/radar-olas/[id]/ocultar` y `OlaVista` (Tarea 9); `MultBadge`, `compacto` y `fechaCorta` de `./grilla`.

- [ ] **Paso 1: pruebas que fallan:** `creciendo` es true con 2 y false con 1; `textoCuentas` con 1 cuenta dice "1 cuenta" (singular).
- [ ] **Paso 2:** correrlas y verlas fallar; después implementar `vista.ts` y verlas pasar.
- [ ] **Paso 3: implementar `olas.tsx`.**
  - Carga una vez al montar. Si falla la carga o no hay olas, no renderiza nada (ni un cartel).
  - Encabezado "Olas" y una fila con scroll horizontal de tarjetas: título, `Badge` Tema/Formato, `textoCuentas`, `Badge` "creciendo" si corresponde y hasta 3 miniaturas de portada.
  - Al hacer clic, abre un `Dialog` (el mismo componente que `detalle.tsx`) con:
    - el resumen;
    - "Qué pregunta la gente";
    - "Cómo la tomaría Diego";
    - los ejemplos con `<video controls preload="none" poster=…>`;
    - la lista completa de reels con `@cuenta`, multiplicador, fecha y un enlace a Instagram en una pestaña nueva;
    - el botón "Ocultar". Pide confirmación con `window.confirm('¿Ocultar esta ola? No vuelve a aparecer.')`, llama al POST, cierra y la saca de la lista.
  - Accesible: las tarjetas son `<button>` y el diálogo tiene título.
- [ ] **Paso 4:** tsc: en verde.
- [ ] **Paso 5:** commit `feat(referencias): franja de olas arriba de las referencias`.

---

### Tarea 11: Documentación

**Files:**
- Modify: `CLAUDE.md` (sección del radar de referencias)
- Modify: `radar/README.md`

- [ ] **Paso 1:** sumar a la sección del radar en CLAUDE.md:
  - qué es una ola y dónde se ve;
  - las 2 tablas nuevas;
  - que `radar_clasificados` guarda todo lo clasificado y `radar_vistos` no cambió;
  - la regla "fechas por `publicado_at`";
  - que el paso olas nunca deja la corrida en error;
  - cómo ajustar `olas_dias` y `olas_min_cuentas` (SQL de ejemplo);
  - la trampa del script viejo que exigía 9 claves.
- [ ] **Paso 2:** README del radar: los pasos de la corrida ahora terminan en `olas → limpiar`.
- [ ] **Paso 3:** commit `docs(radar): olas y vía rápida`.

---

## Después del plan (lo hace el controlador, no un implementador)

1. Revisión final de toda la rama, push, PR y merge (los hago yo).
2. Aplicar la migración: `node --env-file=.env.local --import tsx scripts/apply-radar-olas-pg.ts`, y verificar los conteos.
3. Actualizar el clon `~/.radar-referencias/app` (ff-only). No hace falta reinstalar el plist (no cambió).
4. Correr una vez en seco (`radar correr --seco --forzar`) y mirar el log de olas.
5. QA de `/referencias` con el navegador propio y el usuario "Claude · pruebas": la franja aparece solo si hay olas, el detalle se abre, los videos se reproducen y "Ocultar" funciona.
6. Actualizar la memoria `radar_referencias_instagram.md`.
