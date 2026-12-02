// Tipos compartidos de las "olas" (tendencias): temas o formatos que se repiten entre cuentas.
import type { Categoria, TemaCategoria } from '../tipos'

export type TipoOla = 'tema' | 'formato'
export type EstadoOla = 'activa' | 'terminada' | 'oculta'

/** Un reel clasificado de la ventana de 7 días, tal como se le pasa a la IA. */
export interface ReelVentana {
  shortcode: string
  cuenta: string
  categoria: Categoria
  temaCategoria: TemaCategoria | null
  temaDetalle: string
  multiplicador: number | null
  vistas: number | null
  publicadoAt: string
  comentarios: string[]
  formato: string | null
}

export interface OlaGuardada {
  id: string
  tipo: TipoOla
  titulo: string
  resumen: string
  estado: EstadoOla
  shortcodes: string[]
  ejemplos: string[]
  cuentas: number
  ultimaVez: string
}

/** Un grupo candidato propuesto por la IA (todavía sin verificar por código). */
export interface GrupoIA {
  olaId: string | null
  tipo: TipoOla
  titulo: string
  resumen: string
  preguntasGente: string
  adaptacionDiego: string
  reels: number[] // 1..N, del pedido
}
