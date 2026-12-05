export const TASACION_CONTENT = {
  topbar: 'Exclusivo para Propietarios en CABA y Zona Norte',
  hero: {
    headline: 'Evita Perder un 20% del Valor de tu Propiedad por Errores Evitables',
    subhead:
      'La mayoría de los propietarios se enfoca en el "precio de venta". Nosotros nos enfocamos en cuánto te queda en mano. Descubrí cómo la mayoría pierde miles de dólares sin darse cuenta en impuestos evitables, IVA, gastos, comisiones y malas negociaciones.',
    videoPath: 'web/tasacion-hero-web.mp4',
    posterPath: 'web/tasacion-hero-poster.jpg',
  },
  benefits: [
    {
      title: 'Conocé el dinero que te quedará en mano',
      body: 'Calculamos el dinero que te quedará luego de vender tomando en cuenta el precio de cierre real de tu propiedad.',
    },
    {
      title: 'Evitá Costos Ocultos',
      body: 'Identificamos exactamente qué impuestos, gastos de escritura, IVA y comisiones podrías evitar.',
    },
    {
      title: 'Defendé tu Precio Máximo',
      body: 'Te entrego una tasación estratégica con datos reales para que conozcas el mejor precio de tu propiedad para este mercado.',
    },
  ],
  stat: {
    number: '91%',
    body: 'De nuestros clientes que solicitaron la Tasación Estratégica y aplican el método, venden su propiedad en un máximo de 60 días.',
  },
  testimonialsHeading: 'No Hablemos Nosotros. Que Hablen los Resultados.',
  cta: {
    label: 'SOLICITAR MI TASACIÓN GRATUITA',
    note: '100% Gratuito, Confidencial y Sin Compromiso.',
  },
  finalHeading:
    '¿Listo para conocer el mejor precio de tu propiedad y el dinero que te quedará en mano?',
  form: {
    title: 'Completá estos datos para coordinar tu tasación gratuita',
    subtitle: 'Te escribimos por WhatsApp en los próximos segundos.',
    submitLabel: 'Solicitar mi tasación gratuita',
    // El día y la hora se coordinan POR TELÉFONO desde el corte del 2026-08-27:
    // el primer WhatsApp (plantilla `tasacion_llamada_v1`) avisa que llama el
    // equipo y ya no pregunta nada. Prometer acá que se coordina por chat sería
    // mentirle a la persona antes de que llegue el mensaje.
    //
    // Este texto se activa con el DEPLOY, y la plantilla nueva con la env var
    // `WHATSAPP_TEMPLATE_TASACION` en Netlify. Entre una cosa y la otra hay una
    // ventana en la que la landing ya dice "te llamamos" y el WhatsApp todavía
    // pregunta por chat: hay que cambiar la env var apenas termine el deploy.
    // (No es contradictorio —la plantilla vieja ofrece "Prefiero que me llamen"—
    // pero sí menos preciso.)
    footnote: 'Te llamamos para coordinar el día y la hora. Sin costo y sin compromiso.',
  },
} as const

/**
 * Variante B del embudo de tasación — "La Tasación Neta".
 *
 * Sale del método de ofertas trabajado con el dueño (docs/oferta/): promesa
 * X-en-Y-sin-Z, el precio al que NO se vende como diferencial, y el caso real
 * con cifras como prueba. La estructura de la página emula una VSL de dos pasos:
 * el video es el centro y el resto solo lo sostiene.
 *
 * OJO con `heroAmountBefore`/`heroAmountAfter`: son cifras de una operación real
 * y van arriba de todo. Si cambian, tienen que cambiar también en el guion del
 * video, o la página y el video se contradicen a los 20 segundos.
 */
export const TASACION_B_CONTENT = {
  hero: {
    // Textos del documento "Cambios en Landing" que pidió Diego (2026-11-06).
    // Cada uno con su porqué está en `content-landing-b.test.ts`.
    // Copete: abre una pregunta ("¿qué número?") en vez de anunciar la pérdida.
    kicker: 'Antes de vender, hay un número más importante que el precio de publicación',
    headlineA: 'No es cuánto publicás tu propiedad.',
    headlineB: 'Es cuánto te queda en mano el día que escriturás.',
    // Tiene que aparecer literal al principio de `headlineB` (después de "Es "):
    // el componente parte la línea por este texto para pintarlo de azul.
    highlight: 'cuánto te queda en mano',
    // Sin "impuestos que se podían evitar": sonaba a que siempre se pueden evitar.
    // Sin la promesa de los 3 números en 72 horas: la sacó el dueño (2026-11-06).
    subhead:
      'La mayoría mira solo el precio de publicación. Pero entre la negociación, impuestos, IVA, escritura y honorarios, podés terminar recibiendo miles de dólares menos.',
    heroAmountBefore: 'US$221.000',
    heroAmountAfter: 'US$237.600',
    // Contraste directo. Antes decía "con la misma reserva", que no coincide con
    // el caso que cuenta el video (235.000 de oferta contra 247.500 de reserva).
    credit:
      'Misma propiedad. Mismo precio de publicación. {antes} vs. {despues} en mano. Una diferencia de US$16.600.',
    // Desde el 2026-11-19 la B pasa el video animado con voz en off (3:16): el
    // mismo que tenía la variante A, el que mejor retuvo (24 % lo ve casi entero,
    // contra 3-6 % de los dos VSL de Diego). Es una COPIA byte a byte con nombre
    // propio, no el archivo de la A: reemplazar un archivo compartido cambia dos
    // páginas a la vez sin que nada avise. Los VSL largo y corto
    // (`tasacion-neta-vsl-web.mp4`, `tasacion-neta-vsl-corto-web.mp4`) quedan en
    // Storage sin uso.
    videoPath: 'web/tasacion-b-animado-web.mp4',
    posterPath: 'web/tasacion-b-animado-poster.jpg',
  },
  qualifier: {
    lead: '*Pedila si',
    body: 'sos propietario —o uno de los propietarios— de una propiedad en CABA o Zona Norte. No necesitás tener decidido vender. Si lo estás evaluando, conocer estos números es una decisión inteligente.',
  },
  cta: {
    // Los dos botones dicen lo mismo, a pedido del dueño (2026-11-21).
    label: 'SOLICITAR TASACIÓN PROFESIONAL',
    // Sin "te escribimos en los próximos minutos": no se puede prometer siempre.
    note: 'Tasación profesional + simulación de costos. Gratis, confidencial y sin compromiso.',
    labelFinal: 'SOLICITAR TASACIÓN PROFESIONAL',
    noteShort: 'Tasación profesional + simulación de costos. Sin costo y sin compromiso.',
  },
  testimonialsHeading: 'Algunos de nuestros casos',
  finalHeading: 'Antes de elegir precio o inmobiliaria, sabé cuánto te va a quedar en mano.',
  footerRole: 'Martillero Público · CUCICBA 8266 · CMCPSI 7217',
  form: {
    // Alineado con el documento de Diego (2026-11-06): la misma promesa que la
    // página ("cuánto te queda en mano"), el mismo botón que el final, y sin
    // prometer tiempos de respuesta.
    title: 'Completá tus datos para saber cuánto te queda en mano',
    subtitle: 'Te escribimos por WhatsApp y te llamamos para coordinar la tasación.',
    submitLabel: 'Solicitar tasación profesional',
    // Decía "Coordinás el día y la hora por WhatsApp", pero desde el 2026-08-27 se
    // coordina POR TELÉFONO (ver el comentario del formulario de la variante A):
    // le prometía a la persona algo que no iba a pasar.
    footnote: 'Te llamamos para coordinar el día y la hora. Tasación profesional + simulación de costos, sin costo y sin compromiso.',
  },
} as const

/**
 * Landing de PROPIETARIOS DE PROPIEDADES GRANDES (`/tasacion-propietarios`), 2026-12-04.
 *
 * Es la página de la campaña de $5.000/día a zonas de valor alto. Sale de un dato de la
 * base: el ticket de una tasación lo define sobre todo el TAMAÑO (en Belgrano, 38 m² se
 * tasaron en USD 75.000 y 92 m² en USD 376.000), así que el filtro del mensaje es "3
 * ambientes o más", no solo el barrio.
 *
 * REUSA a propósito lo que ya está validado de la B: el titular, el caso real de 16.606
 * (confirmado por Diego), los botones y el video animado. NO hay un caso de valor alto con
 * cifras verificadas en la base: no escalar el de 16.606 a una propiedad más cara ni
 * inventar otro. Cuando Diego dé uno real, se cambia `credit` y `heroAmount*` juntos.
 */
export const TASACION_PROPIETARIOS_CONTENT = {
  hero: {
    kicker: 'Para propietarios de 3 ambientes o más en CABA y Zona Norte',
    headlineA: TASACION_B_CONTENT.hero.headlineA,
    headlineB: TASACION_B_CONTENT.hero.headlineB,
    highlight: TASACION_B_CONTENT.hero.highlight,
    subhead:
      'Cuanto más vale tu propiedad, más plata se juega en cada decisión. Entre la negociación, los impuestos, el IVA, la escritura y los honorarios, una mala estrategia te puede dejar miles de dólares afuera.',
    heroAmountBefore: TASACION_B_CONTENT.hero.heroAmountBefore,
    heroAmountAfter: TASACION_B_CONTENT.hero.heroAmountAfter,
    credit: TASACION_B_CONTENT.hero.credit,
    // El mismo archivo de la B. Mientras no haya un video propio, no se duplica en Storage:
    // la medición se separa con la clave `hero-tasacion-propietarios`.
    videoPath: TASACION_B_CONTENT.hero.videoPath,
    posterPath: TASACION_B_CONTENT.hero.posterPath,
  },
  qualifier: {
    lead: '*Pedila si',
    body: 'sos propietario —o uno de los propietarios— de una propiedad de 3 ambientes o más en CABA o Zona Norte. No necesitás tener decidido vender. Si lo estás evaluando, conocer estos números es una decisión inteligente.',
  },
  cta: TASACION_B_CONTENT.cta,
  testimonialsHeading: TASACION_B_CONTENT.testimonialsHeading,
  finalHeading: TASACION_B_CONTENT.finalHeading,
  footerRole: TASACION_B_CONTENT.footerRole,
  form: {
    ...TASACION_B_CONTENT.form,
    // Las dos preguntas que permiten saber el valor de una solicitud cuando entra.
    // Son listas cerradas (un toque cada una) para no sumar fricción de tipeo.
    barrioLabel: '¿Dónde está la propiedad?',
    barrios: [
      'Palermo',
      'Recoleta / Barrio Norte',
      'Belgrano',
      'Núñez',
      'Colegiales',
      'Retiro',
      'Puerto Madero',
      'Caballito',
      'Villa Urquiza',
      'Otro barrio de CABA',
      'Vicente López / Olivos',
      'Martínez / San Isidro / Acassuso',
      'Otra zona de Zona Norte',
      'Otra zona',
    ],
    ambientesLabel: '¿Cuántos ambientes tiene?',
    ambientes: ['1', '2', '3', '4', '5 o más'],
  },
} as const

/** "5 o más" → 5; "3" → 3; cualquier otra cosa → null. Puro. */
export function ambientesANumero(v: string | null | undefined): number | null {
  const n = Number.parseInt(String(v ?? '').trim(), 10)
  return Number.isInteger(n) && n >= 1 && n <= 20 ? n : null
}

export const CLASE_CONTENT = {
  topbar: 'Esta página es solo para propietarios de CABA y Zona Norte',
  badge: 'CLASE GRATUITA',
  hero: {
    headline:
      'El método probado para vender tu propiedad al MEJOR Precio de Mercado en Menos de 30 Días.',
    subhead:
      'Accedé a la clase gratuita donde te revelo el plan exacto para atraer compradores calificados y cerrar una venta segura, incluso con un mercado tan complejo.',
    videoPath: 'web/clase-vsl-web.mp4',
    posterPath: 'raw/689e7d20f20a61e8e7ecf499.png',
    soundHint: 'Activá el sonido',
  },
  cta: { label: '¡Ver Clase GRATIS!', note: 'Clase 100% Virtual' },
  socialProofHeading:
    'Ayudamos a cientos de dueños a vender al mejor precio, sin estrés y en tiempo récord.',
  bio: {
    heading: '¿Quién Soy?',
    headshotPath: 'raw/68669289ec92f406df0238d6.png',
    name: 'Diego Ferreyra',
    role: 'Martillero Público — CUCICBA 8266',
  },
  form: {
    heading: 'Registrate a la Clase Gratuita',
    subtitle:
      'Ingresá tus datos y accedé ya a la clase: el método paso a paso para vender tu propiedad al mejor precio y en menos de 30 días.',
    submitLabel: '¡Ver Clase GRATIS!',
    tipoClienteLabel: 'Soy...',
    tipoClienteOptions: ['Trabajo en el sector', 'Soy Propietario/a'] as const,
  },
} as const

export const BRAND = {
  logoPath: 'raw/682c6cc8e10a088724d26be6.png',
  footer: 'Inmobiliaria Diego Ferreyra — Todos los derechos reservados.',
  navy: '#0d2d49',
  green: '#00BF63',
} as const
