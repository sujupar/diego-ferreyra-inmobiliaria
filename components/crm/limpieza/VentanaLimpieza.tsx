'use client'

import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { NOMBRE_ETAPA, type EtapaCRM } from '@/lib/crm/etapas'
import { MOTIVOS_DESCARTE, type Accion, type FilaLimpieza } from '@/lib/crm/limpieza'

const OPCION = 'flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-border px-3 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand/5'

/** Confirma una acción de Limpieza: cuántos, qué va a pasar y lo que haga falta elegir. */
export function VentanaLimpieza({ accion, filas, enviando, alCerrar, alConfirmar }: {
  accion: Accion
  filas: FilaLimpieza[]
  enviando: boolean
  alCerrar: () => void
  alConfirmar: (extra: Record<string, unknown>) => void
}) {
  const n = filas.length
  const [motivo, setMotivo] = useState<string>(filas[0]?.grupo === 'ghl' ? MOTIVOS_DESCARTE[0] : MOTIVOS_DESCARTE[1])
  const [otro, setOtro] = useState('')
  const [asesor, setAsesor] = useState('')
  const [conTarea, setConTarea] = useState(true)
  const [asesores, setAsesores] = useState<{ id: string; full_name: string }[] | 'error' | null>(null)
  const procesos = `${n} ${n === 1 ? 'proceso' : 'procesos'}`

  useEffect(() => {
    if (accion !== 'asignar') return
    let vigente = true
    fetch('/api/users/advisors')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j) => vigente && setAsesores(j.data ?? []))
      .catch(() => vigente && setAsesores('error'))
    return () => { vigente = false }
  }, [accion])

  const porEtapa = new Map<EtapaCRM, number>()
  for (const f of filas) porEtapa.set(f.etapa, (porEtapa.get(f.etapa) ?? 0) + 1)
  const motivoFinal = motivo === 'otro' ? otro.trim() : motivo
  const listo = accion === 'descartar' ? !!motivoFinal : accion === 'asignar' ? !!asesor : true
  const titulo = accion === 'asignar' ? `Asignar asesor a ${procesos}` : accion === 'copia' ? `Cerrar ${n} ${n === 1 ? 'copia' : 'copias'}` : `Descartar ${procesos}`
  const texto = accion === 'asignar'
    ? 'El asesor pasa a verlos en su CRM. Los que ya tienen asesor quedan igual.'
    : accion === 'copia'
      ? 'Salen del tablero y sus tareas pendientes se cierran. El mensaje y la campaña de donde vinieron pasan al proceso que queda. No sale ningún email.'
      : 'Pasan a Descartado y el motivo queda en la ficha de cada persona. Sus tareas pendientes se cierran. No sale ningún email.'

  return (
    <Dialog open onOpenChange={(a) => { if (!a && !enviando) alCerrar() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{texto} Se puede deshacer.</DialogDescription>
        </DialogHeader>
        <ul className="rounded-lg border border-border bg-secondary/40 px-3 text-[13px]">
          {[...porEtapa].sort((a, b) => b[1] - a[1]).map(([e, c]) => (
            <li key={e} className="flex justify-between border-b border-border py-1.5 last:border-b-0"><span className="font-medium">{NOMBRE_ETAPA[e]}</span><span>{c}</span></li>
          ))}
        </ul>
        {accion === 'descartar' && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[13px] font-semibold">Motivo</legend>
            {[...MOTIVOS_DESCARTE, 'otro'].map((m) => (
              <label key={m} className={OPCION}>
                <input type="radio" name="motivo" className="size-[18px] accent-brand" checked={motivo === m} onChange={() => setMotivo(m)} />
                {m === 'otro' ? 'Otro (escribir)' : m}
              </label>
            ))}
            {motivo === 'otro' && (
              <input aria-label="Escribí el motivo" autoFocus maxLength={300} value={otro} onChange={(e) => setOtro(e.target.value)} className="min-h-11 rounded-lg border border-input bg-background px-3 text-base md:text-sm" />
            )}
          </fieldset>
        )}
        {accion === 'asignar' && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[13px] font-semibold">Asesor</legend>
            {asesores === null && <p className="text-sm text-texto-suave">Cargando…</p>}
            {asesores === 'error' && <p role="alert" className="text-sm text-destructive">No se pudieron cargar los asesores. Cerrá y probá de nuevo.</p>}
            {Array.isArray(asesores) && asesores.map((a) => (
              <label key={a.id} className={OPCION}>
                <input type="radio" name="asesor" className="size-[18px] accent-brand" checked={asesor === a.id} onChange={() => setAsesor(a.id)} />
                {a.full_name}
              </label>
            ))}
            <label className={OPCION}>
              <input type="checkbox" className="size-[18px] accent-brand" checked={conTarea} onChange={(e) => setConTarea(e.target.checked)} />
              Crearle la tarea &quot;Retomar el contacto&quot; para mañana en cada uno
            </label>
          </fieldset>
        )}
        <DialogFooter>
          <Button variant="outline" className="max-md:min-h-11" disabled={enviando} onClick={alCerrar}>Cancelar</Button>
          <Button
            variant={accion === 'asignar' ? 'default' : 'destructive'}
            className="max-md:min-h-11"
            disabled={!listo || enviando}
            onClick={() => alConfirmar(accion === 'descartar' ? { motivo: motivoFinal } : accion === 'asignar' ? { asesorId: asesor, conTarea } : {})}
          >
            {enviando && <Loader2 aria-hidden className="mr-2 size-4 animate-spin" />}
            {accion === 'asignar' ? `Asignar ${n}` : accion === 'copia' ? `Cerrar ${n}` : `Descartar ${n}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
