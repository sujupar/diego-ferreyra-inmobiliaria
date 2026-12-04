# Proposal
## Why
22 procesos abiertos tienen una tasación hecha pero ningún cliente: se cargaron a mano antes del
18/9, cuando no se pedían los datos, y el "contacto" quedó con la dirección como nombre, sin
teléfono ni email. Solo quien hizo la tasación (casi siempre Diego) sabe quién era.
## What Changes
Pantalla `/crm/completar-clientes` (dueño y admin) con un enlace para mandarle a Diego. Por cada
proceso: vincular a alguien ya cargado, cargar a alguien nuevo, o "tasación sin cliente"
(se descarta desde Limpieza, reversible). Al resolver: asesor elegido, tareas "Actualizar
contacto" cerradas, tarea "Retomar el contacto" para mañana, tasación ligada al cliente.
## Impact
Sin migraciones. `lib/crm/completar-clientes.ts`, `lib/supabase/completar-clientes.ts`,
`app/api/crm/completar-clientes/**`, `components/crm/completar/**`.
