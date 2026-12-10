'use client'
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { leerJson } from '../leer-json'
import { tituloSugerido, TITULO_MAX_ML } from '@/lib/portals/titulo-sugerido'
import { fichaConBorrador } from '@/lib/portals/borrador-texto'
import type { ApAttributesResponse, ApDraft, ApListing, ApPreviewProperty } from './types'

interface PreviewResponse {
  property: ApPreviewProperty
  payload: unknown | null
  validation: { ok: boolean; errors: string[]; warnings: string[] }
  listing: ApListing | null
  /** metadata del listing: trae el borrador de título y texto (borrador-texto.ts). */
  draft?: Record<string, unknown>
}

export function useApPublishDraft(propertyId: string) {
  const [loading, setLoading] = useState(true)
  const [property, setProperty] = useState<ApPreviewProperty | null>(null)
  const [attrs, setAttrs] = useState<ApAttributesResponse | null>(null)
  const [listing, setListing] = useState<ApListing | null>(null)
  const [validation, setValidation] = useState<PreviewResponse['validation']>({ ok: false, errors: [], warnings: [] })
  const [draft, setDraft] = useState<ApDraft | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [prevR, attrR] = await Promise.all([
        fetch(`/api/properties/${propertyId}/ap-preview`),
        fetch(`/api/properties/${propertyId}/ap-attributes`),
      ])
      if (!prevR.ok) throw new Error('No se pudo cargar el preview')
      const prev = (await prevR.json()) as PreviewResponse
      const attrJson = attrR.ok ? ((await attrR.json()) as ApAttributesResponse) : null
      setProperty(prev.property)
      setListing(prev.listing)
      setValidation(prev.validation)
      setAttrs(attrJson)
      setDraft({
        photos: prev.property.photos ?? [],
        videoUrl: prev.property.video_url,
        tour3dUrl: prev.property.tour_3d_url,
        mediaChoice: attrJson?.mediaChoice ?? (prev.property.video_url ? 'video' : prev.property.tour_3d_url ? 'tour' : 'none'),
        apAttributes: attrJson?.prefill ?? {},
        listingType: attrJson?.listingTypeSelected ?? 'estandar',
        // Lo que se ve es lo que se publica: sin título propio, el mismo
        // sugerido que arma el mapper (antes la caja quedaba en blanco).
        // Con borrador guardado (pasa a la ficha recién al publicar), manda el borrador.
        // Tope 60 y no 80: la ficha es una sola para los dos portales y ML corta en 60.
        title: tituloSugerido(fichaConBorrador(prev.property, prev.draft), { max: TITULO_MAX_ML, conjuncion: true, tipoPorDefecto: 'Propiedad' }),
        description: fichaConBorrador(prev.property, prev.draft).description ?? '',
        askingPrice: prev.property.asking_price,
        latitude: prev.property.latitude,
        longitude: prev.property.longitude,
        address: prev.property.address,
        geoConfidence: undefined,
      })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error')
    } finally {
      setLoading(false)
    }
  }, [propertyId])

  useEffect(() => { load() }, [load])

  const patch = useCallback((p: Partial<ApDraft>) => setDraft(d => (d ? { ...d, ...p } : d)), [])

  /**
   * Persiste el draft y devuelve la validation recalculada. NUNCA tira: ver el
   * comentario gemelo en `ml/useMlPublishDraft.ts` — una excepción acá dejaba el
   * botón "Siguiente" trabado en "Guardando…" para siempre.
   */
  const save = useCallback(async (): Promise<boolean> => {
    if (!draft) return false
    try {
      const r = await fetch(`/api/properties/${propertyId}/ap-preview`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: draft.title, description: draft.description, photos: draft.photos,
          videoUrl: draft.videoUrl, tour3dUrl: draft.tour3dUrl,
          latitude: draft.latitude, longitude: draft.longitude,
          address: draft.address, geoConfidence: draft.geoConfidence,
          apAttributes: draft.apAttributes, mediaChoice: draft.mediaChoice, listingType: draft.listingType,
        }),
      })
      const j = await leerJson<{ validation?: PreviewResponse['validation'] }>(r)
      if (!r.ok || j.error) { toast.error(j.error ?? 'Error al guardar'); return false }
      if (j.validation) setValidation(j.validation)
      return true
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : 'No se pudo guardar. Revisá tu conexión.')
      return false
    }
  }, [draft, propertyId])

  return { loading, property, attrs, listing, validation, draft, patch, save, reload: load }
}
