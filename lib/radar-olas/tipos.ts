// Lo que la API de olas entrega a la pantalla /referencias.
export interface OlaVista {
  id: string
  tipo: 'tema' | 'formato'
  titulo: string
  resumen: string
  preguntas_gente: string
  adaptacion_diego: string
  cuentas: number
  primera_vez: string
  ultima_vez: string
  cuentas_ultimos_3_dias: number
  ejemplos: Array<{
    shortcode: string
    cuenta: string
    multiplicador: number | null
    video_url: string | null
    portada_url: string | null
  }>
  reels: Array<{
    shortcode: string
    cuenta: string
    multiplicador: number | null
    vistas: number | null
    publicado_at: string
    url: string
  }>
}
