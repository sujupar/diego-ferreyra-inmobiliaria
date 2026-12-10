'use client'
import { useEffect, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { toast } from 'sonner'
import type { AttributeOverride } from '../types'
import type { ApAttributesResponse, ApDraft, ApPreviewProperty } from '../types'
// El control de cada atributo se comparte con MercadoLibre y con la Sección 08 de la visita.
import { AttrField, hasValue } from '../../AttrField'
import { CampoDeFicha } from '../../CampoDeFicha'
import { parseAddress, buildGeocodeQuery } from '@/lib/properties/address'
import { findNeighborhood } from '@/lib/marketing/neighborhood-data'

const GeoPinMap = dynamic(() => import('../GeoPinMap').then(m => m.GeoPinMap), { ssr: false })

interface Props {
  property: ApPreviewProperty
  attrs: ApAttributesResponse | null
  draft: ApDraft
  onChange: (p: Partial<ApDraft>) => void
  onValidityChange: (ok: boolean) => void
}

function geoDefaultCenter(neighborhood: string): [number, number] {
  const n = findNeighborhood(neighborhood)
  return n ? [n.lat, n.lng] : [-34.6037, -58.3816] // fallback: Obelisco / CABA
}

export function StepFields({ property, attrs, draft, onChange, onValidityChange }: Props) {
  const [geocoding, setGeocoding] = useState(false)
  const required = useMemo(() => attrs?.required ?? [], [attrs])
  const recommended = useMemo(() => attrs?.recommended ?? [], [attrs])
  // Lo que maneja la ficha se ve fijo: se cambia en "Modificar ficha" y de ahí
  // va a los dos portales. Si la ficha no lo tiene, se completa acá.
  const esDeFicha = (id: string) => !!attrs?.deFicha?.includes(id) && hasValue(draft.apAttributes[id])

  function setAttr(id: string, v: AttributeOverride | undefined) {
    const next = { ...draft.apAttributes }
    if (v) next[id] = v
    else delete next[id]
    onChange({ apAttributes: next })
  }

  const completeness = useMemo(() => {
    const all = [...required, ...recommended]
    if (all.length === 0) return 100
    const filled = all.filter(a => hasValue(draft.apAttributes[a.id])).length
    return Math.round((filled / all.length) * 100)
  }, [required, recommended, draft.apAttributes])

  const requiredOk = required.every(a => hasValue(draft.apAttributes[a.id]))
  const geoOk = draft.latitude != null && draft.longitude != null

  useEffect(() => {
    onValidityChange(requiredOk && geoOk)
  }, [requiredOk, geoOk, onValidityChange])

  async function geocode() {
    setGeocoding(true)
    try {
      const parts = parseAddress(draft.address ?? property.address, {
        neighborhood: property.neighborhood,
        city: property.city,
        province: property.province ?? null,
      })
      const addressQuery = buildGeocodeQuery(parts)
      const r = await fetch('/api/geocode', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          address: addressQuery,
          expected: { province: parts.province, locality: parts.isCaba ? parts.neighborhood : parts.locality, number: parts.number, isCaba: parts.isCaba },
        }),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error)
      onChange({ latitude: j.lat, longitude: j.lng, geoConfidence: j.confidence })
      const msg = j.confidence === 'high'
        ? 'Ubicación encontrada — verificá el pin.'
        : 'Ubicación aproximada (baja confianza). Ajustá el pin a la ubicación exacta.'
      toast[j.confidence === 'high' ? 'success' : 'warning'](msg)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error')
    } finally {
      setGeocoding(false)
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-base font-medium">Datos que pide Argenprop</h3>
        {attrs && <p className="text-sm text-muted-foreground">Categoría: {attrs.categoryId}. Completá para una publicación de excelencia.</p>}
        {!!attrs?.deFicha?.length && (
          <p className="text-xs text-muted-foreground">Los datos marcados <span className="font-medium">De la ficha</span> se cambian en la ficha de la propiedad (Modificar ficha) y se actualizan solos en los dos portales.</p>
        )}
      </div>

      <div className="flex items-center gap-3">
        <div className="flex-1 h-2.5 rounded-full bg-muted overflow-hidden">
          <div className="h-full bg-emerald-600 transition-all" style={{ width: `${completeness}%` }} />
        </div>
        <span className="text-xs font-semibold text-emerald-700">Completitud {completeness}%</span>
      </div>

      {!attrs && <p className="text-sm text-amber-600">No se pudieron traer los campos de Argenprop (se publicará con los datos básicos).</p>}

      {required.length > 0 && (
        <section className="space-y-2">
          <p className="text-xs font-semibold uppercase text-red-700">Obligatorios de Argenprop</p>
          <div className="grid sm:grid-cols-2 gap-3">
            {required.map(a => (
              esDeFicha(a.id) ? (
                <CampoDeFicha key={a.id} attr={a} value={draft.apAttributes[a.id]} />
              ) : (
                <label key={a.id} className="space-y-1">
                  <span className="text-sm">{a.name}</span>
                  <AttrField attr={a} value={draft.apAttributes[a.id]} onSet={v => setAttr(a.id, v)} />
                </label>
              )
            ))}
          </div>
        </section>
      )}

      {recommended.length > 0 && (
        <section className="space-y-2">
          <p className="text-xs font-semibold uppercase text-blue-700">Recomendados (suman al score)</p>
          <div className="grid sm:grid-cols-2 gap-3">
            {recommended.map(a => (
              esDeFicha(a.id) ? (
                <CampoDeFicha key={a.id} attr={a} value={draft.apAttributes[a.id]} />
              ) : (
                <label key={a.id} className="space-y-1">
                  <span className="text-sm">{a.name}</span>
                  <AttrField attr={a} value={draft.apAttributes[a.id]} onSet={v => setAttr(a.id, v)} />
                </label>
              )
            ))}
          </div>
        </section>
      )}

      <section className="space-y-2">
        <p className="text-xs font-semibold uppercase text-muted-foreground">Tipo de publicación</p>
        <select
          value={draft.listingType}
          onChange={e => onChange({ listingType: e.target.value })}
          className="w-full rounded-md border border-input px-3 py-2 text-sm max-md:min-h-11"
        >
          {(attrs?.listingTypes ?? [{ id: 'estandar', label: 'Estándar' }]).map(t => (
            <option key={t.id} value={t.id}>{t.label}</option>
          ))}
        </select>
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase text-muted-foreground">Ubicación</p>
          <button type="button" onClick={geocode} disabled={geocoding} className="text-xs underline text-[color:var(--brand)]">
            {geocoding ? 'Buscando…' : 'Geocodificar dirección'}
          </button>
        </div>
        <input
          value={draft.address ?? property.address}
          onChange={e => onChange({ address: e.target.value })}
          placeholder="Calle y altura, barrio, ciudad"
          className="w-full rounded-md border border-input px-3 py-2 text-sm max-md:min-h-11"
        />
        {!geoOk && (
          <p className="text-sm text-amber-600">Sin ubicación confirmada. Geocodificá o colocá el pin en el mapa (click) y confirmá.</p>
        )}
        {geoOk && draft.geoConfidence && draft.geoConfidence !== 'high' && draft.geoConfidence !== 'manual' && (
          <p className="text-sm text-amber-600">Ubicación aproximada (confianza {draft.geoConfidence}). Verificá y ajustá el pin.</p>
        )}
        <GeoPinMap
          lat={draft.latitude ?? null}
          lng={draft.longitude ?? null}
          defaultCenter={geoDefaultCenter(property.neighborhood)}
          onChange={(lat, lng) => onChange({ latitude: lat, longitude: lng, geoConfidence: 'manual' })}
        />
      </section>
    </div>
  )
}
