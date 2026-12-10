import type { CampoAtributo, ValorAtributo } from './AttrField'

/** Texto legible de un valor (en listas, el nombre de la opción). */
export function valorLegible(attr: CampoAtributo, v: ValorAtributo | undefined): string {
  if (!v) return '—'
  if (v.value_id && attr.allowedValues) {
    const op = attr.allowedValues.find(o => o.id === v.value_id)
    if (op) return op.name
  }
  return v.value_name || v.value_id || '—'
}

/**
 * Un dato que maneja la ficha (características, aptos): se ve, pero no se
 * edita acá. Al publicar sale de la ficha, y un cambio posterior en la ficha
 * actualiza los dos portales.
 */
export function CampoDeFicha({ attr, value }: { attr: CampoAtributo; value: ValorAtributo | undefined }) {
  return (
    <div className="space-y-1">
      <span className="flex items-center gap-2 text-sm">
        {attr.name}
        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">De la ficha</span>
      </span>
      <p className="rounded-md border bg-muted/40 px-3 py-2 text-sm max-md:min-h-11">{valorLegible(attr, value)}</p>
    </div>
  )
}
