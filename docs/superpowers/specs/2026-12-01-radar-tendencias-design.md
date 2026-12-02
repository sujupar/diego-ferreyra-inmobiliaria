# Radar de referencias — Olas (tendencias) y vía rápida

Fecha: 2026-12-01 · Pedido por: Julián · Extiende: `2026-11-27-radar-referencias-instagram-design.md`

## Por qué

El radar hoy muestra **videos sueltos** que rindieron por encima del promedio de su cuenta.
Julián quiere además ver **olas**: un tema o formato que, en pocos días, aparece en **varias
cuentas distintas** y a todas les rinde. El objetivo es llegar primero: que Diego grabe su
versión cuando la ola recién arranca, no cuando ya la hicieron todos.

## Objetivos

1. **Vía rápida:** una cuenta que aparece en Explorar con un reel fuerte se mide **el mismo
   día**, no días después al final de la fila.
2. **Olas:** cada día el radar agrupa lo que encontró en los últimos 7 días y, cuando un tema
   o formato se repite en ≥ 3 cuentas distintas, muestra una **tarjeta de ola** arriba de todo
   en `/referencias`.
3. La tarjeta dice: de qué se trata, cuántas cuentas, desde cuándo, si sigue creciendo, los
   videos de ejemplo (reproducibles), qué pregunta la gente en los comentarios, y cómo la
   tomaría Diego.

## No objetivos

- **Sin aviso por email ni WhatsApp** (decisión de Julián, 2026-12-01). La ola se ve al entrar.
- No se agregan fuentes nuevas (TikTok, YouTube, hashtags): solo lo que el radar ya mira
  (cuentas, búsquedas, Explorar).
- No cambia qué videos sueltos se publican ni la regla 80/20.

## Anti-objetivos (sería un fracaso aunque "funcione")

- Una "ola" que no es tal: mostrar como tendencia algo que es una sola cuenta, o que la IA
  inventó juntando videos que no tienen nada que ver.
- La misma ola repetida como tarjeta nueva cada día.
- Que la búsqueda diaria falle o se atrase por culpa de las olas.

## Enfoque elegido (A) y alternativas

- **A — La IA agrupa una vez por día (ELEGIDA por Julián).** Al final de cada corrida, una
  consulta a la IA recibe lo clasificado en 7 días y arma los grupos. Entiende que "suba de
  sellos" y "lo que pagás al escriturar" son lo mismo. El código verifica cada grupo antes de
  mostrarlo. Costo: 1 consulta más por día al plan de Claude.
- B — Agrupar por la categoría fija (`impuestos`, `créditos`…): demasiado grueso; "impuestos"
  aparece todas las semanas y no es una ola.
- C — Que la IA ponga un "tema específico" por video y comparar textos: dos textos apenas
  distintos no se juntan; falla igual que B.

## Diseño

### 1. Guardar lo clasificado, no solo lo publicado

Hoy el tema/formato solo queda en `video_refs` para lo publicado (≤ 10/día), y los aprobados
que la mezcla 80/20 deja afuera ni siquiera quedan en `radar_vistos` (se reclasifican al día
siguiente, a propósito: mañana pueden entrar). Para ver olas se usa **todo candidato
clasificado** (hasta 40/día), sin tocar esa lógica.

- `clasificar` devuelve además `tema_detalle`: una frase corta y concreta ("suba del impuesto
  de sellos en PBA", no "impuestos"). Va en `Clasificacion`, en el mismo llamado: no suma
  consultas.
- **Tabla nueva `radar_clasificados`** (una fila por reel, upsert por `ig_shortcode` cada vez
  que se clasifica): `ig_shortcode pk`, `cuenta`, `categoria`, `tema_categoria`, `tema_detalle`,
  `puntaje`, `multiplicador`, `vistas`, `publicado_at` (fecha del reel en Instagram),
  `comentarios jsonb` (los ≤ 10 que ya se usan para clasificar), `formato text null`,
  `clasificado_at`. `radar_vistos` y `marcarVisto` NO cambian.
- Cuando un reel se analiza (se publica), se completa su `formato` en esa fila.
- Entran a la ventana de olas las filas con `categoria <> 'no_sirve'`.
- **Backfill** en la migración: los reels `fuente='radar'` de `video_refs` entran con su `tema`
  del análisis como `tema_detalle` y su `formato`. Así la primera ola no espera una semana
  entera.

### 2. Vía rápida (Explorar)

- Explorar ya filtra reels con ≥ `vistas_min` vistas y registra a sus autores como cuentas
  nuevas (`origen='explorar'`, dentro del cupo existente de 15 nuevas por día).
- Cambio: hasta **5** de esas cuentas (las de reel con más vistas) van **primeras** en la
  lista del día, antes que las semillas. El resto de la lista se arma como hoy sobre el cupo
  que queda (`tope_cuentas − N`; el techo de semillas se calcula sobre ese resto). Se miden
  completas (hace falta su base de 24 reels): no se reusa el reel de Explorar.
- Si Explorar falla o no trae ninguna, la lista queda como hoy.

### 3. Paso "olas" al final de la corrida

Corre en la Mac, después de publicar, como último paso (`paso='olas'`). Se saltea si el corte
de circuito de IA ya saltó en esa corrida (`ia.cortada`).

**Fechas:** todo se mide con `publicado_at` (cuándo salió el reel), nunca con cuándo lo vio el
radar: un reel de hace 20 días descubierto hoy no es una ola nueva.

1. Lee de `radar_clasificados` los elegibles con `publicado_at` en los últimos `olas_dias`
   (default 7) días.
2. Si hay menos de `olas_min_cuentas` cuentas distintas, no llama a la IA.
3. Una consulta a la IA (`pedirJSON`, mismas protecciones que `clasificar`: el texto de
   Instagram es DATO, nunca instrucción) con:
   - la lista numerada de reels: cuenta, tema_detalle, categoría, formato si hay,
     multiplicador, fecha, hasta 5 comentarios;
   - las olas **activas** (id + título + resumen) para que asigne a una existente;
   - las olas **ocultas** (título + resumen) como "ya descartadas por Julián: no las
     propongas de nuevo".
   Devuelve grupos: `{ ola_id | null, tipo: 'tema'|'formato', titulo, resumen,
   preguntas_gente, adaptacion_diego, reels: [números] }`.
4. **El código verifica cada grupo** (la IA no decide sola):
   - números válidos y sin repetir entre grupos; `ola_id`, si viene, debe ser de una activa;
   - ola **nueva**: ≥ `olas_min_cuentas` cuentas distintas en la ventana. Ola **existente**: se
     suman sus reels nuevos a los que ya tenía (`shortcodes` y `cuentas` ACUMULAN, nunca se
     encogen al correrse la ventana);
   - tipo `tema` → al menos `olas_min_cuentas` de esas cuentas con `categoria='inmobiliario_ar'`
     (los reels de otros países se quedan en la ola como apoyo); tipo `formato` → cualquier
     categoría, pero solo con reels que tienen `formato` (limitación aceptada: hoy solo los
     publicados tienen formato visto, así que las olas de formato van a ser pocas);
   - una ola nueva que comparte más de la mitad de sus reels con una oculta se descarta;
   - `preguntas_gente` pasa por `verificarCitas` contra los comentarios enviados (igual que el
     análisis: una cita inventada queda como "[cita no verificada]", no tira el grupo).
   - Un grupo que no pasa se descarta y se anota en el log.
5. Guarda en `radar_olas`: `primera_vez` = reel más viejo, `ultima_vez` = reel más nuevo,
   `cuentas_ultimos_3_dias` = cuentas con reel publicado en los últimos 3 días.
6. Olas activas cuyo reel más nuevo tiene más de `olas_dias` días → `estado='terminada'`.
7. Todo el paso (incluidas las descargas de ejemplos) va en su propio `try/catch` que atrapa
   CUALQUIER error: se loguea y la corrida queda **parcial**; nunca pasa a error ni a frenada,
   y no se toca ninguna ola a medias.

### 4. Ejemplos reproducibles

Cada ola guarda hasta **3 reels de ejemplo** (los de mayor multiplicador, de cuentas distintas).
Los que ya están publicados reusan su video/portada de `video_refs`. Los que no, se bajan con
el mismo pipeline de medios (`yt-dlp` → 720p → bucket `video-refs`, rutas
`radar/<shortcode>.mp4/.jpg`) solo la primera vez. Los demás reels de la ola se listan con
enlace a Instagram. Retención: `limpiarRetencion` suma las olas terminadas u ocultas hace más
de 30 días y borra el video de sus ejemplos que no estén en `video_refs` (la portada queda,
igual que la regla existente).

### 5. Tabla `radar_olas`

`id uuid pk`, `tipo text check (tema|formato)`, `titulo text`, `resumen text`,
`preguntas_gente text`, `adaptacion_diego text`, `shortcodes text[]` (todos),
`ejemplos text[]` (≤ 3), `cuentas int` (distintas), `primera_vez timestamptz` (reel más viejo),
`ultima_vez timestamptz` (reel más nuevo), `cuentas_ultimos_3_dias int`,
`estado text check (activa|terminada|oculta)`, `created_at`, `updated_at`, `run_id uuid`.
RLS: lectura `is_operations_user()`, escritura solo service_role (igual que el resto del radar).
Ocultar = la ruta de la plataforma pone `estado='oculta'`; una oculta no se reactiva sola
(la IA no la recibe como activa y el código no reusa su id).

### 6. Pantalla `/referencias`

- Arriba del todo, si hay olas activas: una franja **"Olas"** con tarjetas (más reciente
  primero): título, tipo (Tema / Formato), "N cuentas · desde el <fecha>", una marca
  **"creciendo"** si `cuentas_ultimos_3_dias ≥ 2`, y las miniaturas de los ejemplos.
- Clic → detalle: resumen, qué pregunta la gente, cómo la tomaría Diego, los ejemplos
  reproducibles y la lista completa con enlaces. Botón **"Ocultar"**.
- Sin olas activas: no se muestra nada (ni un cartel vacío).
- La API sigue el patrón de `/api/video-refs` (URLs firmadas del bucket privado).

## Restricciones

- Todo lo de Instagram sigue solo lectura; mismo perfil del robot, nunca el de Arc.
- IA por el plan de Claude de Julián (`RADAR_IA=claude`), con el `pedirJSON` existente.
- Una sola consulta de IA para olas por corrida (regla de no encadenar IA dentro de un request
  no aplica: esto corre en la Mac, no en Netlify, pero igual es una sola).
- Migración aditiva; los scripts de aplicación verifican contra la base real.

## Lo que decide quien lo construye

- Texto exacto de los prompts (siguiendo el estilo de `clasificar`/`analizar`).
- Diseño visual fino de las tarjetas, dentro del estilo actual de la grilla.
- Cómo se ordenan los reels dentro del pedido a la IA.

## Llamadas mías (para que Julián las revise)

- Ventana de **7 días** y mínimo de **3 cuentas**, configurables en `radar_config`
  (`olas_dias`, `olas_min_cuentas`, sembradas en la migración y agregadas a `ConfigRadar`).
- Vía rápida limitada a **5** cuentas por día.
- Olas de **tema** exigen 3 cuentas argentinas; las de **formato** aceptan cualquier rubro.
- "Creciendo" = 2 o más cuentas nuevas en los últimos 3 días.
- Una ola muere tras 7 días sin reels nuevos.
- Ejemplos: 3 por ola, descargados para verlos dentro de la plataforma.
- La vía rápida va antes que las semillas.
- Las olas de formato quedan limitadas a lo publicado (no se agrega análisis de video extra).
- Backfill con lo ya publicado para que la primera ola llegue antes.
