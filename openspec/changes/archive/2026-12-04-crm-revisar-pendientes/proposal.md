# crm-revisar-pendientes

## Por qué
El tablero muestra 82 solicitudes y 16 coordinadas, pero no está claro cuáles siguen vivas. Las llamadas se
registran recién desde el 26/11/2026, así que lo anterior parece "trabado" aunque se haya trabajado por fuera.
El dueño pide: un enlace para que Paula revise las solicitudes viejas una por una, y un enlace por asesor
(Diego, Lucas) para cargar qué pasó con cada tasación coordinada. Todo se guarda solo. Y que la falta de
llamadas anteriores al registro no aparezca como algo pendiente.

## Qué cambia
- `/crm/revisar-solicitudes` (coordinación, dueño y admin): las solicitudes abiertas que entraron antes del 26/11,
  con los datos de la persona, una nota que se guarda sola y tres salidas: volver a llamar (tarea), coordinar
  (abre el formulario de siempre) o descartar con motivo (se puede deshacer).
- `/crm/resultados-tasaciones` (asesor sus propias; dueño y admin todas o por asesor): las coordinadas cuya fecha
  ya pasó, con nota que se guarda sola y salidas: se hizo la visita, ya la entregué, cambió la fecha, no se hizo,
  descartar. Pide los datos del cliente que falten antes de avanzar (regla del 2026-09-18).
- "Trabados +30 días" cuenta desde el 26/11 como mínimo: lo anterior al registro no se afirma.
- Tabla nueva `crm_revision` (nota y decisión por proceso), solo service role.
