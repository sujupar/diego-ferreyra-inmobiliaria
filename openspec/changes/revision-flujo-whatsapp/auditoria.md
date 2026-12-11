# Auditoría doble

## Auditor 1 (2026-12-11)
Revisión del diff contra spec, design y CLAUDE.md. Corrió vitest, tsc, eslint y la sonda.

| # | Peso | Hallazgo | Qué se hizo |
|---|---|---|---|
| 1 | Alta | Volver atrás mientras viajaba un guardado no se guardaba: la base quedaba con el texto anterior y la caja decía "Guardado". | Guardados de a uno; al volver, si la caja cambió, se manda lo de ahora. Test nuevo. |
| 2 | Media | Cerrar, recargar o volver atrás antes de los 800 ms perdía el texto. | Envío con `keepalive` en `pagehide`, `visibilitychange` y al desmontar; aviso del navegador si queda algo sin guardar. Test nuevo. |
| 3 | Media | Dos guardados en viaje podían llegar al revés a la base. | Mismo arreglo del 1. Test nuevo. |
| 4 | Baja | Un perfil sin nombre se mostraba como "Usuario eliminado". | "Usuario eliminado" solo si el autor es nulo; si no, "Sin nombre". Test nuevo. |
| 5 | Baja | El GET de la ruta no lo usaba nadie. | Se quitó. |
| 6 | Baja | Validación a mano en vez de Zod y cliente de Supabase sin tipos. | Sin cambio: es la convención de `lib/supabase/revision.ts` y `app/api/crm/revision/`. |
| 7 | Baja | Con "Ver como", el comentario queda a nombre de la persona que se mira. | Sin cambio: igual que el resto de las rutas. |

Después de los arreglos: 40 tests en verde, tsc y eslint limpios en lo tocado.

## Auditor 2, ronda 1 (2026-12-11)
Un revisor distinto del 1 revisó el change y esta auditoría. Corrió vitest, tsc, eslint, la sonda y una prueba descartable del autoguardado. Confirmó los arreglos 1, 3 (para los guardados comunes), 4 y 5, y aceptó 6 y 7 sin cambio.

| # | Peso | Hallazgo | Qué se hizo |
|---|---|---|---|
| 1 | Alta | Al volver con "Atrás", Next muestra la página que tenía en memoria: la caja aparecía con el texto viejo, y escribir encima pisaba el comentario nuevo de la base. | La pestaña recuerda lo último escrito en cada caja con su versión; al volver se muestra eso, salvo que la base tenga una versión más nueva (otro dispositivo). Si la base quizá no lo tiene, se guarda de nuevo. Tests nuevos. |
| 2 | Media | El guardado de cierre se mandaba dos veces (al ocultar y al cerrar la pestaña) y podía llegar a la base antes que uno que ya viajaba, que la pisaba con el texto viejo. | Un solo envío por versión. Cada guardado lleva una versión que siempre crece y la base solo acepta una versión más nueva que la suya (columna `version` y escritura condicional en `lib/supabase/revision-comentarios.ts`). Tests nuevos, también en el script de la migración. |
| 3 | Baja | Si un guardado fallaba, lo escrito mientras viajaba no se volvía a mandar hasta otro cambio. | Reintento solo, cada vez más espaciado (2 s, 4 s, 8 s, hasta 30 s). Test nuevo. |
| 4 | Baja | Recargar antes de los 800 ms puede mostrar el texto anterior: el guardado de cierre compite con la carga nueva. | Sin cambio: el navegador avisa antes de recargar con algo sin guardar, y el texto no se pierde (sale con keepalive). |

Después de los arreglos: 45 tests en verde, tsc y eslint limpios en lo tocado, sonda en verde.

## Auditor 2, ronda 2 (2026-12-11)
Revisó los arreglos de la ronda 1 (confirmó los cuatro y la semántica de PostgREST: `ignoreDuplicates` con `.select()` devuelve solo lo insertado; el bigint vuelve como texto y pasa por `Number()`).

| # | Peso | Hallazgo | Qué se hizo |
|---|---|---|---|
| 1 | Media | Si el reloj de otro dispositivo iba adelantado, las versiones nuevas de esta pestaña quedaban por debajo de la de la base: el guardado no se aplicaba y la caja decía "Guardado". | El reloj arranca por encima de la versión de la base. `guardarComentario` devuelve `aplicado`; si la base ya tenía una versión más nueva, la caja lo dice y pide recargar. Tests nuevos. |
| 2 | Baja-media | Un reintento programado después de cerrar la caja seguía para siempre, y se reintentaba también ante 400, 401 y 403. | Solo se reintenta si falló la red o el servidor (5xx), con tope de 6; después de cerrar, un solo intento más. Tests nuevos. |
| 3 | Baja | Al cerrar con un guardado en viaje no salía el keepalive, y el navegador puede cortar el envío común. | El keepalive sale igual: repetir la misma versión no pisa nada. Test nuevo. |
| 4 | Baja | Lo que recuerda la pestaña no separaba por persona: otro admin en la misma pestaña podía ver el texto anterior. | La clave lleva el id de quien escribe. Test nuevo. |

Después de los arreglos: 51 tests en verde, tsc y eslint limpios en lo tocado, sonda en verde.

## Auditor 2, ronda 3 (2026-12-11)
Confirmó los cuatro arreglos de la ronda 2; cambiar el reloj durante el render no trae problemas porque solo sube.

| # | Peso | Hallazgo | Qué se hizo |
|---|---|---|---|
| 1 | Alta | La misma versión mandada dos veces (al ocultar la pestaña y después por el timer, o un reintento después del keepalive) volvía como "conflicto": la caja pedía recargar sin motivo y el aviso al cerrar quedaba prendido. | La base acepta una versión igual o más nueva (`lte`): la misma versión es el mismo texto. Test nuevo con un servidor de mentira que sigue la misma regla, y prueba nueva en el script de la migración. |
| 2 | Baja | En desarrollo (StrictMode) la caja quedaba marcada como cerrada y tenía un solo reintento. | Se desmarca al montar. |

## Auditor 2, ronda 4 (2026-12-11)
Confirmó los dos arreglos de la ronda 3 y que el camino insertar-sin-pisar y después actualizar sigue bien con `lte`. Sin hallazgos altos ni medios.

| # | Peso | Hallazgo | Qué se hizo |
|---|---|---|---|
| 1 | Baja | Dos pestañas de la misma persona con el reloj de otro dispositivo adelantado pueden sacar la misma versión con textos distintos: gana la última, sin aviso. | Sin cambio: es lo mismo que pasa hoy con dos pestañas abiertas (gana la última) y no se pierde nada fuera de ese caso. |
| 2 | Baja | Dos comentarios del código decían "más nueva" en vez de "igual o más nueva". | Corregidos. |

Cierre: cero hallazgos de peso. 52 tests en verde, tsc y eslint limpios en lo tocado, sonda en verde.
