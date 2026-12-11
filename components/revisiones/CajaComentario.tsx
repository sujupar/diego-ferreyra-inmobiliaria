'use client'
// Caja de comentario con autoguardado (change revision-flujo-whatsapp). Se guarda 800 ms después de
// dejar de escribir y al salir del campo. A diferencia de la nota del CRM, acá los guardados van
// DE A UNO: si se mandan dos juntos, la base se queda con el que llega último, que puede ser el
// viejo, y la caja diría "Guardado" con otro texto en la base. Al cerrar o salir de la página, lo
// pendiente se manda con `keepalive` para que no se pierda.
import { useEffect, useRef, useState } from 'react'
import { Check, Loader2, MessageSquare } from 'lucide-react'
import { Textarea } from '@/components/ui/textarea'
import type { ComentarioDeOtro } from '@/lib/revisiones/comentarios'

export type EstadoGuardado = '' | 'guardando' | 'guardado' | 'error'
export type GuardarEnServidor = (texto: string, opciones?: { keepalive?: boolean }) => Promise<boolean>

export function useAutoguardado(guardarEnServidor: GuardarEnServidor, inicial: string, espera = 800) {
  const [texto, setTexto] = useState(inicial)
  const [estado, setEstado] = useState<EstadoGuardado>('')
  const guardado = useRef(inicial) // lo que la base ya confirmó
  const ultimo = useRef(inicial) // lo que hay en la caja ahora
  const enVuelo = useRef<string | null>(null) // lo que se está mandando
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const servidor = useRef(guardarEnServidor)
  // La función de guardar se renueva en cada render; el ref la deja al alcance de los listeners.
  useEffect(() => { servidor.current = guardarEnServidor })

  async function bombear(): Promise<void> {
    if (enVuelo.current !== null) return // al terminar, este mismo bucle manda lo último
    const t = ultimo.current
    if (t === guardado.current) return
    enVuelo.current = t
    setEstado('guardando')
    const ok = await servidor.current(t).catch(() => false)
    enVuelo.current = null
    if (!ok) { setEstado('error'); return }
    guardado.current = t
    // Si se siguió escribiendo (o se volvió atrás) mientras viajaba, se manda lo de ahora.
    if (ultimo.current !== t) await bombear()
    else setEstado('guardado')
  }
  function cambiar(t: string) {
    setTexto(t)
    ultimo.current = t
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void bombear(), espera)
  }
  function salir() {
    if (timer.current) clearTimeout(timer.current)
    void bombear()
  }
  useEffect(() => {
    // Cierre de pestaña, recarga o navegación: lo que no llegó a guardarse sale con keepalive.
    const despedida = () => {
      const t = ultimo.current
      if (t !== guardado.current && t !== enVuelo.current) void servidor.current(t, { keepalive: true }).catch(() => false)
    }
    const alOcultar = () => { if (document.visibilityState === 'hidden') despedida() }
    const avisar = (e: BeforeUnloadEvent) => { if (ultimo.current !== guardado.current) e.preventDefault() }
    window.addEventListener('pagehide', despedida)
    document.addEventListener('visibilitychange', alOcultar)
    window.addEventListener('beforeunload', avisar)
    return () => {
      if (timer.current) clearTimeout(timer.current)
      window.removeEventListener('pagehide', despedida)
      document.removeEventListener('visibilitychange', alOcultar)
      window.removeEventListener('beforeunload', avisar)
      despedida()
    }
  }, [])
  return { texto, estado, cambiar, salir }
}

function fechaCorta(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

interface Props {
  revision: string
  item: string
  inicial: string
  otros?: ComentarioDeOtro[]
  max: number
  etiqueta?: string
  ayuda?: string
  grande?: boolean
}

export function CajaComentario({ revision, item, inicial, otros = [], max, etiqueta = 'Tu comentario sobre esta parte', ayuda, grande }: Props) {
  const c = useAutoguardado(async (texto, opciones) => {
    const r = await fetch(`/api/revisiones/${revision}/comentarios`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item, texto }), keepalive: opciones?.keepalive,
    })
    return r.ok
  }, inicial)
  const id = `comentario-${item}`
  return (
    <div className="mt-4 rounded-xl border border-brand/30 bg-brand-soft/40 p-3" data-comentario={item}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={id} className="flex items-center gap-1.5 text-sm font-medium">
          <MessageSquare aria-hidden className="size-4" />{etiqueta}
        </label>
        <span className="text-xs text-texto-suave" aria-live="polite">
          {c.estado === 'guardando' && <><Loader2 aria-hidden className="mr-1 inline size-3 animate-spin" />Guardando…</>}
          {c.estado === 'guardado' && <><Check aria-hidden className="mr-1 inline size-3" />Guardado</>}
          {c.estado === 'error' && <span className="text-destructive">No se pudo guardar. Revisá tu conexión.</span>}
        </span>
      </div>
      {ayuda && <p className="mb-2 text-xs text-texto-suave">{ayuda}</p>}
      <Textarea
        id={id}
        value={c.texto}
        maxLength={max}
        onChange={(e) => c.cambiar(e.target.value)}
        onBlur={c.salir}
        placeholder="Escribí acá lo que cambiarías, lo que te gusta o lo que falta. Se guarda solo."
        className={grande ? 'min-h-[220px] resize-y bg-background' : 'min-h-[90px] resize-y bg-background'}
      />
      {otros.length > 0 && (
        <ul className="mt-3 space-y-2">
          {otros.map((o, i) => (
            <li key={i} className="rounded-lg bg-background px-3 py-2 text-sm">
              <div className="mb-0.5 text-xs text-texto-suave">{o.autor} · {fechaCorta(o.actualizado_en)}</div>
              <p className="whitespace-pre-line">{o.texto}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
