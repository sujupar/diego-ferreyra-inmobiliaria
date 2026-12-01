// Formato único del multiplicador en la app (coma es-AR). No importa de radar/.
export const formatoMultiplicador = (m: number): string =>
  `×${Number.isInteger(m) ? m : m.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`
