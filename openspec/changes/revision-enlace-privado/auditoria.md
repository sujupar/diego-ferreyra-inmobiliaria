# Auditoría doble

## Auditor 1 (2026-12-11, sobre b271ff5)
Cero hallazgos altos o medios. Tres bajos, todos corregidos:
1. Una clave mal copiada en `ENLACES` haría fallar `timingSafeEqual` con cualquier token (500).
   Corregido: se valida al cargar el módulo que cada clave sea hex de 64, con prueba.
2. La página mandaba el id del perfil del dueño al navegador como `yo`. Corregido: `yo` es
   `enlace:<revisión>`; el autor lo decide el servidor. Prueba de que el id no aparece en el HTML.
3. Faltaba fijar que `PUT /api/public/revision/<token>/comentarios` pasa el middleware. Corregido:
   caso en `lib/supabase/middleware.test.ts`.

Revisado sin hallazgos: middleware de página y API en producción, sin chequeo de origen que bloquee;
token por forma y hash; alcance limitado a la revisión de `ENLACES`; el autor no lo elige el
cliente; build (`page.test.tsx` no es ruta, `server-only` solo en servidor); autoguardado con
`destino`, incluido el `keepalive`; la página con sesión sigue igual.

**Cierre: cero hallazgos de peso.**
