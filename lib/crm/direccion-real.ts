// La dirección para MOSTRAR y para BUSCAR (crm-lista-retoque, design.md D4). Módulo propio:
// lo usan `cartera.ts` (buscador) y `cartera-pantalla.ts` (subtítulo), y este último ya
// importa del primero.
import { isPlaceholderAddress } from '@/lib/funnel/placeholder'

/**
 * Vacía si es el texto provisorio que se guarda cuando la persona no dejó una dirección
 * ("Solicitud de tasación — Diego", "Clase Gratuita — Ana", "[Importado GHL] Carla"). El
 * dato guardado no cambia.
 */
export function direccionReal(direccion: string): string {
  const d = direccion.trim()
  if (isPlaceholderAddress(d) || d.startsWith('[Importado GHL]')) return ''
  return d
}
