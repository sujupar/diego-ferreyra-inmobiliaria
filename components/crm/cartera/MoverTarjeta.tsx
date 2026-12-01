'use client'

// La ventana que se abre al mover una tarjeta (crm-mover-tarjetas, design.md D3; maqueta,
// pantalla 3). Hace SOLO los pasos simples con las rutas de siempre; los que tienen su propio
// formulario en el proceso llevan ahí. Nunca manda `notes` (pisaría las notas): el motivo del
// descarte va como `nota`, que el servidor agrega debajo.

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { FilaCartera } from '@/lib/crm/cartera'
import { NOMBRE_ETAPA } from '@/lib/crm/etapas'
import { leerJson } from '@/lib/crm/leer-json'
import { coordinarEnVentana, faltaParaCoordinar, movimiento, type Destino, type ProcesoParaMover } from '@/lib/crm/mover-tarjeta'
import { puedeReasignarAsesor } from '@/lib/deals/proceso-manual'
import { cn } from '@/lib/utils'

type Proceso = ProcesoParaMover & { id: string; appraisal_id: string | null; assigned_to: string | null; covered_area: number | null }

const BOTON = 'inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-medium md:raton:min-h-9'
const PRIMARIO = cn(BOTON, 'bg-foreground text-background hover:bg-foreground/90 disabled:opacity-60')
const SECUNDARIO = cn(BOTON, 'border border-border bg-card hover:bg-accent')
const CAMPO = 'flex flex-col gap-1.5 text-[13px] font-medium'
const ENTRADA = 'min-h-11 rounded-lg border border-input bg-background px-3 text-sm md:raton:min-h-9'

const hrefProceso = (id: string) => `/pipeline/${encodeURIComponent(id)}`

/**
 * Al deshacer un descarte, la nota "Descartado desde el tablero: …" deja de valer (la leen el
 * equipo y el agente de WhatsApp): se saca si es lo último de las notas (revisión 3). Sin
 * suerte (otro escribió después, falla la red), queda: no se toca nada que no sea suyo.
 */
async function quitarNotaDeDescarte(id: string, nota: string) {
  try {
    const r = await leerJson<{ data: { notes: string | null } }>(await fetch(`/api/deals/${encodeURIComponent(id)}`))
    const notas = r.ok ? r.data.data.notes ?? '' : ''
    if (!notas.endsWith(nota)) return
    const sin = notas.slice(0, -nota.length).replace(/\s+$/, '')
    await fetch(`/api/deals/${encodeURIComponent(id)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ notes: sin }) })
  } catch {
    // Queda la nota: mejor una nota de más que borrar algo ajeno.
  }
}

export function textoDestino(d: Destino): string {
  return d === 'descartar' ? 'Descartar' : NOMBRE_ETAPA[d]
}

export function MoverTarjeta({
  fila,
  destino,
  rol,
  alCerrar,
  alHecho,
}: {
  fila: FilaCartera
  destino: Destino
  rol: string
  alCerrar: () => void
  /** Se movió: la cartera se vuelve a pedir. */
  alHecho: () => void
}) {
  const m = movimiento(fila.etapa, destino)
  const necesitaProceso = m === 'coordinar' || m === 'entregar'
  const [proceso, setProceso] = useState<Proceso | null>(null)
  const [errorCarga, setErrorCarga] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<{ texto: string; completar: boolean } | null>(null)
  const [dia, setDia] = useState('')
  const [hora, setHora] = useState('')
  const [asesor, setAsesor] = useState('')
  const [asesores, setAsesores] = useState<{ id: string; full_name: string }[]>([])
  const [motivo, setMotivo] = useState('')
  const [faltaMotivo, setFaltaMotivo] = useState(false)
  const elegirAsesor = puedeReasignarAsesor(rol)

  useEffect(() => {
    if (!necesitaProceso) return
    let vigente = true
    fetch(`/api/deals/${encodeURIComponent(fila.id)}`)
      .then((r) => leerJson<{ data: Proceso }>(r))
      .then((r) => {
        if (!vigente) return
        if (!r.ok) return setErrorCarga(`No se pudo leer el proceso: ${r.error}`)
        setProceso(r.data.data)
        setAsesor(r.data.data.assigned_to ?? '')
      })
      .catch(() => vigente && setErrorCarga('No se pudo leer el proceso. Probá de nuevo.'))
    return () => {
      vigente = false
    }
  }, [fila.id, necesitaProceso])

  useEffect(() => {
    if (m !== 'coordinar' || !elegirAsesor) return
    fetch('/api/users/advisors')
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((j) => {
        const lista: { id: string; full_name: string }[] = j.data || []
        setAsesores(lista)
        // Un asesor dado de baja no está en la lista: que el selector no mienta (revisión 4).
        setAsesor((a) => (lista.some((x) => x.id === a) ? a : ''))
      })
      .catch(() => setAsesores([]))
  }, [m, elegirAsesor])

  const nota = `Descartado desde el tablero: ${motivo.trim()}`

  async function avanzar(stage: string, extra: Record<string, unknown> = {}): Promise<boolean> {
    const r = await leerJson<{ success: boolean }>(
      await fetch(`/api/deals/${encodeURIComponent(fila.id)}/advance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // `desde`: si alguien ya lo movió, el servidor responde "El proceso cambió" (409).
        body: JSON.stringify({ stage, desde: fila.etapa, ...extra }),
      }),
    )
    if (!r.ok) {
      setError({ texto: r.error, completar: r.data?.code === 'DATOS_DEL_CLIENTE' })
      return false
    }
    return true
  }

  async function confirmar() {
    setError(null)
    if (m === 'descartar' && !motivo.trim()) {
      setFaltaMotivo(true)
      return
    }
    setEnviando(true)
    try {
      let ok = false
      if (m === 'no_realizada') ok = await avanzar('not_visited')
      else if (m === 'entregar') ok = await avanzar('appraisal_sent')
      else if (m === 'descartar') ok = await avanzar('lost', { nota })
      else if (m === 'coordinar' && proceso) {
        // El MISMO cuerpo que el formulario de coordinación, con lo que ya tiene el proceso.
        const r = await leerJson<{ warning?: string }>(
          await fetch('/api/deals', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              from_deal_id: fila.id,
              contact_name: proceso.contacts?.full_name ?? '',
              contact_phone: proceso.contacts?.phone ?? '',
              contact_email: proceso.contacts?.email ?? '',
              property_address: proceso.property_address,
              scheduled_date: dia,
              scheduled_time: hora || null,
              assigned_to: elegirAsesor ? asesor || null : null,
              notes: null,
              property_type: proceso.property_type,
              property_type_other: proceso.property_type === 'otro' ? proceso.property_type_other : null,
              neighborhood: proceso.neighborhood,
              rooms: proceso.rooms,
              covered_area: proceso.covered_area,
            }),
          }),
        )
        if (!r.ok) setError({ texto: r.error, completar: false })
        else {
          ok = true
          if (r.data.warning) toast.warning(r.data.warning)
        }
      }
      if (!ok) return
      if (m === 'descartar') {
        toast(`${fila.nombre} quedó descartado.`, {
          duration: 6000,
          action: {
            label: 'Deshacer',
            onClick: async () => {
              const r = await leerJson<{ ok: boolean }>(await fetch(`/api/deals/${encodeURIComponent(fila.id)}/undo-lost`, { method: 'POST' }))
              if (r.ok) {
                await quitarNotaDeDescarte(fila.id, nota)
                toast(`${fila.nombre} volvió a ${NOMBRE_ETAPA[fila.etapa]}.`)
                alHecho()
              } else toast.error(r.error)
            },
          },
        })
      } else toast(`${fila.nombre} pasó a ${textoDestino(destino)}.`)
      alHecho()
      alCerrar()
    } catch {
      setError({ texto: 'No se pudo completar. Revisá la conexión y probá de nuevo.', completar: false })
    } finally {
      setEnviando(false)
    }
  }

  let titulo = `Pasar a ${fila.nombre} a ${textoDestino(destino)}`
  let cuerpo: React.ReactNode = null
  let accion: React.ReactNode = null
  const irAlProceso = (texto: string, href = hrefProceso(fila.id)) => (
    <Link href={href} className={PRIMARIO}>
      {texto}
    </Link>
  )

  if (m === null) {
    titulo = 'Ese paso no se hace desde el tablero'
    cuerpo = <p>Pasar de {NOMBRE_ETAPA[fila.etapa]} a {textoDestino(destino)} se hace desde el proceso.</p>
    accion = irAlProceso('Abrir el proceso')
  } else if (m === 'visita') {
    cuerpo = <p>Para marcar la visita como realizada hay que cargar los datos de la visita. El proceso no cambia de etapa hasta que se carguen.</p>
    accion = irAlProceso('Cargar los datos de la visita', `${hrefProceso(fila.id)}?visita=1`)
  } else if (m === 'reagendar') {
    cuerpo = <p>Para volver a coordinar la tasación, elegí el día nuevo desde el proceso.</p>
    accion = irAlProceso('Abrir el proceso')
  } else if (m === 'seguimiento') {
    cuerpo = <p>El seguimiento se carga desde el proceso, con su nota y la tarea para volver a contactarlo.</p>
    accion = irAlProceso('Abrir el proceso')
  } else if (necesitaProceso && !proceso) {
    cuerpo = errorCarga ? (
      <p role="alert" className="text-destructive-texto">{errorCarga}</p>
    ) : (
      <p className="flex items-center gap-2 text-texto-suave">
        <Loader2 aria-hidden className="size-4 animate-spin" /> Leyendo el proceso…
      </p>
    )
  } else if (m === 'coordinar' && proceso && !coordinarEnVentana(proceso)) {
    const faltan = faltaParaCoordinar(proceso)
    const href = proceso.origin === 'clase_gratuita' || !proceso.contact_id
      ? proceso.contact_id ? `/pipeline/new?contact=${encodeURIComponent(proceso.contact_id)}` : hrefProceso(fila.id)
      : `/pipeline/new?deal=${encodeURIComponent(fila.id)}`
    cuerpo = (
      <div className="flex flex-col gap-2">
        <p>{faltan.length > 0 ? 'Para coordinar faltan datos:' : 'Este proceso se coordina desde el formulario completo.'}</p>
        {faltan.length > 0 && (
          <ul className="list-disc pl-5 text-texto-suave">
            {faltan.map((f) => <li key={f}>{f}</li>)}
          </ul>
        )}
      </div>
    )
    accion = irAlProceso('Completar y coordinar', href)
  } else if (m === 'coordinar') {
    cuerpo = (
      <div className="flex flex-col gap-3">
        <p className="text-texto-suave">Al confirmar se le avisa al asesor, igual que hoy.</p>
        <div className="grid grid-cols-2 gap-3">
          <label className={CAMPO}>
            Día de la tasación
            <input type="date" required value={dia} onChange={(e) => setDia(e.target.value)} className={ENTRADA} />
          </label>
          <label className={CAMPO}>
            Hora
            <input type="time" value={hora} onChange={(e) => setHora(e.target.value)} className={ENTRADA} />
          </label>
        </div>
        {elegirAsesor && (
          <label className={CAMPO}>
            Asesor
            <select value={asesor} onChange={(e) => setAsesor(e.target.value)} className={ENTRADA}>
              <option value="">Elegí el asesor</option>
              {asesores.map((a) => <option key={a.id} value={a.id}>{a.full_name}</option>)}
            </select>
          </label>
        )}
      </div>
    )
    accion = (
      <button type="button" onClick={confirmar} disabled={enviando || !dia || (elegirAsesor && !asesor)} className={PRIMARIO}>
        {enviando && <Loader2 aria-hidden className="mr-2 size-4 animate-spin" />}Pasar a Coordinada
      </button>
    )
  } else if (m === 'entregar' && proceso && !proceso.appraisal_id) {
    cuerpo = <p>Todavía no está creada la tasación de este proceso. Primero hay que crearla.</p>
    accion = irAlProceso('Crear la tasación', `/appraisal/new?dealId=${encodeURIComponent(fila.id)}`)
  } else if (m === 'entregar') {
    cuerpo = <p><strong>Al cliente le llega el email con la tasación.</strong> Confirmá solo si ya se la entregaste.</p>
    accion = (
      <button type="button" onClick={confirmar} disabled={enviando} className={PRIMARIO}>
        {enviando && <Loader2 aria-hidden className="mr-2 size-4 animate-spin" />}Marcar entregada
      </button>
    )
  } else if (m === 'no_realizada') {
    cuerpo = <p>La tasación del {fila.tasacion?.fecha ? fila.tasacion.fecha.split('-').reverse().join('/') : 'día coordinado'} no se hizo. Después se puede volver a coordinar desde el proceso.</p>
    accion = (
      <button type="button" onClick={confirmar} disabled={enviando} className={PRIMARIO}>
        {enviando && <Loader2 aria-hidden className="mr-2 size-4 animate-spin" />}Marcar no realizada
      </button>
    )
  } else if (m === 'descartar') {
    titulo = `Descartar a ${fila.nombre}`
    cuerpo = (
      <div className={CAMPO}>
        <label htmlFor="motivo-descarte">Motivo</label>
        <textarea
          id="motivo-descarte"
          value={motivo}
          onChange={(e) => {
            setMotivo(e.target.value)
            setFaltaMotivo(false)
          }}
          rows={3}
          aria-invalid={faltaMotivo}
          aria-describedby={faltaMotivo ? 'motivo-falta' : undefined}
          className="rounded-lg border border-input bg-background px-3 py-2 text-sm font-normal"
          placeholder="Ej.: ya vendió con otra inmobiliaria"
        />
        {faltaMotivo && <span id="motivo-falta" role="alert" className="text-destructive-texto">Escribí el motivo</span>}
      </div>
    )
    accion = (
      <button type="button" onClick={confirmar} disabled={enviando} className={cn(PRIMARIO, 'bg-destructive text-white hover:bg-destructive/90')}>
        {enviando && <Loader2 aria-hidden className="mr-2 size-4 animate-spin" />}Descartar
      </button>
    )
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !enviando && alCerrar()}>
      <DialogContent className="sm:max-w-md" data-mover={m ?? 'no'}>
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription className="sr-only">Confirmación del cambio de etapa</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3 text-sm">
          {cuerpo}
          {error && (
            <div role="alert" className="flex flex-col gap-1 rounded-lg bg-destructive-suave px-3 py-2 text-destructive-texto">
              {error.texto}
              {error.completar && (
                <Link href={`${hrefProceso(fila.id)}?editContact=1`} className="font-medium underline">
                  Completar los datos del cliente
                </Link>
              )}
            </div>
          )}
        </div>
        <DialogFooter className="gap-2">
          <button type="button" onClick={alCerrar} disabled={enviando} className={SECUNDARIO}>
            Cancelar
          </button>
          {accion}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
