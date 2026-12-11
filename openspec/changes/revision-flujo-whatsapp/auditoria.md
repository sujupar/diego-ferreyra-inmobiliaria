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

## Auditor 2
Pendiente: un revisor distinto revisa el change y esta auditoría.
