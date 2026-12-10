# Auditoría doble — artefactos (antes del código)

Cubre `portales-ficha-manda` y `portales-republicacion-mensual` (se auditaron juntos porque comparten el worker).

| Vuelta | Auditor | Sobre | Hallazgos de peso | Archivo |
|---|---|---|---|---|
| 1 | Auditor 1 | v1 | 27 (11 altos, 13 medios, 3 bajos) | `auditoria-1.md` |
| 2 | Auditor 2 | v2 + auditoría 1 | 20 resueltos y 7 a medias de la 1; 20 nuevos (3 altos) | `auditoria-2.md` |
| 3 | Auditor 2 | v3 | 3 a medias; 7 nuevos (2 altos, 2 medios) | `auditoria-3.md` |
| 3b | Auditor 2 | v4 | 1 medio (D1: detección de la vista previa) | `auditoria-3.md`, "Vuelta 2" |
| — | — | v4 + D1 (commit siguiente) | **cero hallazgos de peso** según el auditor 2, "corregido D1" | — |

Decisiones tomadas al resolver (llamadas mías, para que el dueño las vea):
- Título y texto del asistente pasan a la ficha solo al publicar (N8).
- Un dato vacío en la ficha no borra lo que tenga el portal; un 0 sí se manda (N17).
- El "Cantidad de pisos" que escribió la plataforma se borra de los avisos publicados (N10).
- Una propiedad en alquiler marcada "Vendida" sale "Alquilado" en Argenprop (N12).
- La QA en la vista previa se aísla por el host del pedido, sin variables nuevas en Netlify (D1).

Auditoría del CÓDIGO: pendiente (tareas 7.1 y 8.1 de cada change).
