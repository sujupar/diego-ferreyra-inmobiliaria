// Contenido de la revisión "Flujo de WhatsApp para tasaciones" (change revision-flujo-whatsapp).
// Es la propuesta que Diego revisa y comenta: datos puros, sin red ni base, para que la página
// solo dibuje. Los nombres y la dirección son de muestra (Laura, Av. Cabildo 2150), nunca de un
// cliente real. Cada `id` es la clave de los comentarios en la base: cambiar un id deja huérfanos
// los comentarios ya escritos sobre ese ítem, así que solo se agregan ids nuevos.

/** Un botón del mensaje. `enlace` abre una página (no abre la ventana de 24 h de WhatsApp);
 *  `respuesta` es una respuesta rápida (sí la abre); `lista` despliega opciones. */
export interface Boton { texto: string; tipo: 'respuesta' | 'enlace' | 'lista' }

export type Mensaje =
  | { tipo: 'aviso'; texto: string }
  | { tipo: 'lista'; titulo: string; opciones: string[]; elegida?: number }
  | { tipo: 'asistente'; texto: string; hora?: string; imagen?: string; botones?: Boton[]; tocado?: string }
  | { tipo: 'persona'; texto: string; hora?: string }

export interface Paso { id: string; etapa: string; titulo: string; descripcion: string; porque: string; chat: Mensaje[] }
export interface Escenario { id: string; titulo: string; descripcion: string; chat: Mensaje[] }
export interface Plantilla {
  id: string; titulo: string; cuando: string; imagen: string; botones: Boton[]
  /** Texto de marketing y de utilidad. Lo que va entre [[ ]] es la única diferencia (la frase de venta). */
  marketing: string; utilidad: string
}
export interface ReglaSeguimiento { momento: string; condicion: string; mensaje: string }

const r = (texto: string): Boton => ({ texto, tipo: 'respuesta' })
const e = (texto: string): Boton => ({ texto, tipo: 'enlace' })
const l = (texto: string): Boton => ({ texto, tipo: 'lista' })

export const REVISION = 'flujo-whatsapp-tasaciones' as const

export const RECORRIDO = [
  { n: '1', titulo: 'Bienvenida', detalle: 'Imagen del video', quien: 'asistente' },
  { n: '2', titulo: '¿Qué te llevó?', detalle: 'Descubrimiento', quien: 'asistente' },
  { n: '3', titulo: 'Elige o cuenta', detalle: 'Su situación', quien: 'persona' },
  { n: '4', titulo: 'Aporte de valor', detalle: 'Según la situación', quien: 'asistente' },
  { n: '5', titulo: 'Tiempos y datos', detalle: 'Solo lo que falta', quien: 'persona' },
  { n: '6', titulo: 'Propuesta y turnos', detalle: 'Dos horarios', quien: 'asistente' },
  { n: '7', titulo: 'Dirección', detalle: 'Pre-agendada', quien: 'persona' },
  { n: '8', titulo: 'Paula confirma', detalle: 'Llamada en horario', quien: 'paula' },
] as const

const BIENVENIDA = 'Hola Laura, ¿cómo estás? Soy el asistente virtual del equipo de Diego Ferreyra.\nRecibimos tu solicitud de tasación. Mirá, antes de vender, Diego analiza cuánto dinero te queda realmente en mano, con gastos e impuestos incluidos.'
const BOTONES_BIENVENIDA = [e('Ver el video'), r('Coordinar la visita'), r('Prefiero que me llamen')]
const VIDEO = 'Diego · cómo trabajamos · 2 min'
const VIDEO_VISITA = 'Diego · qué vas a ver en la visita'

export const PASOS: Paso[] = [
  {
    id: 'paso-1', etapa: 'Etapa 1 del guion · Apertura', titulo: 'Bienvenida a los pocos minutos',
    descripcion: 'Llega como plantilla, porque es el primer mensaje que le mandamos. Saluda por el nombre, dice desde el principio que es el asistente del equipo y no Paula, y muestra el video con una imagen grande. La persona puede ver el video y después tocar Coordinar la visita, o coordinar directamente.',
    porque: 'Arriba va una imagen del video con el botón de reproducir. Ver el video abre la página personal de esa persona, la misma que la plataforma ya usa hoy, así seguimos sabiendo quién vio el video y cuánto en el panel de métricas.',
    chat: [{ tipo: 'aviso', texto: 'Hoy' }, { tipo: 'asistente', imagen: VIDEO, texto: BIENVENIDA, hora: '18:21', botones: BOTONES_BIENVENIDA, tocado: 'Coordinar la visita' }, { tipo: 'persona', texto: 'Coordinar la visita', hora: '18:24' }],
  },
  {
    id: 'paso-2', etapa: 'Etapa 2 · Descubrimiento', titulo: 'Primero escucha, después propone',
    descripcion: 'Igual que Paula, el asistente no arranca con preguntas de formulario. Pregunta qué la llevó a pedir la tasación y le da opciones para tocar, pero también puede escribir o mandar un audio.',
    porque: 'Una pregunta abierta sola cuesta contestarla en el celular. Con opciones, la persona responde en un toque y el sistema sabe qué camino seguir.',
    chat: [{ tipo: 'asistente', texto: '¡Genial! Antes de buscar un horario, contame un poquito: ¿qué te llevó a pedir la tasación?\nPodés elegir una opción o escribirme con tus palabras.', hora: '18:24', botones: [l('Ver opciones')] }, { tipo: 'lista', titulo: '¿Qué te llevó a pedir la tasación?', opciones: ['Quiero vender', 'Ya está publicada y no se vende', 'Vendo para comprar otra', 'Me hicieron una oferta', 'Es una herencia', 'Solo quiero saber cuánto vale', 'Otro motivo'], elegida: 1 }],
  },
  {
    id: 'paso-3', etapa: 'Etapa 3 · Conexión y aporte de valor', titulo: 'Responde a su situación con el argumento del guion',
    descripcion: 'Laura eligió que la tiene publicada y no se vende. El asistente usa el argumento de la situación A del guion, en mensajes cortos, y hace una sola pregunta que tiene sentido para ese caso.',
    porque: 'Es el momento en que la persona siente "entendieron mi situación". Los mensajes cortos se leen completos; un bloque largo se saltea.',
    chat: [{ tipo: 'persona', texto: 'Ya está publicada y no se vende', hora: '18:25' }, { tipo: 'asistente', texto: 'Claro, después de un tiempo publicada es lógico querer entender qué está pasando.', hora: '18:25' }, { tipo: 'asistente', texto: 'Mirá, muchas veces se piensa que el único problema es el precio, pero también influyen la estrategia de publicidad y la exposición que tiene la propiedad. Diego analiza justamente esos factores para ver qué habría que hacer distinto.', hora: '18:25' }, { tipo: 'asistente', texto: '¿Hace cuánto la tenés publicada?', hora: '18:25' }, { tipo: 'persona', texto: 'Hace como 6 meses, y me dicen que baje el precio', hora: '18:27' }, { tipo: 'asistente', texto: 'Antes de tomar esa decisión, está bueno que tengas información para evaluar si realmente hace falta.', hora: '18:27' }],
  },
  {
    id: 'paso-4', etapa: 'Etapa 4 · Calificación sin interrogar', titulo: 'Pregunta solo lo que falta',
    descripcion: 'Si el formulario ya trajo barrio y ambientes, no los vuelve a pedir. Usa las preguntas conversacionales del guion: en vez de "¿qué urgencia tenés?", "¿cómo te imaginás los tiempos?".',
    porque: 'Cada respuesta es un dato que queda guardado en el CRM. Así medimos qué tan calificada viene cada solicitud.',
    chat: [{ tipo: 'asistente', texto: '¿Y cómo te imaginás los tiempos para hacer ese cambio?', hora: '18:27', botones: [r('En los próximos 3 meses'), r('Entre 3 y 6 meses'), r('Todavía no lo sé')], tocado: 'En los próximos 3 meses' }, { tipo: 'persona', texto: 'En los próximos 3 meses', hora: '18:28' }, { tipo: 'asistente', texto: 'Perfecto. ¿Cuántos ambientes tiene la propiedad?', hora: '18:28', botones: [r('1 o 2'), r('3'), r('4 o más')], tocado: '3' }, { tipo: 'persona', texto: '3', hora: '18:28' }],
  },
  {
    id: 'paso-5', etapa: 'Etapas 5 y 6 · Propuesta de valor y transición a la visita', titulo: 'Dice qué gana con la visita y ofrece dos horarios',
    descripcion: 'Resume la forma de trabajar de Diego (dinero en mano, competencia, estrategia) y ofrece los dos horarios libres más cercanos, entre las 8 y las 17 h, como hace Paula. Otro día muestra más opciones dentro del mismo WhatsApp.',
    porque: 'Dos opciones se deciden rápido; una lista larga frena. Los horarios salen de la agenda real de Diego, nunca los inventa el asistente.',
    chat: [{ tipo: 'asistente', texto: 'Te cuento que trabajamos de una forma bastante distinta. Diego, además del mejor valor de venta, estudia cuánto te quedaría en mano con gastos, impuestos y margen de negociación. También te muestra con qué propiedades competís y qué estrategia conviene.', hora: '18:28' }, { tipo: 'asistente', texto: 'Por lo que me contás, te va a servir mucho reunirte con él. La tasación es presencial, sin costo y no implica ningún compromiso de venta.\n¿Cuál de estos horarios te queda más cómodo?', hora: '18:29', botones: [r('Martes 15 · 11 h'), r('Miércoles 16 · 16 h'), r('Otro día')], tocado: 'Martes 15 · 11 h' }, { tipo: 'persona', texto: 'Martes 15 · 11 h', hora: '18:30' }],
  },
  {
    id: 'paso-6', etapa: 'Etapa 7 · Confirmación', titulo: 'Queda pre-agendada y Paula llama para confirmar',
    descripcion: 'Pide la dirección exacta, revisa que esté en CABA o Zona Norte, repite el resumen, invita a quien más participe de la decisión y avisa que Paula la va a llamar. En el CRM la visita queda pre-agendada hasta esa llamada.',
    porque: 'Resolvemos la inmediatez (no se enfría el viernes a la tarde) y mantenemos el filtro de compromiso de la llamada, como propuso Diego el 9 de diciembre.',
    chat: [{ tipo: 'asistente', texto: '¡Buenísimo! ¿Me pasás la dirección exacta? Calle, altura y piso.', hora: '18:30' }, { tipo: 'persona', texto: 'Av. Cabildo 2150, 4° B', hora: '18:31' }, { tipo: 'asistente', texto: 'Listo, Laura. Quedamos el *martes 15 a las 11 h* en Av. Cabildo 2150, 4° B.\nLe paso a Diego todo lo que me contaste para que prepare la reunión para tu caso. Si alguien más participa en la decisión, está bueno que también pueda estar.', hora: '18:31' }, { tipo: 'asistente', texto: 'Paula te va a llamar el *lunes por la mañana* para confirmar la visita. ¡Gracias por tu tiempo!', hora: '18:31', botones: [r('Perfecto'), r('Necesito cambiar algo')] }],
  },
]

export const ESCENARIOS: Escenario[] = [
  { id: 'escenario-video', titulo: 'Mira el video y después coordina', descripcion: 'Toca Ver el video, mira a Diego en su página y vuelve al chat. Los botones siguen ahí: toca Coordinar la visita y arranca la conversación.', chat: [{ tipo: 'asistente', imagen: VIDEO, texto: BIENVENIDA, hora: '18:21', botones: BOTONES_BIENVENIDA, tocado: 'Ver el video' }, { tipo: 'aviso', texto: 'Laura mira el video y vuelve a WhatsApp' }, { tipo: 'persona', texto: 'Coordinar la visita', hora: '18:29' }, { tipo: 'asistente', texto: '¡Genial! Antes de buscar un horario, contame: ¿qué te llevó a pedir la tasación?', hora: '18:29', botones: [l('Ver opciones')] }] },
  { id: 'escenario-llamada', titulo: 'Prefiere que lo llamen', descripcion: 'No todos quieren chatear. El asistente pregunta en qué momento atiende y deja la tarea a Paula con esa franja.', chat: [{ tipo: 'persona', texto: 'Prefiero que me llamen', hora: '18:24' }, { tipo: 'asistente', texto: 'Perfecto. Paula te llama el lunes. ¿En qué momento te queda mejor atender?', hora: '18:24', botones: [r('De 10 a 12 h'), r('De 12 a 14 h')] }, { tipo: 'persona', texto: 'De 12 a 14 h', hora: '18:25' }, { tipo: 'asistente', texto: 'Listo, le aviso a Paula que te llame el lunes entre las 12 y las 14 h. Te va a llamar desde el número de la inmobiliaria.', hora: '18:25' }] },
  { id: 'escenario-audio', titulo: 'Responde con un audio', descripcion: 'El asistente entiende el audio, saca los datos y sigue la conversación como si hubiera tocado una opción.', chat: [{ tipo: 'asistente', texto: '¿Qué te llevó a pedir la tasación?', hora: '18:24', botones: [l('Ver opciones')] }, { tipo: 'persona', texto: 'Audio · 0:38', hora: '18:26' }, { tipo: 'asistente', texto: 'Gracias por contarme. Entiendo que tenés una oferta y querés saber si te conviene. Mirá, una oferta puede parecer buena mirando solo el precio, pero cambia mucho cuando sumás gastos, impuestos y margen de negociación.', hora: '18:26' }, { tipo: 'asistente', texto: '¿Me contás un poquito de la oferta?', hora: '18:26' }] },
  { id: 'escenario-otro-dia', titulo: 'Ninguno de los dos horarios le sirve', descripcion: 'Toca Otro día y elige de una lista con los horarios libres de los próximos días hábiles, siempre entre las 8 y las 17 h.', chat: [{ tipo: 'persona', texto: 'Otro día', hora: '18:30' }, { tipo: 'asistente', texto: 'Sin problema. Estos son los próximos horarios libres:', hora: '18:30', botones: [l('Ver horarios')] }, { tipo: 'lista', titulo: 'Elegí un horario', opciones: ['Jueves 17 · 9 h', 'Jueves 17 · 15 h', 'Viernes 18 · 10 h', 'Viernes 18 · 16 h', 'Lunes 21 · 11 h', 'Ninguno me sirve'], elegida: 2 }, { tipo: 'persona', texto: 'Viernes 18 · 10 h', hora: '18:31' }] },
  { id: 'escenario-zona', titulo: 'La propiedad está fuera de la zona', descripcion: 'Si la dirección no está en CABA ni en Zona Norte, no agenda. Le avisa con honestidad y deja el caso para que Paula vea si hay otra opción.', chat: [{ tipo: 'persona', texto: 'Calle 12 n° 850, La Plata', hora: '18:31' }, { tipo: 'asistente', texto: 'Gracias, Laura. Te cuento que hoy hacemos las tasaciones en CABA y Zona Norte.', hora: '18:31' }, { tipo: 'asistente', texto: 'Le paso tu caso a Paula para que vea si hay alguna forma de ayudarte, y te escribe en su horario.', hora: '18:31' }] },
  { id: 'escenario-delicado', titulo: 'Pregunta algo delicado', descripcion: 'Honorarios, un precio estimado, una queja o el pedido de hablar con una persona: el asistente no improvisa. Pasa la conversación a Paula con todo el historial.', chat: [{ tipo: 'persona', texto: '¿Cuánto cobran de comisión?', hora: '18:27' }, { tipo: 'asistente', texto: 'Buena pregunta. Eso te lo explica Paula con el detalle de tu caso, así no te doy un número que después no aplica.', hora: '18:27' }, { tipo: 'asistente', texto: 'Le dejo tu consulta y te responde el lunes por la mañana. Mientras tanto, si querés, seguimos coordinando la visita.', hora: '18:27', botones: [r('Sigamos'), r('Prefiero esperar a Paula')] }] },
  { id: 'escenario-sin-respuesta', titulo: 'Deja de responder', descripcion: 'Si queda a mitad de camino, un solo recordatorio a las 2 horas, dentro de la conversación abierta. Si no vuelve, sigue la regla de seguimiento de las 24 horas y, por último, la de 3 días.', chat: [{ tipo: 'asistente', texto: '¿Cuál de estos horarios te queda más cómodo?', hora: '18:29', botones: [r('Martes 15 · 11 h'), r('Miércoles 16 · 16 h'), r('Otro día')] }, { tipo: 'aviso', texto: '2 horas sin respuesta' }, { tipo: 'asistente', texto: 'Laura, te dejo los horarios por acá para cuando puedas. Si preferís, Paula te llama.', hora: '20:29', botones: [r('Elegir horario'), r('Prefiero que me llamen')] }, { tipo: 'aviso', texto: 'Lunes 14 · seguimiento de 24 h' }, { tipo: 'aviso', texto: 'Miércoles 16 · último seguimiento' }] },
  { id: 'escenario-24h-con-visita', titulo: 'Pasan 24 horas sin llamada, con la visita pre-agendada', descripcion: 'Si nadie habló por teléfono con la persona en las 24 horas del turno de Paula, sale la plantilla para confirmar la visita. El mensaje no dice que Paula no llamó: le ofrece confirmar por acá. A Paula le queda la tarea marcada como urgente.', chat: [{ tipo: 'aviso', texto: 'Martes 15 · 10:00 · sin llamada registrada' }, { tipo: 'asistente', imagen: VIDEO_VISITA, texto: 'Hola Laura, te escribo para confirmar tu tasación del martes 15 a las 11 h. Mirá, Diego ya está preparando el análisis de tu propiedad con los números de tu caso. ¿Cómo preferís confirmarla?', hora: '10:00', botones: [r('Confirmo la visita'), r('Prefiero que me llamen'), r('Necesito cambiarla')], tocado: 'Confirmo la visita' }, { tipo: 'persona', texto: 'Confirmo la visita', hora: '10:04' }, { tipo: 'asistente', texto: '¡Gracias! Queda confirmada. Diego te espera el martes 15 a las 11 h en Av. Cabildo 2150, 4° B.', hora: '10:04' }] },
  { id: 'escenario-24h-sin-visita', titulo: 'Pasan 24 horas sin llamada y sin visita', descripcion: 'La persona conversó con el asistente pero no eligió horario, y nadie la llamó. Sale la plantilla para retomar la coordinación, con los mismos botones para elegir horario o pedir llamada.', chat: [{ tipo: 'aviso', texto: 'Lunes 14 · 10:00 · sin llamada ni visita' }, { tipo: 'asistente', imagen: VIDEO, texto: 'Hola Laura, quedó pendiente elegir el horario para tu tasación. Mirá, en la visita Diego te muestra cuánto te queda en mano al vender, con gastos e impuestos. ¿Seguimos?', hora: '10:00', botones: [r('Elegir horario'), r('Prefiero que me llamen'), r('Ahora no')], tocado: 'Elegir horario' }, { tipo: 'persona', texto: 'Elegir horario', hora: '10:12' }, { tipo: 'asistente', texto: '¡Genial! ¿Cuál de estos te queda más cómodo?', hora: '10:12', botones: [r('Martes 15 · 11 h'), r('Miércoles 16 · 16 h'), r('Otro día')] }] },
  { id: 'escenario-baja', titulo: 'No quiere seguir', descripcion: 'Con Ya no me interesa o escribiendo BAJA, se cierra la solicitud con ese motivo y no se le escribe más.', chat: [{ tipo: 'persona', texto: 'BAJA', hora: '19:02' }, { tipo: 'asistente', texto: 'Listo, Laura. No te vamos a escribir más. Si en algún momento querés tasar, nos escribís por acá.', hora: '19:02' }] },
  { id: 'escenario-paula-disponible', titulo: 'Paula está disponible', descripcion: 'Si la solicitud entra de lunes a viernes entre las 10 y las 14 h y Paula tiene su botón en Disponible, llega la bienvenida con el video y Paula llama en el momento con el guion completo.', chat: [{ tipo: 'aviso', texto: 'Martes · 11:05' }, { tipo: 'asistente', imagen: VIDEO, texto: 'Hola Laura, recibimos tu solicitud de tasación. Mirá este video corto de Diego; en unos minutos te llama Paula para coordinar.', hora: '11:05', botones: [e('Ver el video')] }, { tipo: 'aviso', texto: 'Paula llama a las 11:08' }] },
]

/** Qué seguimiento sale y cuándo. Las 24 h se cuentan desde que empieza el turno de Paula
 *  siguiente a la solicitud, para que nadie reciba un seguimiento un sábado. */
export const SEGUIMIENTOS: ReglaSeguimiento[] = [
  { momento: 'A las 24 h', condicion: 'Nadie habló por teléfono con la persona y tiene una visita pre-agendada', mensaje: 'Confirmar la visita' },
  { momento: 'A las 24 h', condicion: 'Nadie habló por teléfono con la persona, conversó con el asistente pero no eligió horario', mensaje: 'Retomar la coordinación' },
  { momento: 'A las 24 h', condicion: 'Nadie habló por teléfono con la persona y nunca respondió', mensaje: 'Seguimiento a las 24 horas' },
  { momento: 'A los 3 días', condicion: 'Sigue sin visita y sin responder', mensaje: 'Último seguimiento (después no se le escribe más)' },
  { momento: 'El día antes de la visita, 18 h', condicion: 'Tiene visita, confirmada o pre-agendada', mensaje: 'Recordatorio de la visita' },
  { momento: 'Nunca', condicion: 'Paula ya habló con la persona, pidió BAJA o la solicitud está cerrada', mensaje: 'No sale ningún seguimiento automático' },
]

export const PLANTILLAS: Plantilla[] = [
  { id: 'plantilla-bienvenida', titulo: 'Bienvenida (al recibir la solicitud)', cuando: 'Sale a los pocos minutos de la solicitud, fuera del horario de Paula.', imagen: VIDEO, botones: BOTONES_BIENVENIDA,
    marketing: 'Hola {{nombre}}, ¿cómo estás? Soy el asistente virtual del equipo de Diego Ferreyra.\nRecibimos tu solicitud de tasación. [[Mirá, antes de vender, Diego analiza cuánto dinero te queda realmente en mano, con gastos e impuestos incluidos.]]',
    utilidad: 'Hola {{nombre}}, ¿cómo estás? Soy el asistente virtual del equipo de Diego Ferreyra.\nRecibimos tu solicitud de tasación del {{fecha}}. [[En este video Diego te cuenta cómo es la visita.]]' },
  { id: 'plantilla-confirmar-visita', titulo: 'Confirmar la visita (24 h sin llamada, con visita pre-agendada)', cuando: 'Sale si pasaron 24 h del turno de Paula sin una llamada registrada y la visita sigue pre-agendada.', imagen: VIDEO_VISITA, botones: [r('Confirmo la visita'), r('Prefiero que me llamen'), r('Necesito cambiarla')],
    marketing: 'Hola {{nombre}}, te escribo para confirmar tu tasación del {{día}} a las {{hora}} h. [[Mirá, Diego ya está preparando el análisis de tu propiedad con los números de tu caso.]] ¿Cómo preferís confirmarla?',
    utilidad: 'Hola {{nombre}}, te escribo para confirmar tu tasación del {{día}} a las {{hora}} h. ¿Cómo preferís confirmarla?' },
  { id: 'plantilla-retomar', titulo: 'Retomar la coordinación (24 h sin llamada, sin visita)', cuando: 'Sale si pasaron 24 h del turno de Paula sin una llamada registrada, la persona conversó con el asistente y no eligió horario.', imagen: VIDEO, botones: [r('Elegir horario'), r('Prefiero que me llamen'), r('Ahora no')],
    marketing: 'Hola {{nombre}}, quedó pendiente elegir el horario para tu tasación. [[Mirá, en la visita Diego te muestra cuánto te queda en mano al vender, con gastos e impuestos.]] ¿Seguimos?',
    utilidad: 'Hola {{nombre}}, quedó pendiente elegir el horario para tu solicitud de tasación del {{fecha}}. ¿Seguimos?' },
  { id: 'plantilla-24h', titulo: 'Seguimiento a las 24 horas (nunca respondió)', cuando: 'Sale si pasaron 24 h del turno de Paula, nadie habló con la persona y nunca respondió. Nunca entre las 21 y las 9 h.', imagen: 'Lo que te queda en mano · 1 min', botones: BOTONES_BIENVENIDA,
    marketing: 'Hola {{nombre}}, te escribo por la tasación que pediste.\n[[Muchos propietarios descubren en la tasación que les puede quedar bastante más en mano de lo que pensaban.]] ¿La coordinamos?',
    utilidad: 'Hola {{nombre}}, te escribo por la tasación que pediste el {{fecha}}.\n[[Todavía está pendiente de coordinar.]] ¿La coordinamos?' },
  { id: 'plantilla-recordatorio', titulo: 'Recordatorio el día antes de la visita', cuando: 'Sale a las 18 h del día anterior a la visita.', imagen: VIDEO_VISITA, botones: [r('Confirmo'), r('Necesito cambiarla')],
    marketing: 'Hola {{nombre}}, te recuerdo la visita de tasación con Diego Ferreyra: {{día}} a las {{hora}} h en {{dirección}}.\n[[Mirá el video y vas a saber todo lo que te vamos a mostrar.]] ¿La confirmás?',
    utilidad: 'Hola {{nombre}}, te recuerdo la visita de tasación con Diego Ferreyra: {{día}} a las {{hora}} h en {{dirección}}.\n[[En el video está lo que vamos a ver en la visita.]] ¿La confirmás?' },
  { id: 'plantilla-3-dias', titulo: 'Último seguimiento a los 3 días', cuando: 'Sale a los 3 días de la solicitud si la persona nunca respondió. Es el último mensaje automático.', imagen: 'Diego · un caso real · 1 min', botones: [e('Ver el video'), r('Coordinar la visita'), r('Ya no me interesa')],
    marketing: 'Hola {{nombre}}, último mensaje por tu tasación.\n[[Mirá este caso: un propietario terminó con más de 16.000 dólares extra en mano por cómo se armó la venta.]] Si querés, la coordinamos.',
    utilidad: 'Hola {{nombre}}, tu solicitud de tasación del {{fecha}} sigue abierta.\n[[Si querés, la coordinamos; si no, la cerramos.]]' },
]

export const SITUACIONES: [string, string, string][] = [
  ['Ya está publicada y no se vende', 'A', 'Entiende que quiera saber qué pasa, explica que no siempre es el precio (también publicidad y exposición) y que Diego analiza eso antes de decidir bajar el precio.'],
  ['Vendo para comprar otra', 'B', 'Le dice que es un lindo proyecto, que importa saber cuánto le queda al vender porque de eso depende lo que pueda comprar, y que Diego coordina operaciones de venta y compra. Pregunta si ya vio algo que le guste.'],
  ['Solo quiero saber cuánto vale', 'C', 'Le dice que está perfecto, que mucha gente consulta antes de decidir, y que conocer el valor y lo que le queda le sirve para evaluar alternativas sin decidir nada ahora.'],
  ['Me hicieron una oferta', 'D', 'Explica que una oferta puede parecer buena mirando solo el precio, pero cambia al sumar gastos, impuestos y margen de negociación. Le pide que le cuente un poco de la oferta.'],
  ['Quiero vender (sin apuro)', 'E', 'Le da la razón en que es una decisión importante y explica que Diego trabaja con comparables y escenarios de precio para decidir con fundamento, sin apurarse.'],
  ['Es una herencia', 'F', 'Le dice que en esos casos es clave que todos tengan la misma información de valores y costos, y que Diego ayuda a organizar el proceso.'],
  ['Escribe que tuvo una mala experiencia', 'G', 'Pregunta qué pasó, escucha, y cuenta que durante la venta reciben un informe cada quince días para no tener que estar detrás de la inmobiliaria.'],
  ['Escribe que le interesan los impuestos', 'H', 'Confirma que muchos propietarios lo desconocen, que Diego analiza qué impuestos y gastos corresponden y qué alternativas legales hay, y que eso lo ve en la tasación.'],
]

export const REGLAS: [string, string][] = [
  ['Cuándo se activa', 'Paula cuenta como disponible solo si su botón está en Disponible y es lunes a viernes de 10 a 14 h. Fuera de eso, y en feriados, se activa el flujo. A las 14 h el botón se apaga solo.'],
  ['Horarios que ofrece', 'Solo los horarios libres de la agenda de Diego, de lunes a viernes de 8 a 17 h. Primero los dos más cercanos; con Otro día, el resto.'],
  ['Zona', 'Solo agenda en CABA y Zona Norte. Fuera de esa zona pasa el caso a Paula.'],
  ['Si no entiende o preguntan algo delicado', 'Honorarios, precios, quejas o pedido de hablar con una persona: avisa que Paula responde en su horario y marca la conversación en el CRM. Nunca inventa precios ni horarios.'],
  ['Cómo habla', 'Con voseo, frases cortas y de igual a igual, como Diego en sus videos. Dice desde el primer mensaje que es el asistente del equipo.'],
  ['Desde dónde sale', 'Desde el WhatsApp de la plataforma, el mismo número que hoy manda el video de bienvenida. Si el mensaje de marketing no llega, sale solo su versión de utilidad.'],
  ['Lo que vamos a medir', 'Cuántos ven el video, cuántos responden, cuántos pre-agendan solos, cuántos piden llamada, cuántos confirma Paula y cuántas tasaciones se hacen.'],
]

export const DECIDIDO = [
  'La visita queda pre-agendada y Paula la confirma con una llamada. Así se mantiene el filtro de compromiso.',
  'El sistema ofrece horarios de visita de lunes a viernes de 8 a 17 h, según la agenda libre de Diego.',
  'Las tasaciones son en CABA y Zona Norte.',
  'El último seguimiento sale a los 3 días.',
  'Todo sale desde el WhatsApp de la plataforma, el mismo número que ya manda el video de bienvenida.',
]
export const POR_CONFIRMAR = [
  '¿Los textos de cada etapa te suenan bien con tu forma de hablar y con el guion de Paula?',
  '¿Ofrecemos también sábados, o solo días hábiles?',
]

/** Ítems sobre los que se puede comentar, en el orden de la página. El último es el comentario general. */
export const ITEMS_COMENTABLES: readonly string[] = [
  ...PASOS.map((p) => p.id),
  ...ESCENARIOS.map((x) => x.id),
  'seguimientos',
  ...PLANTILLAS.map((p) => p.id),
  'situaciones',
  'reglas',
  'decidido',
  'general',
]
