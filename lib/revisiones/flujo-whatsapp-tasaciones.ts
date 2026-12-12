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
  id: string; titulo: string; cuando: string; imagen?: string; botones: Boton[]
  /** Texto de marketing y de utilidad. Lo que va entre [[ ]] es la única diferencia (la frase de venta). */
  marketing: string; utilidad: string
}
/** Una plantilla de la versión 1 que se sacó por un comentario de Diego. Se sigue mostrando, tachada,
 *  para que su comentario no quede huérfano y vea que se tuvo en cuenta. */
export interface PlantillaQuitada { id: string; titulo: string; porque: string }
/** Un cambio de la versión 2 y la sección de la página donde se ve. */
export interface Cambio { titulo: string; detalle: string; seccion: string }
export interface ReglaSeguimiento { momento: string; condicion: string; mensaje: string }

const r = (texto: string): Boton => ({ texto, tipo: 'respuesta' })
const e = (texto: string): Boton => ({ texto, tipo: 'enlace' })
const l = (texto: string): Boton => ({ texto, tipo: 'lista' })

export const REVISION = 'flujo-whatsapp-tasaciones' as const

/** Versión de la propuesta. La 2 incorpora los comentarios de Diego del 12 de diciembre. */
export const VERSION = { numero: 2, fecha: '12 de diciembre' } as const

/** Lo que cambió de la versión 1 a la 2, con la sección donde se ve. */
export const CAMBIOS: Cambio[] = [
  { titulo: 'El asistente no nombra días ni horarios, ni confirma visitas', detalle: 'Pregunta cuándo le gustaría la visita y pide la dirección. No dice qué días ni en qué horario visitás: avisa que Paula revisa tu agenda y lo llama para confirmarlo. Ya no hay visitas a medio agendar.', seccion: 'conversacion' },
  { titulo: 'Menos videos y menos mensajes', detalle: 'Se sacaron las plantillas de retomar y del seguimiento de 24 h. El video va solo en la bienvenida y en el mensaje de las 24 h, que lleva uno de Instagram distinto. El de 2 h, el de 3 días y el recordatorio van sin video, y cada seguimiento dice algo distinto para que no se repita.', seccion: 'seguimientos' },
  { titulo: 'Cuando va a llamar Paula, el asistente deja de conversar', detalle: 'Si preguntan por honorarios, la conversación termina ahí. Después de pasarle el caso a Paula, solo repite que ella llama.', seccion: 'escenarios' },
  { titulo: 'Menos opciones y menos preguntas', detalle: 'Salieron "Me hicieron una oferta" y "Es una herencia" del menú. Antes de coordinar dice "Perfecto, vamos a coordinar. Antes te pregunto…" y hace 2 preguntas como máximo.', seccion: 'conversacion' },
  { titulo: 'Tus textos', detalle: 'Bienvenida, aporte de valor, situaciones A, B y E, fuera de zona, audio con oferta y BAJA, con tus palabras. La situación F la reescribimos porque no se entendía.', seccion: 'situaciones' },
  { titulo: 'Reglas nuevas', detalle: 'Tu horario de visitas, de lunes a sábado de 9 a 18 h con excepciones, lo usa Paula al confirmar; el asistente no lo dice. Cada seguimiento queda registrado para medirlo.', seccion: 'reglas' },
]

export const RECORRIDO = [
  { n: '1', titulo: 'Bienvenida', detalle: 'Imagen del video', quien: 'asistente' },
  { n: '2', titulo: '¿Qué te llevó?', detalle: 'Descubrimiento', quien: 'asistente' },
  { n: '3', titulo: 'Elige o cuenta', detalle: 'Su situación', quien: 'persona' },
  { n: '4', titulo: 'Aporte de valor', detalle: 'Según la situación', quien: 'asistente' },
  { n: '5', titulo: 'Dos preguntas', detalle: 'Como máximo', quien: 'persona' },
  { n: '6', titulo: '¿Cuándo te gustaría?', detalle: 'Sin nombrar días ni horarios', quien: 'asistente' },
  { n: '7', titulo: 'Dirección', detalle: 'Y el caso pasa a Paula', quien: 'persona' },
  { n: '8', titulo: 'Paula confirma', detalle: 'Llama con la agenda de Diego', quien: 'paula' },
] as const

const BIENVENIDA = '¡Hola, Laura! 👋 Soy el asistente virtual de Diego Ferreyra. Paula te llamará para coordinar. Mientras tanto, mirá cómo ahorrar miles de dólares al vender. 💰👇'
const BOTONES_BIENVENIDA = [e('Ver el video'), r('Coordinar la visita'), r('Prefiero que me llamen')]
const VIDEO = 'Diego · cómo trabajamos · 2 min'
const VIDEO_INSTAGRAM = 'Video de Instagram de Diego (por elegir)'
const VIDEO_24H = 'Hola Laura, ¿cómo estás? Te comparto este video corto de Diego con algo que conviene saber antes de vender. Paula te va a llamar por tu tasación.\nSi ya no te interesa, tocá Ya no me interesa o escribí BAJA y no te escribimos más.'
const BOTONES_24H = [e('Ver el video'), r('Ya no me interesa')]
const PREGUNTA_DIA = '¿Cuándo te gustaría que Diego vaya a ver la propiedad?'
const CIERRE_PAULA = 'Paula revisa la agenda de Diego y te llama para confirmarlo. ¡Gracias por tu tiempo!'

export const PASOS: Paso[] = [
  {
    id: 'paso-1', etapa: 'Etapa 1 del guion · Apertura', titulo: 'Bienvenida a los pocos minutos',
    descripcion: 'Llega como plantilla, porque es el primer mensaje que le mandamos. Saluda por el nombre, dice que es el asistente virtual de Diego, avisa que Paula va a llamar y muestra el video con una imagen grande. Con Coordinar la visita, la persona adelanta por acá lo que Paula necesita, así la llamada es corta. Con Prefiero que me llamen, solo elige en qué franja atiende.',
    porque: 'Ver el video abre la página personal de esa persona, la misma que la plataforma ya usa hoy, así seguimos sabiendo quién vio el video y cuánto. Que el video se reproduzca dentro del chat es una de las dudas que quedan abajo.',
    chat: [{ tipo: 'aviso', texto: 'Hoy' }, { tipo: 'asistente', imagen: VIDEO, texto: BIENVENIDA, hora: '18:21', botones: BOTONES_BIENVENIDA, tocado: 'Coordinar la visita' }, { tipo: 'persona', texto: 'Coordinar la visita', hora: '18:24' }],
  },
  {
    id: 'paso-2', etapa: 'Etapa 2 · Descubrimiento', titulo: 'Primero escucha, con menos opciones',
    descripcion: 'Igual que Paula, el asistente no arranca con preguntas de formulario. Pregunta qué la llevó a pedir la tasación y le da cinco opciones para tocar. También puede escribir o mandar un audio; si cuenta que le hicieron una oferta o que es una herencia, el asistente igual entiende el caso.',
    porque: 'Una pregunta abierta sola cuesta contestarla en el celular. Con pocas opciones, la persona responde en un toque y el sistema sabe qué camino seguir.',
    chat: [{ tipo: 'asistente', texto: '¡Genial! Contame un poquito: ¿qué te llevó a pedir la tasación?\nPodés elegir una opción o escribirme con tus palabras.', hora: '18:24', botones: [l('Ver opciones')] }, { tipo: 'lista', titulo: '¿Qué te llevó a pedir la tasación?', opciones: ['Quiero vender', 'Ya está publicada y no se vende', 'Vendo para comprar otra', 'Solo quiero saber cuánto vale', 'Otro motivo'], elegida: 1 }],
  },
  {
    id: 'paso-3', etapa: 'Etapa 3 · Conexión y aporte de valor', titulo: 'Responde a su situación con el argumento de Diego',
    descripcion: 'Laura eligió que la tiene publicada y no se vende. El asistente usa el argumento de la situación A, con las palabras de Diego, en mensajes cortos, y hace una sola pregunta que tiene sentido para ese caso.',
    porque: 'Es el momento en que la persona siente "entendieron mi situación". Los mensajes cortos se leen completos; un bloque largo se saltea.',
    chat: [{ tipo: 'persona', texto: 'Ya está publicada y no se vende', hora: '18:25' }, { tipo: 'asistente', texto: 'Claro, después de un tiempo publicada es lógico querer entender qué está pasando.', hora: '18:25' }, { tipo: 'asistente', texto: 'Mirá, muchas veces se piensa que el único problema es el precio, pero muchas veces es que no la ve la cantidad de compradores adecuada, por falta de inversión de la inmobiliaria. Diego analiza justamente esos factores.', hora: '18:25' }, { tipo: 'asistente', texto: '¿Hace cuánto la tenés publicada?', hora: '18:25' }, { tipo: 'persona', texto: 'Hace como 6 meses, y me dicen que baje el precio', hora: '18:27' }, { tipo: 'asistente', texto: 'Antes de bajarlo, está bueno que tengas información para evaluar si realmente hace falta.', hora: '18:27' }],
  },
  {
    id: 'paso-4', etapa: 'Etapa 4 · Calificación sin interrogar', titulo: 'Dos preguntas como máximo',
    descripcion: 'Antes de preguntar, dice que van a coordinar, así la persona sabe para qué son las preguntas. Hace dos como máximo, y si el formulario ya trajo el dato, no lo vuelve a pedir.',
    porque: 'Más de dos preguntas se siente como un interrogatorio. Cada respuesta queda guardada en el CRM para medir qué tan calificada viene cada solicitud.',
    chat: [{ tipo: 'asistente', texto: 'Perfecto, vamos a coordinar. Antes te pregunto: ¿cómo te imaginás los tiempos para hacer ese cambio?', hora: '18:27', botones: [r('En los próximos 3 meses'), r('Entre 3 y 6 meses'), r('Todavía no lo sé')], tocado: 'En los próximos 3 meses' }, { tipo: 'persona', texto: 'En los próximos 3 meses', hora: '18:28' }, { tipo: 'asistente', texto: '¿Y cuántos ambientes tiene la propiedad?', hora: '18:28', botones: [r('1 o 2'), r('3'), r('4 o más')], tocado: '3' }, { tipo: 'persona', texto: '3', hora: '18:28' }],
  },
  {
    id: 'paso-5', etapa: 'Etapas 5 y 6 · Propuesta de valor y transición a la visita', titulo: 'Pregunta cuándo le gustaría, sin nombrar días ni horarios',
    descripcion: 'Resume en un mensaje lo que gana con la visita y pregunta cuándo le gustaría que Diego vaya. No nombra días ni horarios, tampoco los de Diego: anota lo que diga la persona y la agenda la maneja Paula.',
    porque: 'La agenda de Diego es complicada: cualquier día u horario que diga el asistente puede no servir. Así la persona dice su preferencia y Paula la confirma con la agenda real.',
    chat: [{ tipo: 'asistente', texto: 'Por lo que me contás, te va a servir mucho reunirte con Diego. Además del mejor valor de venta, estudia cuánto te quedaría en mano y con qué propiedades competís. La tasación es presencial y sin costo.', hora: '18:28' }, { tipo: 'asistente', texto: PREGUNTA_DIA, hora: '18:29' }, { tipo: 'persona', texto: 'El martes o el miércoles a la mañana', hora: '18:30' }],
  },
  {
    id: 'paso-6', etapa: 'Etapa 7 · Paula confirma', titulo: 'Pide la dirección y le pasa el caso a Paula',
    descripcion: 'Pide la dirección exacta, revisa la zona y avisa que Paula llama para confirmar. No dice que la visita quedó agendada y, desde ahí, deja de conversar: si la persona escribe algo más, le repite que Paula la llama.',
    porque: 'La visita la confirma siempre Paula hablando con la persona. El asistente solo resuelve la inmediatez para que la solicitud no se enfríe el viernes a la tarde.',
    chat: [{ tipo: 'asistente', texto: '¡Buenísimo! ¿Me pasás la dirección exacta? Calle, altura y piso.', hora: '18:30' }, { tipo: 'persona', texto: 'Av. Cabildo 2150, 4° B', hora: '18:31' }, { tipo: 'asistente', texto: `Gracias, Laura. Ya le paso a Paula lo que me contaste y la dirección.\n${CIERRE_PAULA}`, hora: '18:31' }],
  },
]

export const ESCENARIOS: Escenario[] = [
  { id: 'escenario-video', titulo: 'Mira el video y después coordina', descripcion: 'Toca Ver el video, mira a Diego en su página y vuelve al chat. Los botones siguen ahí: toca Coordinar la visita y arranca la conversación.', chat: [{ tipo: 'asistente', imagen: VIDEO, texto: BIENVENIDA, hora: '18:21', botones: BOTONES_BIENVENIDA, tocado: 'Ver el video' }, { tipo: 'aviso', texto: 'Laura mira el video y vuelve a WhatsApp' }, { tipo: 'persona', texto: 'Coordinar la visita', hora: '18:29' }, { tipo: 'asistente', texto: '¡Genial! Contame un poquito: ¿qué te llevó a pedir la tasación?', hora: '18:29', botones: [l('Ver opciones')] }] },
  { id: 'escenario-llamada', titulo: 'Prefiere que lo llamen', descripcion: 'No todos quieren chatear. El asistente pregunta en qué momento del día atiende, ahora con tres franjas como pediste, y le deja la tarea a Paula. No dice qué día llama. La de 14 a 16 h está en duda: ver abajo.', chat: [{ tipo: 'persona', texto: 'Prefiero que me llamen', hora: '18:24' }, { tipo: 'asistente', texto: 'Perfecto, le aviso a Paula para que te llame. ¿En qué momento del día te queda mejor atender?', hora: '18:24', botones: [r('De 10 a 12 h'), r('De 12 a 14 h'), r('De 14 a 16 h')] }, { tipo: 'persona', texto: 'De 12 a 14 h', hora: '18:25' }, { tipo: 'asistente', texto: 'Listo, le paso a Paula que te llame entre las 12 y las 14 h. Te va a llamar desde el número de la inmobiliaria.', hora: '18:25' }] },
  { id: 'escenario-audio', titulo: 'Responde con un audio: le hicieron una oferta', descripcion: 'El asistente entiende el audio y hace preguntas concretas: en cuánto está publicada y de cuánto fue la oferta. Cuando responde, le pregunta qué piensa.', chat: [{ tipo: 'asistente', texto: '¿Qué te llevó a pedir la tasación?', hora: '18:24', botones: [l('Ver opciones')] }, { tipo: 'persona', texto: 'Audio · 0:38', hora: '18:26' }, { tipo: 'asistente', texto: 'Gracias por contarme. Entiendo que te hicieron una oferta. ¿En cuánto tenés publicada la propiedad y de cuánto fue la oferta?', hora: '18:26' }, { tipo: 'persona', texto: 'Está publicada en 180 mil y me ofrecieron 160', hora: '18:28' }, { tipo: 'asistente', texto: '¿Y vos qué pensás?', hora: '18:28' }] },
  { id: 'escenario-otro-dia', titulo: 'Pide un día que Diego no suele visitar', descripcion: 'Como el asistente no dice qué días visita Diego, la persona puede pedir cualquiera, por ejemplo un domingo. Lo anota igual, sin decirle que sí ni que no: Paula lo ve con la agenda de Diego, que puede hacer una excepción si el caso lo vale.', chat: [{ tipo: 'asistente', texto: PREGUNTA_DIA, hora: '18:29' }, { tipo: 'persona', texto: '¿Puede ser un domingo a la tarde? En la semana trabajo', hora: '18:30' }, { tipo: 'asistente', texto: 'Lo anoto, Laura. Paula lo revisa con la agenda de Diego y te llama para confirmarlo. ¿Me pasás la dirección exacta?', hora: '18:30' }] },
  { id: 'escenario-zona', titulo: 'La propiedad está fuera de la zona', descripcion: 'Si la dirección no está en CABA ni en Zona Norte, no la descarta: le avisa con las palabras de Diego y le pasa el teléfono a Paula.', chat: [{ tipo: 'persona', texto: 'Calle 12 n° 850, La Plata', hora: '18:31' }, { tipo: 'asistente', texto: 'Gracias, Laura. Hoy trabajamos principalmente en CABA y Zona Norte. Igual le paso tu teléfono a Paula para que vea cómo podemos ayudarte, y te escribe en su horario.', hora: '18:31' }] },
  { id: 'escenario-delicado', titulo: 'Pregunta por los honorarios', descripcion: 'El asistente no sigue coordinando: avisa que Paula lo explica y termina la conversación. Si la persona vuelve a escribir, solo le repite que Paula la llama. Lo mismo con un precio estimado, una queja o el pedido de hablar con una persona.', chat: [{ tipo: 'persona', texto: '¿Cuánto cobran de comisión?', hora: '18:27' }, { tipo: 'asistente', texto: 'Eso te lo explica Paula con el detalle de tu caso. Le paso tu consulta y te llama.', hora: '18:27' }, { tipo: 'persona', texto: '¿Pero más o menos cuánto es?', hora: '18:28' }, { tipo: 'asistente', texto: 'Paula te llama y te lo explica. ¡Gracias, Laura!', hora: '18:28' }] },
  { id: 'escenario-sin-respuesta', titulo: 'Deja de responder', descripcion: 'Si queda a mitad de camino, un solo recordatorio a las 2 horas, dentro de la conversación abierta y sin video. Si no vuelve, sale el mensaje de las 24 horas y, por último, el de 3 días, sin video. Cada uno dice algo distinto.', chat: [{ tipo: 'asistente', texto: PREGUNTA_DIA, hora: '18:29' }, { tipo: 'aviso', texto: '2 horas sin respuesta' }, { tipo: 'asistente', texto: 'Laura, cuando puedas me contás cuándo te gustaría la visita. Si preferís, Paula te llama.', hora: '20:29', botones: [r('Prefiero que me llamen')] }, { tipo: 'aviso', texto: 'Martes 15 · mensaje de las 24 h' }, { tipo: 'aviso', texto: 'Jueves 17 · último seguimiento' }] },
  { id: 'escenario-24h-con-visita', titulo: 'Pasan 24 horas y Paula todavía no habló con la persona', descripcion: 'La persona ya dijo qué día le queda mejor y dio la dirección, pero nadie la llamó en las 24 horas del turno de Paula. No se le confirma nada por WhatsApp: sale un video de Instagram de Diego, distinto al de bienvenida y con otro texto, y a Paula le queda la tarea marcada como urgente.', chat: [{ tipo: 'aviso', texto: 'Martes 15 · 10:00 · sin llamada registrada' }, { tipo: 'asistente', imagen: VIDEO_INSTAGRAM, texto: VIDEO_24H, hora: '10:00', botones: BOTONES_24H }, { tipo: 'aviso', texto: 'Paula llama, confirma con la agenda de Diego y registra la visita' }] },
  { id: 'escenario-24h-sin-visita', titulo: 'Pasan 24 horas y todavía no dijo qué día', descripcion: 'La persona conversó con el asistente pero no llegó a decir cuándo le gustaría la visita, y nadie la llamó. Sale el mismo mensaje de las 24 horas: el video de Instagram, no el de bienvenida otra vez. Es el último video que recibe. Si responde, el asistente anota lo que pide y la dirección y se los pasa a Paula.', chat: [{ tipo: 'aviso', texto: 'Martes 15 · 10:00 · sin llamada' }, { tipo: 'asistente', imagen: VIDEO_INSTAGRAM, texto: VIDEO_24H, hora: '10:00', botones: BOTONES_24H }, { tipo: 'persona', texto: '¿Puede ser el jueves a la tarde?', hora: '10:12' }, { tipo: 'asistente', texto: 'Lo anoto, Laura. ¿Me pasás la dirección exacta? Calle, altura y piso.', hora: '10:12' }, { tipo: 'persona', texto: 'Av. Cabildo 2150, 4° B', hora: '10:14' }, { tipo: 'asistente', texto: 'Gracias, Laura. Paula revisa la agenda de Diego y te llama para confirmarlo.', hora: '10:14' }] },
  { id: 'escenario-baja', titulo: 'No quiere seguir', descripcion: 'Los mensajes de las 24 h y de los 3 días le avisan que, si ya no le interesa, puede tocar Ya no me interesa o escribir BAJA. Se cierra la solicitud con ese motivo y no se le escribe más.', chat: [{ tipo: 'asistente', texto: 'Si ya no te interesa, tocá Ya no me interesa o escribí BAJA y no te escribimos más.', hora: '10:00' }, { tipo: 'persona', texto: 'BAJA', hora: '19:02' }, { tipo: 'asistente', texto: 'Listo, Laura. No te vamos a escribir más. Si en algún momento querés tasar, nos escribís por acá.', hora: '19:02' }] },
  { id: 'escenario-paula-disponible', titulo: 'Paula está disponible', descripcion: 'Si la solicitud entra de lunes a viernes entre las 10 y las 14 h y Paula tiene su botón en Disponible, llega la bienvenida con el video y Paula llama en el momento con el guion completo.', chat: [{ tipo: 'aviso', texto: 'Martes · 11:05' }, { tipo: 'asistente', imagen: VIDEO, texto: BIENVENIDA, hora: '11:05', botones: [e('Ver el video')] }, { tipo: 'aviso', texto: 'Paula llama a las 11:08' }] },
]

/** Qué seguimiento sale y cuándo. Las 24 h se cuentan desde que empieza el turno de Paula
 *  siguiente a la solicitud. Cada uno queda registrado en el CRM para medirlo. */
export const SEGUIMIENTOS: ReglaSeguimiento[] = [
  { momento: 'A las 2 h', condicion: 'Quedó a mitad de la conversación con el asistente', mensaje: 'Un recordatorio dentro del chat, sin video' },
  { momento: 'A las 24 h', condicion: 'Paula todavía no habló por teléfono con la persona, haya dicho o no qué día le queda mejor', mensaje: 'Video de Instagram de Diego, distinto al de bienvenida y con otro texto. Es el último video. No confirma nada; Paula sigue con la llamada' },
  { momento: 'A los 3 días', condicion: 'Sigue sin visita confirmada y Paula no pudo hablar con la persona', mensaje: 'Último seguimiento, solo texto, con la opción de escribir BAJA (después no se le escribe más)' },
  { momento: 'El día antes de la visita, 18 h', condicion: 'Paula ya confirmó la visita por teléfono', mensaje: 'Recordatorio de la visita, sin video y sin pedir confirmación' },
  { momento: 'Nunca', condicion: 'Paula ya habló con la persona, preguntó por honorarios, pidió BAJA o la solicitud está cerrada', mensaje: 'No sale ningún seguimiento automático' },
]

export const PLANTILLAS: Plantilla[] = [
  { id: 'plantilla-bienvenida', titulo: 'Bienvenida (al recibir la solicitud)', cuando: 'Sale a los pocos minutos de la solicitud. El texto es el que propuso Diego.', imagen: VIDEO, botones: BOTONES_BIENVENIDA,
    marketing: '¡Hola, {{nombre}}! 👋 Soy el asistente virtual de Diego Ferreyra. Paula te llamará para coordinar. [[Mientras tanto, mirá cómo ahorrar miles de dólares al vender. 💰👇]]',
    utilidad: '¡Hola, {{nombre}}! 👋 Soy el asistente virtual de Diego Ferreyra. Paula te llamará para coordinar tu solicitud de tasación del {{fecha}}. [[En este video Diego te cuenta cómo es la visita.]]' },
  { id: 'plantilla-confirmar-visita', titulo: 'Video de Instagram a las 24 h (reemplaza a "Confirmar la visita")', cuando: 'Sale si pasaron 24 h del turno de Paula sin una llamada registrada. Es el único mensaje de las 24 h y no confirma ninguna visita.', imagen: VIDEO_INSTAGRAM, botones: BOTONES_24H,
    marketing: 'Hola {{nombre}}, ¿cómo estás? [[Te comparto este video corto de Diego con algo que conviene saber antes de vender.]] Paula te va a llamar por tu tasación.\nSi ya no te interesa, tocá Ya no me interesa o escribí BAJA y no te escribimos más.',
    utilidad: 'Hola {{nombre}}, sobre tu solicitud de tasación del {{fecha}}: [[en este video Diego te cuenta cómo trabaja.]] Paula te va a llamar.\nSi ya no te interesa, tocá Ya no me interesa o escribí BAJA y no te escribimos más.' },
  { id: 'plantilla-recordatorio', titulo: 'Recordatorio el día antes de la visita', cuando: 'Sale a las 18 h del día anterior, solo si Paula ya confirmó la visita por teléfono. Sin video y sin pedir confirmación.', botones: [r('Perfecto'), r('Necesito cambiarla')],
    marketing: 'Hola {{nombre}}, te recuerdo la visita de tasación con Diego Ferreyra: {{día}} a las {{hora}} h en {{dirección}}. [[Diego va a llevar el análisis de tu propiedad con los números de tu caso.]]',
    utilidad: 'Hola {{nombre}}, te recuerdo la visita de tasación con Diego Ferreyra: {{día}} a las {{hora}} h en {{dirección}}. [[Si necesitás cambiarla, avisanos por acá.]]' },
  { id: 'plantilla-3-dias', titulo: 'Último seguimiento a los 3 días', cuando: 'Sale a los 3 días, contados como las 24 h, si sigue sin visita confirmada y Paula no pudo hablar con la persona. Es el último mensaje automático y va sin video, porque ya recibió dos.', botones: [r('Prefiero que me llamen'), r('Ya no me interesa')],
    marketing: 'Hola {{nombre}}, último mensaje por tu tasación.\n[[Un propietario terminó con más de 16.000 dólares extra en mano por cómo se armó la venta.]] Paula te sigue buscando para coordinarla. Si ya no te interesa, tocá Ya no me interesa o escribí BAJA.',
    utilidad: 'Hola {{nombre}}, tu solicitud de tasación del {{fecha}} sigue abierta.\n[[Paula te sigue buscando para coordinarla.]] Si ya no te interesa, tocá Ya no me interesa o escribí BAJA.' },
]

/** Plantillas de la versión 1 que se sacaron. Sus ids no cambian: ahí están los comentarios de Diego. */
export const PLANTILLAS_QUITADAS: PlantillaQuitada[] = [
  { id: 'plantilla-retomar', titulo: 'Retomar la coordinación (24 h sin llamada, sin visita)', porque: 'Mandar más videos era invasivo. A las 24 h sale un solo mensaje para todos: el video de Instagram.' },
  { id: 'plantilla-24h', titulo: 'Seguimiento a las 24 horas (nunca respondió)', porque: 'Mismo motivo: lo reemplaza el único mensaje de las 24 h, con el video de Instagram.' },
]

export const SITUACIONES: [string, string, string][] = [
  ['Ya está publicada y no se vende', 'A', 'Entiende que quiera saber qué pasa y explica que no siempre es el precio: también falla la publicidad y falta inversión de la inmobiliaria para que la vean muchos potenciales compradores. Diego analiza eso.'],
  ['Vendo para comprar otra', 'B', 'Le dice que es un lindo proyecto y que, en este caso, lo que importa es hacer 2 excelentes operaciones ahorrando miles de dólares en impuestos: vender al mejor precio y comprar la propiedad de sus sueños a un buen precio.'],
  ['Solo quiero saber cuánto vale', 'C', 'Le dice que está perfecto, que mucha gente consulta antes de decidir, y que conocer el valor y lo que le queda le sirve para evaluar alternativas sin decidir nada ahora.'],
  ['Escribe que le hicieron una oferta (ya no es una opción del menú)', 'D', 'Pregunta en cuánto tiene publicada la propiedad y de cuánto fue la oferta. Cuando responde, le pregunta: "¿Y vos qué pensás?".'],
  ['Quiero vender (sin apuro)', 'E', 'Le da la razón en que es una decisión importante y explica que Diego trabaja con comparables y escenarios de precio para decidir con fundamento, sin apurarse. Lo importante es cuánto le queda en mano.'],
  ['Escribe que es una herencia (ya no es una opción del menú)', 'F', 'Le dice que en una herencia suelen decidir varios herederos, y que ayuda mucho que todos conozcan el mismo valor de la propiedad y lo que cuesta venderla, así se ponen de acuerdo más rápido. Diego ayuda a ordenar el proceso.'],
  ['Escribe que tuvo una mala experiencia', 'G', 'Pregunta qué pasó, escucha, y cuenta que durante la venta reciben un informe cada quince días para no tener que estar detrás de la inmobiliaria.'],
  ['Escribe que le interesan los impuestos', 'H', 'Confirma que muchos propietarios lo desconocen, que Diego analiza qué impuestos y gastos corresponden y qué alternativas legales hay, y que eso lo ve en la tasación.'],
]

export const REGLAS: [string, string][] = [
  ['Cuándo se activa', 'Paula cuenta como disponible solo si su botón está en Disponible y es lunes a viernes de 10 a 14 h. Fuera de eso, y en feriados, se activa el flujo. A las 14 h el botón se apaga solo.'],
  ['Día y horario de la visita', 'El asistente no nombra días ni horarios, tampoco los de Diego, y no confirma visitas. Pregunta cuándo le gustaría a la persona, anota lo que diga y Paula lo confirma por teléfono con la agenda de Diego. Solo para Paula: Diego visita de lunes a sábado de 9 a 18 h, y puede hacer una excepción si el caso lo vale.'],
  ['Cuándo va un video', 'Solo en dos mensajes: la bienvenida y el de las 24 h, que lleva un video de Instagram distinto. El recordatorio de 2 h, el de 3 días, el de la visita y las respuestas del asistente van sin video. Cada seguimiento dice algo distinto, para que no se sienta repetido.'],
  ['Zona', 'Trabajamos principalmente en CABA y Zona Norte. Fuera de esa zona no se descarta: el teléfono pasa a Paula para que vea cómo ayudar.'],
  ['Cuando va a llamar Paula', 'Si preguntan por honorarios, la conversación termina ahí. Con un precio, una queja o el pedido de hablar con una persona, igual. Después de pasarle el caso a Paula, el asistente ya no conversa: solo repite que ella llama. Nunca inventa precios ni horarios.'],
  ['Cómo habla', 'Con voseo, frases cortas y de igual a igual, como Diego en sus videos. Dice desde el primer mensaje que es el asistente virtual de Diego. En la calificación hace 2 preguntas como máximo.'],
  ['Desde dónde sale', 'Desde el WhatsApp de la plataforma, el mismo número que hoy manda el video de bienvenida. Si el mensaje de marketing no llega, sale solo su versión de utilidad.'],
  ['Lo que vamos a medir', 'Cada seguimiento queda registrado en el CRM: cuándo salió, si lo leyó y si respondió. Así medimos cuántos ven el video, cuántos responden, cuántos piden llamada, cuántas visitas confirma Paula y cuántas tasaciones se hacen.'],
]

export const DECIDIDO = [
  'El asistente nunca ofrece horarios ni confirma visitas: anota el día que prefiere la persona y la dirección, y Paula confirma por teléfono con la agenda de Diego.',
  'Diego visita de lunes a sábado de 9 a 18 h, con excepciones si el caso lo vale. Lo usa Paula al confirmar; el asistente no lo dice.',
  'Trabajamos principalmente en CABA y Zona Norte; los casos de afuera los ve Paula.',
  'Si preguntan por honorarios, el asistente termina la conversación y Paula llama.',
  'Seguimientos: un recordatorio a las 2 h si quedó a mitad de camino, un video de Instagram a las 24 h, el último mensaje a los 3 días sin video y el recordatorio de la visita sin video. Todos quedan registrados para medirlos.',
  'Todo sale desde el WhatsApp de la plataforma, el mismo número que ya manda el video de bienvenida.',
]

/** Dudas de la versión 2. Diego las responde en su propia caja ('pendientes'). */
export const POR_CONFIRMAR = [
  'Video dentro del chat: si lo mandamos adjunto, se reproduce en WhatsApp, pero dejamos de saber quién lo vio y cuánto. Con el enlace actual sí lo medimos. ¿Qué preferís?',
  '¿Qué video de Instagram mandamos a las 24 h? Pasanos el enlace del que quieras, ideal uno que haya funcionado muy bien.',
  'Reescribimos la situación F (herencia). ¿Así se entiende?',
  'Si los seguimientos salen solos, Paula deja de mandar sus propios WhatsApp de seguimiento. ¿Desde cuándo lo cambiamos?',
  'Para quien prefiere que lo llamen agregamos la franja de 14 a 16 h. ¿Paula puede llamar en ese horario, o preferís otra?',
]

/** Ítems sobre los que se puede comentar, en el orden de la página. El último es el comentario general.
 *  Los ids de la versión 1 se conservan todos (las plantillas quitadas también): ahí están los comentarios. */
export const ITEMS_COMENTABLES: readonly string[] = [
  ...PASOS.map((p) => p.id),
  ...ESCENARIOS.map((x) => x.id),
  'seguimientos',
  ...PLANTILLAS.map((p) => p.id),
  ...PLANTILLAS_QUITADAS.map((p) => p.id),
  'situaciones',
  'reglas',
  'decidido',
  'pendientes',
  'general',
]
