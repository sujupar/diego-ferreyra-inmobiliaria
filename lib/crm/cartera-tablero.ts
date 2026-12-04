// El tablero de tarjetas del CRM (crm-tablero-tarjetas, design.md D2). Puro: agrupa en
// memoria las filas que ya trajo la cartera. Las reglas de urgencia y de "trabado" son las
// MISMAS de la Lista (`agrupar`, `sinPrimerContacto`, `trabadoViejo`…): una persona vencida
// en la Lista es la misma que va primera en su columna, y los números de arriba cuentan lo
// mismo que los grupos.
import {
  compararProximo,
  ordenarFilas,
  proximoVencido,
  sinAsesor,
  sinMovimiento,
  sinPrimerContacto,
  tasacionFutura,
  trabadoDelEmbudo,
  trabadoViejo,
  ultimoMovimiento,
  type FilaCartera,
  type FiltrosCartera,
} from './cartera'
import { etapasDeVista } from './cartera-pantalla'
import type { Vista } from './cartera-vista'
import { ETAPAS_EMBUDO, type EtapaCRM } from './etapas'
import { cuandoEntro, haceCuanto } from './formato-fecha'

type TipoVista = Vista['tipo']

/** Cuántas tarjetas se muestran por vez en cada columna (y en sus trabados). */
export const TARJETAS_POR_VEZ = 20

/** D1: la Lista se muestra con modo lista, en Cerrados o con una etapa elegida. */
export function mostrarLista(f: Pick<FiltrosCartera, 'modo' | 'seg' | 'etapa'>): boolean {
  return f.modo === 'lista' || f.seg === 'cerrados' || f.etapa !== ''
}

function etapasAbiertasDe(tipo: TipoVista, totales: Record<EtapaCRM, number>): EtapaCRM[] {
  return etapasDeVista(tipo, 'abiertos', totales).flatMap((g) => g.etapas)
}

/** Las columnas: las etapas abiertas de la vista que son del embudo de tasación. */
export function columnasDelTablero(tipo: TipoVista, totales: Record<EtapaCRM, number>): EtapaCRM[] {
  return etapasAbiertasDe(tipo, totales).filter((e) => ETAPAS_EMBUDO.includes(e))
}

/** Lo que la vista tiene abierto pero no es columna (Clase gratuita, Comprador), con cuántos hay. */
export function fueraDelTablero(
  tipo: TipoVista,
  totales: Record<EtapaCRM, number>,
  conteo: Record<EtapaCRM, number>,
): { etapa: EtapaCRM; total: number }[] {
  return etapasAbiertasDe(tipo, totales)
    .filter((e) => !ETAPAS_EMBUDO.includes(e))
    .map((etapa) => ({ etapa, total: conteo[etapa] ?? 0 }))
    .filter((x) => x.total > 0)
}

export interface ColumnaTablero {
  etapa: EtapaCRM
  total: number
  tarjetas: FilaCartera[]
  trabados: FilaCartera[]
}

const ms = (s: string) => Date.parse(s)

/**
 * Una columna por etapa. `filas` ya pasaron por `filtrarFilas` (sin la etapa: el tablero
 * ES la etapa). Dentro de cada columna: sin primer contacto (de la que más espera), después
 * lo vencido (en la coordinación, solo tareas: la tasación pasada es del asesor), después el
 * resto en el orden elegido. Los trabados +30 días van aparte.
 */
export function armarTablero(
  filas: FilaCartera[],
  columnas: EtapaCRM[],
  vista: Vista,
  orden: FiltrosCartera['orden'],
  ahora: Date,
): ColumnaTablero[] {
  const vencida = (f: FilaCartera) =>
    proximoVencido(f, ahora) && (vista.tipo !== 'coordinacion' || (f.proximo !== 'error' && f.proximo?.clase === 'tarea'))
  // Una sola pasada por fila para lo caro (fechas de Argentina): con 3.000 filas, llamar a
  // `trabadoViejo` en cada filtro y en cada comparación del orden se nota (revisión de código 1).
  const viejo = new Map<string, number | null>()
  for (const f of filas) if (f.abierto && columnas.includes(f.etapa)) viejo.set(f.id, trabadoViejo(f, ahora) ? (ultimoMovimiento(f, ahora) ?? 0) : null)
  return columnas.map((etapa) => {
    const deLaEtapa = filas.filter((f) => f.abierto && f.etapa === etapa)
    const trabados = deLaEtapa
      .filter((f) => viejo.get(f.id) != null)
      .sort((a, b) => (viejo.get(b.id) ?? 0) - (viejo.get(a.id) ?? 0) || a.id.localeCompare(b.id))
    const vivas = deLaEtapa.filter((f) => viejo.get(f.id) == null)
    const sinContacto = vivas.filter(sinPrimerContacto).sort((a, b) => ms(a.creadoEn) - ms(b.creadoEn) || a.id.localeCompare(b.id))
    const resto1 = vivas.filter((f) => !sinPrimerContacto(f))
    const vencidas = resto1.filter(vencida).sort(compararProximo)
    const resto = ordenarFilas(resto1.filter((f) => !vencida(f)), orden)
    return { etapa, total: deLaEtapa.length, tarjetas: [...sinContacto, ...vencidas, ...resto], trabados }
  })
}

/** El dato de tiempo de la tarjeta. `null` si el último contacto no se pudo leer. */
export function tiempoDeLaTarjeta(f: FilaCartera, ahora: Date): string | null {
  if (f.etapa === 'solicitud') return `Entró ${cuandoEntro(f.creadoEn, ahora) || '—'}`
  if (f.ultimoContacto === 'error') return null
  if (!f.ultimoContacto) return 'Sin contacto registrado'
  return `Último contacto ${haceCuanto(f.ultimoContacto.at, ahora)}`
}

// ── Números de arriba (spec «Números de arriba») ─────────────────────────────────────────

export interface NumeroDeArriba {
  clave: string
  etiqueta: string
  valor: number | 'error'
  /** El filtro de la Lista al que lleva, si tiene. */
  filtro?: Exclude<FiltrosCartera['trabado'], ''>
  alerta?: boolean
}

type Fuentes = { ultimoContacto: 'ok' | 'error'; tareas: 'ok' | 'error' }

/**
 * Sobre TODOS los abiertos sin colegas, sin los filtros (como "Lo que está trabado"). Cada
 * número depende de su fuente: si esa lectura falló, es 'error' y la pantalla dice "No se
 * pudo contar", nunca 0 (auditoría de artefactos 6).
 */
export function numerosDeArriba(filas: FilaCartera[], vista: Vista, fuentes: Fuentes, ahora: Date): NumeroDeArriba[] {
  const vivas = filas.filter((f) => f.abierto && !f.colega)
  // Lo vencido y lo pendiente se cuentan como en las columnas: sin los trabados +30 días, que
  // van plegados aparte (revisión de código 2).
  const enColumna = (f: FilaCartera) => !trabadoViejo(f, ahora)
  const cuenta = (pred: (f: FilaCartera) => boolean, depende: ('ultimo' | 'tareas')[]): number | 'error' => {
    if (depende.includes('ultimo') && fuentes.ultimoContacto === 'error') return 'error'
    if (depende.includes('tareas') && fuentes.tareas === 'error') return 'error'
    return vivas.filter(pred).length
  }
  const viejo: NumeroDeArriba = { clave: 'viejo', etiqueta: 'Trabados +30 días', valor: cuenta((f) => trabadoDelEmbudo(f, ahora), ['ultimo']), filtro: 'viejo' }
  const sinContacto: NumeroDeArriba = { clave: 'sin-contacto', etiqueta: 'Sin primer contacto', valor: cuenta(sinPrimerContacto, ['ultimo']), filtro: 'sin-contacto', alerta: true }

  if (vista.tipo === 'coordinacion') {
    // El mismo grupo "Llamada o mensaje vencido" de la Lista: tarea vencida, sin contar a
    // quien ya está en "Sin primer contacto".
    const venc = (f: FilaCartera) => enColumna(f) && !sinPrimerContacto(f) && proximoVencido(f, ahora) && f.proximo !== 'error' && f.proximo?.clase === 'tarea'
    return [
      sinContacto,
      // Depende también del último contacto: sin él, "sin primer contacto" no se sabe y se colaría acá.
      { clave: 'vencidas', etiqueta: 'Llamada o mensaje vencido', valor: cuenta(venc, ['tareas', 'ultimo']), alerta: true },
      { clave: 'tasaciones', etiqueta: 'Tasaciones hoy y mañana', valor: cuenta((f) => tasacionFutura(f, ahora, [0, 1]), []) },
      viejo,
    ]
  }
  if (vista.tipo === 'asesor') {
    const hoy = (f: FilaCartera) => tasacionFutura(f, ahora, [0])
    return [
      { clave: 'hoy', etiqueta: 'Tasaciones de hoy', valor: cuenta(hoy, []) },
      { clave: 'vencidas', etiqueta: 'Tareas vencidas', valor: cuenta((f) => enColumna(f) && !hoy(f) && proximoVencido(f, ahora), ['tareas', 'ultimo']), alerta: true },
      { clave: 'nada', etiqueta: 'Sin nada pendiente', valor: cuenta((f) => enColumna(f) && !hoy(f) && f.proximo === null, ['tareas', 'ultimo']) },
      viejo,
    ]
  }
  return [
    sinContacto,
    { clave: 'sin-asesor', etiqueta: 'Sin asesor', valor: cuenta(sinAsesor, []), filtro: 'sin-asesor' },
    { clave: 'sin-movimiento', etiqueta: 'Seguimiento sin movimiento', valor: cuenta((f) => sinMovimiento(f, ahora), ['ultimo']), filtro: 'sin-movimiento' },
    { clave: 'tasaciones', etiqueta: 'Tasaciones hoy y mañana', valor: cuenta((f) => tasacionFutura(f, ahora, [0, 1]), []) },
    viejo,
  ]
}
