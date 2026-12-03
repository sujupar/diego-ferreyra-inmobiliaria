# Proposal

## Why
El tablero tiene unos 326 procesos quietos hace más de 30 días (2026-12-03): 163 importados de GHL,
56 copias de personas con otro proceso más nuevo y 107 frenados de verdad. Maqueta aprobada por
el dueño el 2026-12-03: https://claude.ai/artifact/2XgGJBMH2W6zxoF4GJDwwj

## What Changes
- Pantalla `/crm/limpieza` (solo dueño y admin) con los tres grupos, elección de varios y las
  acciones: descartar con motivo, cerrar copias como repetidas, "no es copia", asignar asesor
  (con tarea "Retomar el contacto") y "revisado" por 60 días.
- Todo se puede deshacer por tanda; queda registro en `crm_limpieza`.

## Impact
Migración nueva (tabla + dos funciones, solo service role). `lib/crm/limpieza.ts`,
`lib/supabase/limpieza.ts`, `app/api/crm/limpieza/*`, `components/crm/limpieza/*`, el menú.
Sin emails, sin Mailchimp, sin WhatsApp. Fuera: clases gratuitas, unir contactos duplicados.
