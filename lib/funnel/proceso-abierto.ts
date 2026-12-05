/**
 * Un recorrido, un proceso (change crm-un-proceso-por-recorrido, D7).
 *
 * Cuando alguien vuelve a completar el formulario de tasación y YA tiene un proceso de
 * tasación abierto, no se le crea otro: el reenvío queda anotado en el que tiene. Antes,
 * cada envío creaba un proceso nuevo y una misma persona aparecía tres veces en el
 * embudo (36 recorridos partidos, unificados el 2026-12-04). Eso inflaba las solicitudes
 * y hacía imposible seguir a una persona de la solicitud a la tasación.
 *
 * Puro, sin base: lo que decide qué proceso se reusa y qué avisos se omiten tiene que
 * poder probarse sin levantar nada.
 */
import { isPlaceholderAddress } from './placeholder'
import type { TipoDeTrabajo } from './jobs-logic'

/** Etapas en las que el proceso de tasación sigue vivo. Perdido y captado lo cierran. */
export const ETAPAS_ABIERTAS = ['request', 'scheduled', 'not_visited', 'visited', 'appraisal_sent', 'followup'] as const

/** Orígenes que NO son un proceso de tasación de propietario, aunque la etapa coincida. */
const ORIGENES_AJENOS = ['clase_gratuita', 'comprador']

const ORDEN: Record<string, number> = Object.fromEntries(ETAPAS_ABIERTAS.map((e, i) => [e, i]))

export interface ProcesoCandidato {
  id: string
  stage: string
  origin: string | null
  property_address: string | null
  created_at: string
}

/** La dirección reducida a letras y números, o '' si es de relleno (no identifica nada). */
export function direccionReal(d: string | null | undefined): string {
  const t = (d ?? '').trim()
  if (!t || isPlaceholderAddress(t) || /^(sin direcci|tasaci[oó]n\s*[-–:])/i.test(t)) return ''
  return t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '')
}

/**
 * ¿Pueden ser la misma propiedad? Si una de las dos no tiene dirección real, sí: no hay
 * nada que las distinga. Si las dos tienen, tienen que coincidir o contenerse ("Cabildo
 * 2000" y "Av. Cabildo 2000, CABA"). La misma regla que usó la unificación.
 */
export function direccionesCompatibles(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = direccionReal(a)
  const y = direccionReal(b)
  if (!x || !y) return true
  // Los números tienen que ser los mismos: sin esto, "cabildo200" está contenido en
  // "cabildo2000" y dos propiedades de la misma calle se tomaban como una (revisión del PR #133).
  const nx = numeros(x), ny = numeros(y)
  if (nx && ny && nx !== ny) return false
  return x === y || x.includes(y) || y.includes(x)
}

const numeros = (s: string) => (s.match(/\d+/g) ?? []).join(',')

/**
 * El proceso abierto que corresponde a este envío, o null si hay que crear uno.
 * Entre varios, el más avanzado; a igual etapa, el más viejo (su primera entrada).
 */
export function elegirProcesoAbierto(
  procesos: ProcesoCandidato[],
  direccionNueva: string | null | undefined,
): ProcesoCandidato | null {
  const abiertos = procesos.filter(
    (p) =>
      p.stage in ORDEN &&
      !ORIGENES_AJENOS.includes(p.origin ?? '') &&
      direccionesCompatibles(p.property_address, direccionNueva),
  )
  abiertos.sort((a, b) => ORDEN[b.stage] - ORDEN[a.stage] || Date.parse(a.created_at) - Date.parse(b.created_at))
  return abiertos[0] ?? null
}

/**
 * Los avisos que NO se repiten en un reenvío:
 *  - `notify`: el email dice "Nueva solicitud de tasación" y no lo es.
 *  - `coordinator_task`: el proceso ya tiene quién lo trabaja; una segunda tarea de
 *    "completar datos" sería ruido (y si ya está coordinado, directamente falsa).
 *  - `whatsapp`: solo si el proceso ya avanzó. Mientras siga en Solicitud, la persona
 *    está esperando el mensaje que le prometió el formulario —puede que justamente
 *    vuelva porque no le llegó—; con una visita coordinada, el saludo de bienvenida
 *    estaría fuera de lugar.
 * La conversión a Meta y el vínculo con la sesión anónima se mantienen: el registro
 * existió y el anuncio tiene que contarlo.
 */
export function avisosQueSeOmiten(etapa: string): TipoDeTrabajo[] {
  return etapa === 'request' ? ['notify', 'coordinator_task'] : ['notify', 'coordinator_task', 'whatsapp']
}

/** Fecha y hora de Buenos Aires, "04/12/2026 15:30". */
function cuandoAR(d: Date): string {
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(d).replace(',', '')
}

/** El texto de la nota que deja el reenvío en la línea de tiempo. Cabe en los 2000 caracteres. */
export function notaDeReenvio(cuando: Date, datos: { ubicacion?: string | null; mensaje?: string | null }): string {
  const partes = [`Volvió a completar el formulario de tasación el ${cuandoAR(cuando)}.`]
  const ubicacion = datos.ubicacion?.trim()
  if (ubicacion) partes.push(`Ubicación que dejó: ${ubicacion}`)
  const mensaje = datos.mensaje?.trim()
  if (mensaje) partes.push(`Mensaje: ${mensaje}`)
  return partes.join('\n').slice(0, 2000)
}
