'use client'

// Revisión de pendientes (crm-revisar-pendientes): una tarjeta por proceso, nota con autoguardado.
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Check, Loader2, MessageCircle, Phone } from 'lucide-react'
import { CabeceraCartera } from '@/components/crm/cartera/CabeceraCartera'
import { CompletarDatosCliente } from '@/components/deals/CompletarDatosCliente'
import { leerJson } from '@/lib/crm/leer-json'
import {
  MAX_NOTA, MOTIVOS_DESCARTE_COORDINADA, MOTIVOS_DESCARTE_SOLICITUD, sumarDias, textoDecision,
  type Decision, type TipoRevision,
} from '@/lib/crm/revision'
import type { Asesor, ItemRevision } from '@/lib/supabase/revision'
import { cn } from '@/lib/utils'

const CAMPO = 'min-h-11 w-full rounded-lg border border-input bg-background px-3 text-base md:text-sm'
const BOTON = 'inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-medium disabled:opacity-60 md:min-h-9'
const OPCION = 'flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-border px-3 text-center text-sm has-[:checked]:border-brand has-[:checked]:bg-brand/5 has-[:checked]:font-semibold'
const TZ = 'America/Argentina/Buenos_Aires'
const fecha = (s: string) => new Date(s.length === 10 ? `${s}T12:00:00Z` : s).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ })
const hoyAR = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ })
const haceDias = (iso: string) => Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 86_400_000))
const ORIGEN: Record<string, string> = { embudo: 'Anuncios', referido: 'Referido', historico: 'Histórico', clase_gratuita: 'Clase gratuita' }
const TIPO: Record<string, string> = { departamento: 'Departamento', casa: 'Casa', ph: 'PH', otro: 'Otro' }

export interface DatosRevision {
  tipo: TipoRevision
  items: ItemRevision[]
  resueltos: ItemRevision[]
  asesores: Asesor[]
  veTodas: boolean
  asesorElegido: string | null
}

const TEXTOS: Record<TipoRevision, { titulo: string; subtitulo: string }> = {
  solicitudes: {
    titulo: 'Revisar solicitudes',
    subtitulo: 'Solicitudes que entraron antes del 26/11, cuando todavía no se registraban las llamadas. Por cada persona: si sigue interesada, agendá cuándo volver a llamarla; si quiere tasar, coordiná; si no, descartala con el motivo. Lo que escribas en la nota se guarda solo.',
  },
  coordinadas: {
    titulo: 'Resultado de las tasaciones',
    subtitulo: 'Tasaciones coordinadas cuya fecha ya pasó. Por cada una, cargá qué pasó. Lo que escribas en la nota se guarda solo.',
  },
}

export function RevisionPendientes({ datos }: { datos: DatosRevision | null }) {
  const router = useRouter()
  const [hechos, setHechos] = useState<Record<string, string>>({})
  if (!datos) return <div role="alert" className="p-6 text-sm">No se pudo cargar la lista. Actualizá la página.</div>
  const faltan = datos.items.filter((p) => !hechos[p.id]).length
  const t = TEXTOS[datos.tipo]
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-4 md:p-6">
      <CabeceraCartera titulo={t.titulo} subtitulo={t.subtitulo} />
      {datos.tipo === 'coordinadas' && datos.veTodas && (
        <label className="flex max-w-xs flex-col gap-1 text-[13px] font-medium">
          Asesor
          <select className={CAMPO} value={datos.asesorElegido ?? ''} onChange={(e) => router.push(e.target.value ? `?asesor=${e.target.value}` : '?')}>
            <option value="">Todos</option>
            {datos.asesores.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
          </select>
        </label>
      )}
      <p role="status" className="text-sm font-medium">{faltan === 0 ? '¡Listo! No queda ninguna.' : `Faltan ${faltan} de ${datos.items.length}`}</p>
      {datos.items.map((p) =>
        hechos[p.id] ? (
          <div key={p.id} className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-texto-suave">
            <span className="font-semibold text-foreground">{p.nombre ?? p.direccion}</span> · {hechos[p.id]}
          </div>
        ) : (
          <Tarjeta key={p.id} p={p} tipo={datos.tipo} verAsesor={datos.veTodas} alListo={(txt) => setHechos((h) => ({ ...h, [p.id]: txt }))} />
        ),
      )}
      {datos.resueltos.length > 0 && <Resueltos tipo={datos.tipo} items={datos.resueltos} />}
    </div>
  )
}

/** La nota: se guarda 800 ms después de dejar de escribir y al salir del campo. */
function useNota(tipo: TipoRevision, id: string, inicial: string) {
  const [nota, setNota] = useState(inicial)
  const [estado, setEstado] = useState<'' | 'guardando' | 'guardado' | 'error'>('')
  const guardada = useRef(inicial)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const turno = useRef(0)

  async function guardar(texto: string) {
    if (texto === guardada.current) return
    const mio = ++turno.current
    setEstado('guardando')
    const r = await fetch(`/api/crm/revision/${id}/nota`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo, nota: texto }),
    }).then((x) => leerJson(x)).catch(() => null)
    // Una respuesta vieja que llega tarde no pisa el estado de un guardado más nuevo.
    if (mio !== turno.current) return
    if (r?.ok) { guardada.current = texto; setEstado('guardado') } else setEstado('error')
  }
  function cambiar(texto: string) {
    setNota(texto)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void guardar(texto), 800)
  }
  function salir() {
    if (timer.current) clearTimeout(timer.current)
    void guardar(nota)
  }
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  // Al decidir, la nota viaja en el mismo pedido: se cancela el autoguardado pendiente.
  function alDecidir() { if (timer.current) clearTimeout(timer.current) }
  return { nota, estado, cambiar, salir, alDecidir }
}

function Tarjeta({ p, tipo, verAsesor, alListo }: { p: ItemRevision; tipo: TipoRevision; verAsesor: boolean; alListo: (texto: string) => void }) {
  const n = useNota(tipo, p.id, p.nota)
  const solicitudes = tipo === 'solicitudes'
  const [accion, setAccion] = useState<Decision['accion'] | 'coordinar' | ''>('')
  const motivos: readonly string[] = solicitudes ? MOTIVOS_DESCARTE_SOLICITUD : MOTIVOS_DESCARTE_COORDINADA
  const [motivo, setMotivo] = useState<string>(motivos[0])
  const [otro, setOtro] = useState('')
  const [dia, setDia] = useState(sumarDias(hoyAR(), 1))
  const [hora, setHora] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [completar, setCompletar] = useState(false)
  const [mensajeAbierto, setMensajeAbierto] = useState(false)

  function cuerpo(): Decision | null {
    if (accion === 'descartar') return { accion, motivo: motivo === 'otro' ? otro.trim() : motivo }
    if (accion === 'llamar') return { accion, fecha: dia }
    if (accion === 'fecha') return { accion, fecha: dia, hora: hora || null }
    if (accion === 'visita' || accion === 'entregada' || accion === 'no_se_hizo') return { accion }
    return null
  }

  async function guardar() {
    const d = cuerpo()
    if (!d || enviando) return
    setError(null)
    setEnviando(true)
    try {
      // La nota viaja con la decisión: es lo que se ve en pantalla, aunque el autoguardado no haya llegado.
      n.alDecidir()
      const r = await leerJson<{ avisos: string[] }>(await fetch(`/api/crm/revision/${p.id}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo, ...d, nota: n.nota }),
      }))
      if (!r.ok) {
        if (r.status === 422) return setCompletar(true)
        return setError(r.error)
      }
      alListo([textoDecision(d, fecha), ...r.data.avisos].join(' · '))
    } catch {
      setError('No se pudo guardar. Probá de nuevo.')
    } finally {
      setEnviando(false)
    }
  }

  const opciones: [Decision['accion'] | 'coordinar', string][] = solicitudes
    ? [['llamar', 'Sigue interesada: la vuelvo a llamar'], ['coordinar', 'Quiere tasar: coordinar'], ['descartar', 'Descartar']]
    : [['visita', 'Se hizo la visita'], ['entregada', 'Ya entregué la tasación'], ['fecha', 'Cambió la fecha'], ['no_se_hizo', 'No se hizo: volver a coordinar'], ['descartar', 'Descartar']]
  const id = (s: string) => `${s}-${p.id}`
  const digitos = (p.telefono ?? '').replace(/\D/g, '')
  const largo = (p.mensaje?.length ?? 0) > 220

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4" aria-labelledby={id('t')} data-revision={p.id}>
      <div className="flex flex-col gap-1">
        <h2 id={id('t')} className="text-base font-semibold">{p.nombre ?? 'Sin nombre'}</h2>
        <p className="text-[13px] text-texto-suave">
          {[p.direccion, p.barrio, p.tipo && (TIPO[p.tipo] ?? p.tipo), p.ambientes && `${p.ambientes} amb.`].filter(Boolean).join(' · ')}
        </p>
        <p className="text-[13px] text-texto-suave">
          {solicitudes
            ? `Entró el ${fecha(p.entro)} (hace ${haceDias(p.entro)} días)`
            : `Tasación del ${p.dia ? fecha(p.dia) : '—'}${p.hora ? ` a las ${p.hora}` : ''}`}
          {p.origen && ` · ${ORIGEN[p.origen] ?? p.origen}`}
          {(verAsesor || solicitudes) && p.asesor && ` · Asesor: ${p.asesor}`}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {p.telefono && (
            <a href={`tel:${p.telefono}`} className="inline-flex items-center gap-1 text-brand underline-offset-2 hover:underline">
              <Phone aria-hidden className="size-3.5" />{p.telefono}
            </a>
          )}
          {digitos.length >= 8 && (
            <a href={`https://wa.me/${digitos}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand underline-offset-2 hover:underline">
              <MessageCircle aria-hidden className="size-3.5" />WhatsApp
            </a>
          )}
          {p.email && <a href={`mailto:${p.email}`} className="text-brand underline-offset-2 hover:underline">{p.email}</a>}
          {!p.telefono && !p.email && <span className="text-texto-suave">Sin teléfono ni email</span>}
          <Link href={`/pipeline/${encodeURIComponent(p.id)}`} target="_blank" className="text-brand underline-offset-2 hover:underline">Ver el proceso</Link>
        </div>
        {solicitudes && (
          <p className="text-[13px] text-texto-suave">
            {p.ultimoWhatsapp
              ? `Último WhatsApp: ${fecha(p.ultimoWhatsapp.at)} · ${p.ultimoWhatsapp.entrante ? 'escribió la persona' : 'le escribimos nosotros'}`
              : 'Sin WhatsApp por la plataforma'}
          </p>
        )}
        {p.mensaje && (
          <div className="rounded-lg bg-muted/50 px-3 py-2 text-[13px]">
            <p className={cn('whitespace-pre-line', largo && !mensajeAbierto && 'line-clamp-3')}>{p.mensaje}</p>
            {largo && (
              <button type="button" className="mt-1 text-brand underline-offset-2 hover:underline" onClick={() => setMensajeAbierto((v) => !v)}>
                {mensajeAbierto ? 'Ver menos' : 'Ver todo'}
              </button>
            )}
          </div>
        )}
      </div>

      <label className="flex flex-col gap-1 text-[13px] font-medium">
        <span className="flex items-center justify-between">
          Nota
          <span aria-live="polite" className="font-normal text-texto-suave">
            {n.estado === 'guardando' && <><Loader2 aria-hidden className="mr-1 inline size-3 animate-spin" />Guardando…</>}
            {n.estado === 'guardado' && <><Check aria-hidden className="mr-1 inline size-3" />Guardado</>}
            {n.estado === 'error' && <span className="text-destructive">No se pudo guardar la nota</span>}
          </span>
        </span>
        <textarea
          className="min-h-20 w-full rounded-lg border border-input bg-background px-3 py-2 text-base md:text-sm"
          maxLength={MAX_NOTA} value={n.nota} onChange={(e) => n.cambiar(e.target.value)} onBlur={n.salir}
          placeholder={solicitudes ? 'Qué te dijo, cuándo la llamaste…' : 'Qué pasó en la visita, qué quedó pendiente…'}
        />
      </label>

      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-1 text-[13px] font-medium">¿Qué pasó?</legend>
        {opciones.map(([v, txt]) => (
          <label key={v} className={cn(OPCION, 'basis-full sm:basis-[calc(50%-0.25rem)]')}>
            <input type="radio" name={id('a')} className="sr-only" checked={accion === v} onChange={() => { setAccion(v); setError(null) }} />
            {txt}
          </label>
        ))}
      </fieldset>

      {accion === 'llamar' && (
        <label className="flex max-w-xs flex-col gap-1 text-[13px] font-medium">
          ¿Cuándo la volvés a llamar?
          <input type="date" className={CAMPO} min={hoyAR()} value={dia} onChange={(e) => setDia(e.target.value)} />
          <span className="font-normal text-texto-suave">Te queda una tarea de llamada ese día.</span>
        </label>
      )}
      {accion === 'coordinar' && (
        <p className="text-[13px] text-texto-suave">
          <Link href={`/pipeline/new?deal=${encodeURIComponent(p.id)}`} target="_blank" className="font-medium text-brand underline-offset-2 hover:underline">Abrir «Coordinar tasación»</Link>
          {' '}en otra pestaña. Cuando la coordines, sale sola de esta lista.
        </p>
      )}
      {accion === 'fecha' && (
        <div className="grid max-w-sm grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-[13px] font-medium">Nueva fecha<input type="date" className={CAMPO} min={hoyAR()} value={dia} onChange={(e) => setDia(e.target.value)} /></label>
          <label className="flex flex-col gap-1 text-[13px] font-medium">Hora (opcional)<input type="time" className={CAMPO} value={hora} onChange={(e) => setHora(e.target.value)} /></label>
        </div>
      )}
      {(accion === 'visita' || accion === 'entregada') && (
        <p className="text-[13px] text-texto-suave">Pasa a {accion === 'visita' ? 'Realizada' : 'Entregada'}. No se le manda nada al cliente.</p>
      )}
      {accion === 'no_se_hizo' && <p className="text-[13px] text-texto-suave">Pasa a «No realizada» y vuelve a la coordinación para darle otra fecha.</p>}
      {accion === 'descartar' && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-[13px] font-medium">¿Por qué se descarta?</legend>
          {[...motivos, 'otro'].map((m) => (
            <label key={m} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-border px-3 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand/5">
              <input type="radio" name={id('mot')} className="size-[18px] accent-brand" checked={motivo === m} onChange={() => setMotivo(m)} />
              {m === 'otro' ? 'Otro (escribir)' : m}
            </label>
          ))}
          {motivo === 'otro' && <input aria-label="Escribí el motivo" maxLength={300} className={CAMPO} value={otro} onChange={(e) => setOtro(e.target.value)} />}
          <p className="text-[13px] text-texto-suave">Se cierra con ese motivo y la nota. Se puede deshacer desde esta misma página.</p>
        </fieldset>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {accion && accion !== 'coordinar' && (
        <div className="flex justify-end">
          <button type="button" className={cn(BOTON, 'bg-foreground text-background')} disabled={enviando || (accion === 'descartar' && motivo === 'otro' && !otro.trim()) || ((accion === 'llamar' || accion === 'fecha') && !dia)} onClick={() => void guardar()}>
            {enviando && <Loader2 aria-hidden className="mr-2 size-4 animate-spin" />}Guardar
          </button>
        </div>
      )}
      {completar && (
        <CompletarDatosCliente
          dealId={p.id} motivo="para cargar el resultado"
          onCerrar={() => setCompletar(false)}
          onListo={() => { setCompletar(false); void guardar() }}
        />
      )}
    </section>
  )
}

function Resueltos({ tipo, items }: { tipo: TipoRevision; items: ItemRevision[] }) {
  const router = useRouter()
  const [abierto, setAbierto] = useState(false)
  const [deshaciendo, setDeshaciendo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  async function deshacer(id: string) {
    setError(null)
    setDeshaciendo(id)
    const r = await leerJson(await fetch(`/api/crm/revision/${id}/deshacer`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo }),
    })).catch(() => null)
    setDeshaciendo(null)
    if (r?.ok) router.refresh()
    else setError(r && !r.ok ? r.error : 'No se pudo deshacer.')
  }
  return (
    <section className="mt-4 flex flex-col gap-2">
      <button type="button" className="self-start text-sm font-medium text-brand underline-offset-2 hover:underline" aria-expanded={abierto} onClick={() => setAbierto((v) => !v)}>
        {abierto ? 'Ocultar' : 'Ver'} lo ya revisado ({items.length})
      </button>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {abierto && items.map((p) => (
        <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm">
          <span>
            <span className="font-semibold">{p.nombre ?? p.direccion}</span>
            <span className="text-texto-suave"> · {p.decision ? textoDecision(p.decision, fecha) : ''}</span>
          </span>
          {p.puedeDeshacer && (
            <button type="button" className={cn(BOTON, 'border border-border')} disabled={deshaciendo === p.id} onClick={() => void deshacer(p.id)}>
              {deshaciendo === p.id && <Loader2 aria-hidden className="mr-2 size-4 animate-spin" />}Deshacer
            </button>
          )}
        </div>
      ))}
    </section>
  )
}
