// Reglas de contenido de la versión 2 (change revision-flujo-v2), sacadas de los comentarios de Diego.
import { describe, expect, it } from 'vitest'
import {
  CAMBIOS, ESCENARIOS, REGLAS, SEGUIMIENTOS, ITEMS_COMENTABLES, PASOS, PLANTILLAS, PLANTILLAS_QUITADAS, POR_CONFIRMAR, SITUACIONES, type Mensaje,
} from './flujo-whatsapp-tasaciones'

/** Los ids que ya tenían comentarios en la versión 1. Si alguno falta, el comentario de Diego queda huérfano. */
const IDS_V1 = [
  'paso-1', 'paso-2', 'paso-3', 'paso-4', 'paso-5', 'paso-6',
  'escenario-video', 'escenario-llamada', 'escenario-audio', 'escenario-otro-dia', 'escenario-zona', 'escenario-delicado',
  'escenario-sin-respuesta', 'escenario-24h-con-visita', 'escenario-24h-sin-visita', 'escenario-baja', 'escenario-paula-disponible',
  'seguimientos', 'plantilla-bienvenida', 'plantilla-confirmar-visita', 'plantilla-retomar', 'plantilla-24h',
  'plantilla-recordatorio', 'plantilla-3-dias', 'situaciones', 'reglas', 'decidido', 'general',
]

const chats = [...PASOS, ...ESCENARIOS].flatMap((x) => x.chat)
const delAsistente = chats.filter((m): m is Extract<Mensaje, { tipo: 'asistente' }> => m.tipo === 'asistente')
const textosAlCliente = [...delAsistente.map((m) => m.texto), ...PLANTILLAS.flatMap((t) => [t.marketing, t.utilidad])]

describe('flujo de WhatsApp, versión 2 con los ajustes de Julian', () => {
  it('conserva todos los ids de la versión 1 y no repite ninguno', () => {
    for (const id of IDS_V1) expect(ITEMS_COMENTABLES).toContain(id)
    expect(new Set(ITEMS_COMENTABLES).size).toBe(ITEMS_COMENTABLES.length)
    expect(ITEMS_COMENTABLES.at(-1)).toBe('general')
    expect(ITEMS_COMENTABLES).toContain('pendientes')
  })

  it('el asistente nunca ofrece horarios: ningún botón ni lista tiene una hora', () => {
    const conHora = /\b\d{1,2}\s*h\b/
    const botonesDeVisita = delAsistente.flatMap((m) => m.botones ?? []).map((b) => b.texto)
      // Las franjas para que Paula llame no son horarios de visita.
      .filter((t) => !/^De \d+ a \d+ h$/.test(t))
    expect(botonesDeVisita.filter((t) => conHora.test(t))).toEqual([])
    const listas = chats.flatMap((m) => (m.tipo === 'lista' ? m.opciones : []))
    expect(listas.filter((t) => conHora.test(t))).toEqual([])
  })

  it('ningún mensaje al cliente pre-agenda ni confirma la visita', () => {
    const prohibido = /pre-?agend|queda confirmad|confirm(o|ás|as) la visita|¿la confirmás\?|quedamos el/i
    expect(textosAlCliente.filter((t) => prohibido.test(t))).toEqual([])
    for (const m of delAsistente) for (const b of m.botones ?? []) expect(b.texto).not.toMatch(/confirm/i)
  })

  it('el menú de descubrimiento no tiene oferta ni herencia', () => {
    const menu = PASOS.find((p) => p.id === 'paso-2')!.chat.flatMap((m) => (m.tipo === 'lista' ? m.opciones : []))
    expect(menu).not.toContain('Me hicieron una oferta')
    expect(menu).not.toContain('Es una herencia')
    expect(menu.length).toBeLessThanOrEqual(5)
  })

  it('la calificación arranca con "vamos a coordinar" y hace 2 preguntas como máximo', () => {
    const paso4 = PASOS.find((p) => p.id === 'paso-4')!.chat.filter((m) => m.tipo === 'asistente')
    expect(paso4[0].tipo === 'asistente' && paso4[0].texto.startsWith('Perfecto, vamos a coordinar. Antes te pregunto')).toBe(true)
    expect(paso4.filter((m) => m.tipo === 'asistente' && m.texto.includes('?')).length).toBeLessThanOrEqual(2)
  })

  it('con honorarios la conversación termina: sin botones para seguir coordinando', () => {
    const delicado = ESCENARIOS.find((x) => x.id === 'escenario-delicado')!
    const respuestas = delicado.chat.filter((m) => m.tipo === 'asistente')
    expect(respuestas.every((m) => m.tipo === 'asistente' && !m.botones?.length)).toBe(true)
    expect(respuestas.every((m) => m.tipo === 'asistente' && /Paula/.test(m.texto))).toBe(true)
  })

  it('el recordatorio no lleva video y los videos repetidos se sacaron', () => {
    expect(PLANTILLAS.find((t) => t.id === 'plantilla-recordatorio')!.imagen).toBeUndefined()
    expect(PLANTILLAS_QUITADAS.map((t) => t.id)).toEqual(['plantilla-retomar', 'plantilla-24h'])
    const video24 = PLANTILLAS.find((t) => t.id === 'plantilla-confirmar-visita')!
    expect(video24.imagen).toMatch(/Instagram/)
    expect(video24.botones.map((b) => b.texto)).toContain('Ya no me interesa')
  })

  it('la bienvenida usa el texto de Diego', () => {
    expect(PLANTILLAS[0].marketing).toContain('Soy el asistente virtual de Diego Ferreyra. Paula te llamará para coordinar.')
  })

  it('los respaldos de utilidad no tienen palabras que Meta toma como marketing', () => {
    for (const t of PLANTILLAS) expect(t.utilidad).not.toMatch(/gratis|sin costo|sin compromiso|ahorr/i)
  })

  it('las situaciones siguen siendo de la A a la H y hay dudas y cambios para mostrar', () => {
    expect(SITUACIONES.map(([, s]) => s).join('')).toBe('ABCDEFGH')
    expect(POR_CONFIRMAR.length).toBe(5)
    expect(CAMBIOS.length).toBeGreaterThan(0)
  })

  it('el asistente no nombra días de la semana ni el horario de Diego', () => {
    const dias = /\b(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?|domingos?)\b/i
    const horarioDiego = /9 a 18|de 9 a|hasta las 18/i
    const conDia = textosAlCliente.filter((t) => dias.test(t) || horarioDiego.test(t))
    expect(conDia).toEqual([])
  })

  it('el video va solo en la bienvenida y a las 24 h, y cada seguimiento tiene un texto distinto', () => {
    expect(PLANTILLAS.filter((t) => t.imagen).map((t) => t.id)).toEqual(['plantilla-bienvenida', 'plantilla-confirmar-visita'])
    for (const t of PLANTILLAS) if (!t.imagen) expect(t.botones.map((b) => b.texto)).not.toContain('Ver el video')
    const imagenes = new Set(delAsistente.filter((m) => m.imagen).map((m) => m.imagen))
    expect(imagenes.size).toBe(2)
    const bienvenida = PLANTILLAS[0].marketing
    const seguimientos = PLANTILLAS.slice(1).map((t) => t.marketing)
    for (const t of seguimientos) expect(t).not.toContain('Mientras tanto')
    expect(new Set([bienvenida, ...seguimientos]).size).toBe(PLANTILLAS.length)
    expect(SEGUIMIENTOS.find((x) => x.momento === 'A los 3 días')!.mensaje).toMatch(/solo texto/)
    expect(REGLAS.map(([t]) => t)).toContain('Cuándo va un video')
  })
})
