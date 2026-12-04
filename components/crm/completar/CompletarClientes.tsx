'use client'

// Completar el cliente de tasaciones sin cliente (crm-completar-clientes). Una tarjeta por proceso.
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { CabeceraCartera } from '@/components/crm/cartera/CabeceraCartera'
import { leerJson } from '@/lib/crm/leer-json'
import { MOTIVOS_DESCARTE_PROPIEDAD } from '@/lib/crm/completar-clientes'
import type { Asesor, ContactoEncontrado, Pendiente } from '@/lib/supabase/completar-clientes'
import { cn } from '@/lib/utils'

const CAMPO = 'min-h-11 w-full rounded-lg border border-input bg-background px-3 text-base md:text-sm'
const BOTON = 'inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-medium disabled:opacity-60 md:min-h-9'
const OPCION = 'flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-lg border border-border px-3 text-center text-sm has-[:checked]:border-brand has-[:checked]:bg-brand/5 has-[:checked]:font-semibold'
const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' })

export function CompletarClientes({ datos }: { datos: { pendientes: Pendiente[]; asesores: Asesor[] } | null }) {
  const [listos, setListos] = useState<Record<string, string>>({})
  if (!datos) return <div role="alert" className="p-6 text-sm">No se pudo cargar la lista. Actualizá la página.</div>
  const faltan = datos.pendientes.filter((p) => !listos[p.id]).length
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-4 md:p-6">
      <CabeceraCartera
        titulo="¿De quién eran estas tasaciones?"
        subtitulo="Se cargaron sin los datos del cliente. Por cada una: elegí a la persona si ya está cargada, cargala si es nueva, marcá que no tenía cliente, o descartala si ya no se trabaja. Lo que guardes se puede corregir después."
      />
      <p role="status" className="text-sm font-medium">{faltan === 0 ? '¡Listo! No queda ninguna.' : `Faltan ${faltan} de ${datos.pendientes.length}`}</p>
      {datos.pendientes.map((p) =>
        listos[p.id] ? (
          <div key={p.id} className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-texto-suave">
            <span className="font-semibold text-foreground">{p.direccion}</span> · {listos[p.id]}
          </div>
        ) : (
          <Tarjeta key={p.id} p={p} asesores={datos.asesores} alListo={(t) => setListos((l) => ({ ...l, [p.id]: t }))} />
        ),
      )}
    </div>
  )
}

function Tarjeta({ p, asesores, alListo }: { p: Pendiente; asesores: Asesor[]; alListo: (texto: string) => void }) {
  const [modo, setModo] = useState<'existente' | 'nuevo' | 'sin_cliente' | 'descartar' | ''>('')
  const [motivo, setMotivo] = useState<string>(MOTIVOS_DESCARTE_PROPIEDAD[0])
  const [otro, setOtro] = useState('')
  const [asesor, setAsesor] = useState(p.asesorSugerido ?? '')
  const [q, setQ] = useState('')
  const [resultados, setResultados] = useState<ContactoEncontrado[] | null>(null)
  const [elegido, setElegido] = useState<ContactoEncontrado | null>(null)
  const [nuevo, setNuevo] = useState({ nombre: '', telefono: '', email: '' })
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    if (modo !== 'existente' || q.trim().length < 2) return setResultados(null)
    let vigente = true
    const t = setTimeout(async () => {
      const r = await leerJson<{ contactos: ContactoEncontrado[] }>(await fetch(`/api/crm/completar-clientes/buscar?q=${encodeURIComponent(q)}`)).catch(() => null)
      if (vigente) setResultados(r?.ok ? r.data.contactos : [])
    }, 300)
    return () => { vigente = false; clearTimeout(t) }
  }, [q, modo])

  async function guardar() {
    if (enviando) return
    setError(null)
    setEnviando(true)
    const motivoFinal = motivo === 'otro' ? otro.trim() : motivo
    const cuerpo = modo === 'sin_cliente' ? { modo } : modo === 'descartar' ? { modo, motivo: motivoFinal } : modo === 'existente' ? { modo, contactId: elegido?.id, asesorId: asesor } : { modo, ...nuevo, asesorId: asesor }
    try {
      const r = await leerJson<{ avisos: string[]; nombre: string | null }>(await fetch(`/api/crm/completar-clientes/${p.id}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
      }))
      if (!r.ok) return setError(r.error)
      const quien = modo === 'sin_cliente' ? 'marcada sin cliente' : modo === 'descartar' ? `descartada · ${motivoFinal}` : `a nombre de ${r.data.nombre ?? (modo === 'existente' ? elegido?.nombre : nuevo.nombre)}`
      alListo([quien, ...r.data.avisos].join(' · '))
    } catch {
      setError('No se pudo guardar. Probá de nuevo.')
    } finally {
      setEnviando(false)
    }
  }

  const id = (s: string) => `${s}-${p.id}`
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4" aria-labelledby={id('t')} data-pendiente={p.id}>
      <div>
        <h2 id={id('t')} className="text-base font-semibold">{p.direccion}</h2>
        <p className="text-[13px] text-texto-suave">
          {[p.barrio, `Tasación del ${fecha(p.tasacionFecha)}`, p.cargo && `la cargó ${p.cargo}`].filter(Boolean).join(' · ')} ·{' '}
          <Link href={`/appraisals/${p.tasacionId}`} target="_blank" className="text-brand underline-offset-2 hover:underline">Ver tasación</Link>
        </p>
      </div>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">¿Quién es el cliente?</legend>
        {([['existente', 'Ya está cargado'], ['nuevo', 'Es alguien nuevo'], ['sin_cliente', 'No tenía cliente'], ['descartar', 'Descartar']] as const).map(([v, t]) => (
          <label key={v} className={cn(OPCION, 'basis-[45%] sm:basis-0')}>
            <input type="radio" name={id('m')} className="sr-only" checked={modo === v} onChange={() => { setModo(v); setError(null) }} />
            {t}
          </label>
        ))}
      </fieldset>
      {modo === 'existente' && (
        <div className="flex flex-col gap-2">
          {elegido ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-brand bg-brand/5 px-3 py-2 text-sm">
              <span><b>{elegido.nombre}</b> · {[elegido.telefono, elegido.email].filter(Boolean).join(' · ')}</span>
              <button type="button" className="text-brand underline" onClick={() => setElegido(null)}>Cambiar</button>
            </div>
          ) : (
            <>
              <input aria-label="Buscar por nombre, teléfono o email" placeholder="Buscar por nombre, teléfono o email" className={CAMPO} value={q} onChange={(e) => setQ(e.target.value)} />
              {resultados?.length === 0 && <p className="text-[13px] text-texto-suave">No encontramos a nadie. Probá con otro dato o elegí «Es alguien nuevo».</p>}
              {resultados && resultados.length > 0 && (
                <ul className="flex flex-col gap-1">
                  {resultados.map((c) => (
                    <li key={c.id}>
                      <button type="button" onClick={() => setElegido(c)} className="w-full rounded-lg border border-border px-3 py-2 text-left text-sm hover:bg-accent">
                        <b>{c.nombre}</b> <span className="text-texto-suave">· {[c.telefono, c.email].filter(Boolean).join(' · ')}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}
      {modo === 'nuevo' && (
        <div className="grid gap-2 sm:grid-cols-3">
          <input aria-label="Nombre y apellido" placeholder="Nombre y apellido" className={CAMPO} value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} />
          <input aria-label="Teléfono" placeholder="Teléfono" type="tel" className={CAMPO} value={nuevo.telefono} onChange={(e) => setNuevo({ ...nuevo, telefono: e.target.value })} />
          <input aria-label="Email" placeholder="Email" type="email" className={CAMPO} value={nuevo.email} onChange={(e) => setNuevo({ ...nuevo, email: e.target.value })} />
        </div>
      )}
      {(modo === 'existente' || modo === 'nuevo') && (
        <label className="flex flex-col gap-1 text-[13px] font-medium">
          ¿Quién lo sigue?
          <select className={CAMPO} value={asesor} onChange={(e) => setAsesor(e.target.value)}>
            <option value="">Elegí el asesor…</option>
            {asesores.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
          </select>
        </label>
      )}
      {modo === 'descartar' && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-[13px] font-medium">¿Por qué se descarta?</legend>
          {[...MOTIVOS_DESCARTE_PROPIEDAD, 'otro'].map((m) => (
            <label key={m} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-border px-3 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand/5">
              <input type="radio" name={id('mot')} className="size-[18px] accent-brand" checked={motivo === m} onChange={() => setMotivo(m)} />
              {m === 'otro' ? 'Otro (escribir)' : m}
            </label>
          ))}
          {motivo === 'otro' && <input aria-label="Escribí el motivo" maxLength={300} className={CAMPO} value={otro} onChange={(e) => setOtro(e.target.value)} />}
          <p className="text-[13px] text-texto-suave">Se cierra con ese motivo. La tasación no se borra y se puede deshacer desde Limpieza.</p>
        </fieldset>
      )}
      {modo === 'sin_cliente' && <p className="text-[13px] text-texto-suave">Se cierra con el motivo «Tasación sin cliente». La tasación no se borra.</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {modo && (
        <div className="flex justify-end">
          <button type="button" className={cn(BOTON, 'bg-foreground text-background')} disabled={enviando || (modo === 'existente' && !elegido) || (modo === 'descartar' && motivo === 'otro' && !otro.trim())} onClick={() => void guardar()}>
            {enviando && <Loader2 aria-hidden className="mr-2 size-4 animate-spin" />}Guardar
          </button>
        </div>
      )}
    </section>
  )
}
