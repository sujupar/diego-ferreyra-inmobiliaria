# Design

## D1. Qué ve la coordinación: la sección, no Métricas

No se le da `metrics.view` a la coordinación: ese permiso abre el Tablero, el detalle
completo y Embudos, que muestran inversión en Meta, costo por solicitud, facturación y
gastos. El acceso se decide por ROL en dos lugares de servidor:

- `app/(dashboard)/metrics/page.tsx` pasa a ser de servidor: lee la sesión; si el rol es
  `coordinador`, muestra `LlamadasCoordinacion`; con `metrics.view`, lo de siempre (las
  pestañas, que se mueven tal cual a `MetricasCompletas`, cliente); cualquier otro rol vuelve
  al Inicio (hoy la página no tenía guarda y el asesor veía errores; auditoría 2).
- La ruta nueva `GET /api/metrics/llamadas` deja pasar a `metrics.view` o `coordinador`
  (401 sin sesión, 403 otros roles, 400 fechas inválidas, con la misma validación que la ruta
  del Tablero). Las demás rutas de métricas no cambian: 403 o redirección, sin datos.
- Solo cruzan de servidor a cliente datos planos (el rol elige el componente; ningún ícono
  como prop).

El menú es solo comodidad: la barrera es el servidor.

## D2. Los números: los mismos del Tablero

La ruta llama a la MISMA `seccionLlamadas` del Tablero, con las mismas solicitudes
(`cargarPersonas`, que se exporta) y el mismo paginador. No carga Meta, visitas, video,
dólar, ventas ni gastos: es la parte del panel que la sección no usa, y así la ruta además es
más rápida. Un dueño que mira el mismo período en el Tablero ve los mismos números.

`cargarPersonas` lee con service role y trae nombres, emails y teléfonos: la ruta responde
SOLO el objeto `SeccionLlamadas` (agregados), nunca `personas`, `excluidas` ni filas crudas, y
una prueba verifica las claves exactas del JSON (auditoría 4).

## D3. "Las suyas" = las de la coordinación, no por persona

La sección mide las solicitudes y sus llamadas, no a quién las hizo. Hay dos cuentas de
coordinación (Paula y la de prueba del dueño), y una solicitud la pueden llamar las dos (las
tareas de entrada tienen una copia para cada una). Partir por autora rompería "tiempo a la
primera llamada" (la primera la pudo hacer la otra). Se muestra el trabajo de la
coordinación entera; "solo las suyas" quiere decir que no ve nada más del negocio. Las
llamadas que registre la cuenta de prueba del dueño sobre solicitudes reales cuentan, igual
que hoy en el Tablero.

## D4. La pantalla

Título "Métricas", una línea que dice que acá ve las llamadas a las solicitudes, el selector
de período con los mismos atajos del Tablero (sin "Comparar con": la sección no compara) y la
sección, sin número de franja ("5" no tiene sentido sola: `Seccion` acepta `n` opcional).
No lleva la nota del pie del Tablero ("Fuera de todos los números…"): la "Fuente" de la
sección ya dice que no cuenta pruebas, colegas ni repetidas. El esqueleto `loading.tsx` es
genérico y la página de servidor solo lee la sesión: se deja. La sección mantiene su "Fuente",
"Pocos casos", "No se pudo cargar" con "Reintentar" y la línea única sin solicitudes.

## D5. Fuera de alcance

- Que la coordinación vea Embudos o cualquier otra franja.
- Estadísticas por coordinadora.

## D6. Visto en la auditoría, fuera de este cambio

`POST /api/marketing/reports` solo pide sesión: cualquier rol puede disparar el envío del
reporte del embudo (que llega a los destinatarios configurados, no a quien lo pide). Queda
anotado para otro cambio.
