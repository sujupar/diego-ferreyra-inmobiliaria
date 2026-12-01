// En qué llamada va una Solicitud (crm-en-que-llamada-va, design.md D1 y D3). Puro.
// La racha sale de `estadoCadencia`, la función con la que la cadencia decide si toca
// "Llamada N+1" o "Enviar WhatsApp". Nunca del título de una tarea ("Llamada 4 a…" puede
// mentir). Lo que muestra puede no coincidir con una tarea ya creada si después se anuló un
// intento (anular no toca las tareas: spec crm-cadencia-llamadas).
import { RESULTADO_CORTO } from './actividades'
import { estadoCadencia, LLAMADAS_ANTES_DEL_WHATSAPP, type IntentoDeCadencia } from './cadencia'
import type { ResultadoLlamada } from './tipos'

export interface EnQueLlamada {
  /** Llamadas no anuladas del proceso. */
  llamadas: number
  /** Sin atender seguidas desde la última atendida. */
  sinAtender: number
  /** Ya salió el WhatsApp en esta racha. */
  whatsapp: boolean
  /** Resultado de la última llamada (por cuándo ocurrió). */
  ultimoResultado: ResultadoLlamada | null
  /** El proceso es anterior al registro de llamadas: sin intentos, no se sabe si se lo llamó. */
  anteriorAlRegistro: boolean
}

const porOrden = (a: IntentoDeCadencia, b: IntentoDeCadencia) =>
  Date.parse(a.occurred_at) - Date.parse(b.occurred_at) || Date.parse(a.created_at) - Date.parse(b.created_at)

export function enQueLlamada(intentos: readonly IntentoDeCadencia[], anteriorAlRegistro = false): EnQueLlamada {
  const vivos = intentos.filter((x) => !x.voided_at)
  const { noAtendioSeguidas, whatsappEnLaRacha } = estadoCadencia(vivos)
  const llamadas = vivos.filter((x) => x.kind === 'call').sort(porOrden)
  return {
    llamadas: llamadas.length,
    sinAtender: noAtendioSeguidas,
    whatsapp: whatsappEnLaRacha,
    ultimoResultado: llamadas.at(-1)?.call_outcome ?? null,
    anteriorAlRegistro,
  }
}

export interface TextoLlamadas {
  corto: string
  largo: string
  /** Puntos de llamada llenos (0 a 3). */
  puntos: number
  /** Punto de WhatsApp lleno. */
  whatsapp: boolean
}

const TOPE = LLAMADAS_ANTES_DEL_WHATSAPP
const llamadasTexto = (n: number) => `${n} ${n === 1 ? 'llamada' : 'llamadas'}`

/** Precedencia (D3): WhatsApp en la racha > sin atender > resultado de la última > nada. */
export function textoLlamadas(e: EnQueLlamada): TextoLlamadas {
  const puntos = Math.min(e.sinAtender, TOPE)
  const ultimo = e.ultimoResultado ? RESULTADO_CORTO[e.ultimoResultado] : null
  if (e.whatsapp) {
    const largo =
      e.sinAtender > 0
        ? `${llamadasTexto(e.sinAtender)} sin atender y WhatsApp enviado`
        : e.llamadas === 0
          ? 'WhatsApp enviado, sin llamadas'
          : `WhatsApp enviado después de la última llamada (${ultimo ?? 'sin resultado'})`
    return { corto: 'WhatsApp', largo, puntos, whatsapp: true }
  }
  if (e.sinAtender > TOPE) return { corto: llamadasTexto(e.sinAtender), largo: `${llamadasTexto(e.sinAtender)} sin atender`, puntos, whatsapp: false }
  if (e.sinAtender > 0) return { corto: `${e.sinAtender} de ${TOPE}`, largo: `${e.sinAtender} de ${TOPE} llamadas sin atender`, puntos, whatsapp: false }
  if (e.llamadas > 0) {
    const r = ultimo ?? 'Llamada sin resultado'
    return { corto: r, largo: `Última llamada: ${r}`, puntos: 0, whatsapp: false }
  }
  if (e.anteriorAlRegistro) return { corto: 'Sin registro', largo: 'Anterior al registro de llamadas: no se sabe si se la llamó', puntos: 0, whatsapp: false }
  return { corto: 'Sin llamar', largo: 'Todavía no se la llamó', puntos: 0, whatsapp: false }
}
