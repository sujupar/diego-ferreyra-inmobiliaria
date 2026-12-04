/** Quién entra a Limpieza y a Completar clientes: lista explícita, falla cerrado. */
export function puedeLimpiar(u: { profile: { role: string; is_active?: boolean | null } } | null): boolean {
  return !!u && u.profile.is_active === true && ['admin', 'dueno'].includes(u.profile.role)
}
