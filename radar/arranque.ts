// ¿Está la Mac en condiciones de correr el radar? launchd a veces lo dispara en un "despertar
// a medias" (DarkWake: la Mac revisa correo unos segundos con la tapa cerrada y se vuelve a
// dormir). Ahí el proceso queda congelado y falla sin red (pasó el 2026-11-29). En ese caso
// se sale sin abrir corrida: el disparo de la hora siguiente lo intenta de nuevo.
import { execFileSync } from 'node:child_process'

export interface EstadoEquipo {
  despierta: boolean
  hayRed: boolean
}

/** `pmset -g systemstate`: despierta de verdad lista "Graphics"; en DarkWake solo CPU/Network. */
export function despiertaDesdeSystemstate(salida: string): boolean {
  const m = salida.match(/Capabilities are:([^\n]*)/)
  if (!m) return true // no se pudo leer: se intenta igual
  return /\bGraphics\b/.test(m[1])
}

export function motivoParaNoArrancar(e: EstadoEquipo): string | null {
  if (!e.despierta) return 'la Mac está dormida (despertar a medias): reintento en la próxima hora'
  if (!e.hayRed) return 'no hay internet: reintento en la próxima hora'
  return null
}

export async function leerEstadoEquipo(urlSupabase: string | undefined): Promise<EstadoEquipo> {
  let despierta = true
  try {
    despierta = despiertaDesdeSystemstate(execFileSync('/usr/bin/pmset', ['-g', 'systemstate'], { encoding: 'utf8' }))
  } catch {
    // sin pmset (no es una Mac o falló): no frena
  }
  let hayRed = true
  if (urlSupabase) {
    try {
      // Cualquier respuesta HTTP (aunque sea 401) prueba que hay red; solo un fallo de conexión no.
      await fetch(urlSupabase, { method: 'HEAD', signal: AbortSignal.timeout(15_000) })
    } catch {
      hayRed = false
    }
  }
  return { despierta, hayRed }
}
