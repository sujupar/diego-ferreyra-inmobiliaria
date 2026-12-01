# Design

## D1. Un solo lugar para el color de cada etapa

El color de la rayita de cada columna del tablero (`COLOR_ETAPA` en `TableroCartera.tsx`) pasa a
`lib/crm/color-etapa.ts` como clases escritas enteras (Tailwind las busca como texto). El tablero y
la fila lo leen de ahí: una etapa tiene el mismo color en las dos vistas. Fuera del tablero: gris
(`bg-muted-foreground`). El punto es `aria-hidden`; el nombre de la etapa siempre va escrito.

Tono: Solicitud y Coordinada son azules cercanos al de la marca, y No realizada es un gris
parecido al de "fuera del tablero". Es aceptable porque el punto nunca es el dato: al lado siempre
está el nombre de la etapa, y "lo de hoy" se distingue por su texto ("hoy 16:00") y su ícono, no
por el azul. El contraste del punto (#9AA3B2 ≈ 2,5:1 sobre blanco) no es requisito por la misma
razón. La plataforma no tiene modo oscuro en el CRM (no hay variantes `dark:` en la cartera).

`ChipEtapa` no cambia (la ficha lo sigue usando con fondo); la fila usa una pieza nueva,
`PuntoEtapa`, sin borde ni fondo.

## D2. "Entró"

`cuandoEntro(instante, ahora)` en `formato-fecha.ts`, en hora argentina:
- mismo día → "hoy 10:12"; día anterior → "ayer 18:40";
- 2 a 6 días → "hace N días";
- desde 7 días, este año → "12 nov"; otro año → "3 mar 2025";
- futuro (reloj desfasado) → "recién".
La fecha exacta va en `title` (adentro de la fila no puede haber nada interactivo).

Fecha que no se entiende → '' y la pantalla escribe "—". La tarjeta del tablero
(`tiempoDeLaTarjeta`) usa la misma función: "Entró hoy 9:05" en las dos vistas.

Solo en la cartera (`modo === 'cartera'`, abiertos y cerrados): en Contactos la fila es una persona y su "entró" sería
otra cosa.

## D3. Columnas

Tabla (≥ 44rem de lista): `avatar | persona 2fr | etapa .95fr | próximo 1.5fr | último 1.3fr |
[asesor 1fr] | [entró 5.5rem] | flecha`. Cuatro grillas escritas enteras (con o sin asesor ×
con o sin entró). La tarjeta (debajo de 44rem) no cambia de forma: suma el renglón rotulado
"Entró".

## D4. Dirección provisoria

`direccionReal(d)` en `lib/crm/direccion-real.ts` (módulo propio: lo usan el buscador de
`cartera.ts` y el subtítulo de `cartera-pantalla.ts`, que ya importa del primero): vacía si `isPlaceholderAddress(d)` (la misma función
que usa el email de solicitud) o si empieza con "[Importado GHL]". Verificado contra la base
(2026-12-01): ninguna de las 607 direcciones con ese prefijo es una dirección real. Tampoco hay variantes con guion común o
minúsculas (`ILIKE` sobre "solicitud", "clase", "importado", "pendiente": 0 filas fuera de los tres
formatos). El buscador deja de encontrar por el texto provisorio (sigue por nombre, teléfono, email,
calle real y propiedad); el dato guardado no se toca. Si sin la dirección el renglón de la LISTA queda vacío, va el nombre
del origen (`NOMBRE_ORIGEN`); la tarjeta del tablero no, porque ya muestra el origen aparte.

## D5. Ancho

Con menú abierto a 1024 px la lista mide ~736 px y con siete columnas quedan ~70 px por
fracción: "No realizada" y un último contacto largo pueden partirse en dos renglones. No se
corta texto (las celdas envuelven). Se mide en la QA a 736 y 704 px; si se ve mal, se baja
"Entró" a 5rem o se sube el corte de tabla solo para la grilla de siete columnas.
