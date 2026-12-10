'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import { toast } from 'sonner'
import { Loader2, ArrowLeft, ArrowRight } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { StepperPills } from '../StepperPills'
import { alcanzadaTras, puedeSaltarA } from '@/lib/portals/wizard-etapas'
import { useMlPublishDraft } from './useMlPublishDraft'
import { ManageListingPanel } from './ManageListingPanel'
import { StepImages } from './steps/StepImages'
import { StepMedia } from './steps/StepMedia'
import { StepFields } from './steps/StepFields'
import { StepDescription } from './steps/StepDescription'
import { StepReview } from './steps/StepReview'
import { StepConfirm } from './steps/StepConfirm'

const STEPS = [
  { id: 'images', label: '📸 Imágenes' },
  { id: 'media', label: '🎬 Video' },
  { id: 'fields', label: '📋 Campos' },
  { id: 'description', label: '✍️ Descripción' },
  { id: 'review', label: '👁️ Resumen' },
  { id: 'confirm', label: '🚀 Publicar' },
] as const

export function MercadoLibreWizard({ propertyId }: { propertyId: string }) {
  const router = useRouter()
  const { loading, property, attrs, attrsError, listing, validation, draft, patch, save, reload } = useMlPublishDraft(propertyId)
  const [idx, setIdx] = useState(0)
  /** Etapa más lejana ya visitada: hasta ahí se puede saltar con las pastillas. */
  const [maxIdx, setMaxIdx] = useState(0)
  const [stepValid, setStepValid] = useState(false)
  const [saving, setSaving] = useState(false)
  const [managing, setManaging] = useState<'pause' | 'close' | 'activate' | null>(null)

  async function changeStatus(action: 'pause' | 'close' | 'activate') {
    const msg = action === 'close'
      ? '¿Cerrar el aviso DEFINITIVAMENTE? No se puede deshacer.'
      : action === 'pause'
        ? '¿Pausar el aviso? Deja de ser visible pero se puede reactivar.'
        : '¿Reactivar el aviso?'
    if (!confirm(msg)) return
    setManaging(action)
    try {
      const pedir = (force: boolean) => fetch(`/api/properties/${propertyId}/ml-publish`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, ...(force ? { force: true } : {}) }),
      })
      let r = await pedir(false)
      let j = await r.json()
      // La propiedad está reservada, vendida o dada de baja: reactivar la deja visible igual.
      if (r.status === 409 && j.code === 'PROPIEDAD_NO_DISPONIBLE') {
        if (!confirm(`${j.error}\n\n¿Reactivar el aviso igual? Va a quedar visible en el portal.`)) return
        r = await pedir(true)
        j = await r.json()
      }
      if (!r.ok) throw new Error(j.error)
      if (j.needs_retry) {
        // ML retiene el item en validación: el worker lo pausa/cierra en 1-2 min.
        toast.info(j.message ?? 'ML está validando el aviso. Se completará automáticamente en 1-2 minutos.')
      } else {
        toast.success(action === 'close' ? 'Aviso cerrado' : action === 'pause' ? 'Aviso pausado' : 'Aviso reactivado')
      }
      await reload()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error')
    } finally {
      setManaging(null)
    }
  }

  // Si ya hay aviso publicado, mostrar el panel de gestión
  if (!loading && listing?.external_id && property) {
    return (
      <ManageListingPanel
        listing={listing}
        propertyId={propertyId}
        propertyAddress={property.address}
        propertyTitle={property.title}
        managing={managing}
        onAction={changeStatus}
        onBackToDetail={() => router.push(`/properties/${propertyId}`)}
        onReintentarEnvio={async tipo => {
          const r = await fetch(`/api/properties/${propertyId}/portal-actualizacion`, {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ portal: 'mercadolibre', tipo }),
          })
          toast[r.ok ? 'success' : 'error'](r.ok ? 'Se va a reintentar en un minuto.' : 'No se pudo reintentar.')
          await reload()
        }}
      />
    )
  }
  if (loading || !property || !draft) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    )
  }

  const canPublish = validation.ok
  const current = STEPS[idx].id

  /**
   * El `finally` no es decorativo: si `save()` llegara a tirar (hoy no lo hace,
   * pero antes tiraba al intentar parsear como JSON la página de error del
   * gateway), sin él `setSaving(false)` nunca corría y este botón —que es
   * `disabled={!stepValid || saving}`— quedaba muerto en "Guardando…" para
   * siempre, sin ningún aviso. La única salida era recargar la página.
   */
  async function next() {
    setSaving(true)
    try {
      const ok = await save()
      if (!ok) return
      setStepValid(false)
      const siguiente = Math.min(idx + 1, STEPS.length - 1)
      setMaxIdx(m => alcanzadaTras(m, siguiente))
      setIdx(siguiente)
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : 'No se pudo guardar. Volvé a intentar.')
    } finally {
      setSaving(false)
    }
  }
  function back() {
    setStepValid(true)
    setIdx(i => Math.max(i - 1, 0))
  }
  function goTo(targetIdx: number) {
    setStepValid(true)
    setIdx(targetIdx)
  }
  /**
   * Salto por pastilla (pedido del dueño, 2026-09-14). Guarda el borrador
   * igual que "Siguiente" para que lo editado en la etapa actual no se pierda;
   * la regla de a dónde se puede ir es `puedeSaltarA`.
   */
  async function saltarA(destino: number) {
    if (!puedeSaltarA({ destino, actual: idx, maxAlcanzada: maxIdx, actualValida: stepValid })) return
    setSaving(true)
    try {
      const ok = await save()
      if (!ok) return
      goTo(destino)
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : 'No se pudo guardar. Volvé a intentar.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <StepperPills steps={STEPS} idx={idx} maxIdx={maxIdx} stepValid={stepValid} saving={saving} onJump={saltarA} />

      {validation.errors.length > 0 && current === 'confirm' && (
        <Card className="border-red-300">
          <CardContent className="py-3 text-sm text-red-700">{validation.errors.join(' · ')}</CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="py-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={current}
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.18 }}
            >
              {current === 'images' && <StepImages draft={draft} onChange={patch} onValidityChange={setStepValid} />}
              {current === 'media' && <StepMedia draft={draft} onChange={patch} onValidityChange={setStepValid} />}
              {current === 'fields' && <StepFields property={property} attrs={attrs} attrsError={attrsError} draft={draft} onChange={patch} onValidityChange={setStepValid} onRetry={reload} />}
              {current === 'description' && <StepDescription propertyId={propertyId} draft={draft} onChange={patch} onValidityChange={setStepValid} />}
              {current === 'review' && (
                <StepReview
                  draft={draft}
                  attrs={attrs}
                  currency={property.currency}
                  address={property.address}
                  neighborhood={property.neighborhood}
                  canPublish={canPublish}
                  onEdit={() => goTo(0)}
                  onGo={() => { void next() }}
                />
              )}
              {current === 'confirm' && (
                <StepConfirm propertyId={propertyId} draft={draft} currency={property.currency} canPublish={canPublish} onBack={back} />
              )}
            </motion.div>
          </AnimatePresence>
        </CardContent>
      </Card>

      {/* Navegación (oculta en review/confirm que tienen sus propios botones)
          PISO DE CELULAR — los pasos de imágenes y campos son largos: sin
          `sticky` hay que scrollear hasta el fondo para avanzar. Pegada al piso
          de la pantalla, a sangre (`-mx-4` cancela el padding del contenido) y
          respetando la barra de gestos. En escritorio no cambia nada. */}
      {current !== 'review' && current !== 'confirm' && (
        <div className="flex gap-2 max-md:sticky max-md:bottom-0 max-md:z-10 max-md:-mx-4 max-md:border-t max-md:bg-background max-md:px-4 max-md:pt-3 max-md:pb-safe">
          {idx > 0 && (
            <Button variant="outline" onClick={back}>
              <ArrowLeft className="h-4 w-4 mr-1" />Atrás
            </Button>
          )}
          <Button className="flex-1" onClick={next} disabled={!stepValid || saving}>
            {saving ? (
              <><Loader2 className="h-4 w-4 animate-spin mr-1" />Guardando…</>
            ) : (
              <>Siguiente<ArrowRight className="h-4 w-4 ml-1" /></>
            )}
          </Button>
        </div>
      )}
    </div>
  )
}
