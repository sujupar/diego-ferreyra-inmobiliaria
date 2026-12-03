'use client'

// Limpieza del CRM (crm-limpieza; maqueta 2XgGJBMH2W6zxoF4GJDwwj). Los datos vienen de la página
// de servidor; después de cada acción se vuelven a pedir (`router.refresh`).
import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { CabeceraCartera } from '@/components/crm/cartera/CabeceraCartera'
import { PuntoEtapa } from '@/components/crm/ui/PuntoEtapa'
import { iniciales } from '@/components/crm/ui/iniciales'
import { ALTO_CONTROL_LISTA } from '@/components/crm/ui/medidas'
import { NOMBRE_ETAPA, type EtapaCRM } from '@/lib/crm/etapas'
import { haceCuanto } from '@/lib/crm/formato-fecha'
import { leerJson } from '@/lib/crm/leer-json'
import { ACCIONES_DE, MAX_POR_TANDA, type Accion, type FilaLimpieza, type Grupo } from '@/lib/crm/limpieza'
import type { DatosLimpieza } from '@/lib/supabase/limpieza'
import { cn } from '@/lib/utils'
import { VentanaLimpieza } from './VentanaLimpieza'

const GRUPOS: { grupo: Grupo; titulo: string; texto: string }[] = [
  { grupo: 'ghl', titulo: '1 · Vinieron de GHL', texto: 'Se importaron del sistema viejo. La mayoría nunca se movió acá.' },
  { grupo: 'copia', titulo: '2 · Copias', texto: 'La persona ya tiene otro proceso más nuevo. Esta solicitud quedó de más.' },
  { grupo: 'frenado', titulo: '3 · Frenados de verdad', texto: 'Sin movimiento hace más de 30 días. Hay que decidir caso por caso.' },
]
const NOMBRE_ACCION: Record<Accion, string> = {
  descartar: 'Descartar', copia: 'Cerrar como repetidas', no_copia: 'No es copia', revisado: 'Revisado por 60 días', asignar: 'Asignar asesor',
}
const HECHO: Record<Accion, (n: number) => string> = {
  descartar: (n) => `${n} ${n === 1 ? 'proceso descartado' : 'procesos descartados'}`,
  copia: (n) => `${n} ${n === 1 ? 'copia cerrada' : 'copias cerradas'}`,
  no_copia: (n) => `${n} ${n === 1 ? 'marcado' : 'marcados'} como "no es copia"`,
  revisado: (n) => `${n} ${n === 1 ? 'revisado' : 'revisados'} por 60 días`,
  asignar: (n) => `${n} ${n === 1 ? 'proceso asignado' : 'procesos asignados'}`,
}
const FALTA: Partial<Record<EtapaCRM, string>> = {
  solicitud: 'Llamar o descartar', coordinada: '¿Se hizo la visita?', no_realizada: 'Reagendar o descartar',
  realizada: 'Entregar la tasación', entregada: 'Retomar el contacto', seguimiento: 'Retomar el contacto',
}
const DE_A = 50
const CHIP = 'inline-flex items-center gap-1.5 rounded-full border px-3 text-[13px] max-md:min-h-11 md:min-h-8'
const BOTON = cn('inline-flex items-center rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground hover:bg-accent disabled:opacity-60', ALTO_CONTROL_LISTA)

export function LimpiezaCRM({ datos }: { datos: DatosLimpieza | null }) {
  const router = useRouter()
  const [cargando, empezar] = useTransition()
  const [grupo, setGrupo] = useState<Grupo>('ghl')
  const [filtro, setFiltro] = useState('')
  const [elegidos, setElegidos] = useState<ReadonlySet<string>>(new Set())
  const [cuantas, setCuantas] = useState(DE_A)
  const [accion, setAccion] = useState<Accion | null>(null)
  const [enviando, setEnviando] = useState(false)

  const delGrupo = useMemo(() => (datos?.filas ?? []).filter((f) => f.grupo === grupo), [datos, grupo])
  const filtros = useMemo(() => opcionesDeFiltro(grupo, delGrupo), [grupo, delGrupo])
  const visibles = delGrupo.filter((f) => pasa(f, filtro))
  const elegibles = visibles.filter((f) => !f.dudoso).slice(0, MAX_POR_TANDA)
  // Solo cuenta lo que sigue en la lista: tras aplicar, lo elegido desaparece de los datos.
  const seleccion = delGrupo.filter((f) => elegidos.has(f.id))
  const dudosos = visibles.length - visibles.filter((f) => !f.dudoso).length

  const refrescar = () => empezar(() => router.refresh())
  const limpiar = () => setElegidos(new Set())
  function irA(g: Grupo) {
    setGrupo(g); setFiltro(''); limpiar(); setCuantas(DE_A)
  }
  function alternar(id: string) {
    const s = new Set(elegidos)
    if (!s.delete(id)) s.add(id)
    setElegidos(s)
  }

  async function deshacer(lote: string) {
    try {
      const r = await leerJson<{ hechos: number; omitidos: number }>(await pedir('/api/crm/limpieza/deshacer', { lote }))
      if (!r.ok) return void toast.error(r.error)
      toast(`Se deshizo: ${r.data.hechos}.${r.data.omitidos ? ` ${r.data.omitidos} cambiaron después y quedaron como están.` : ''}`)
    } catch {
      toast.error('No se pudo deshacer. Probá de nuevo.')
    }
    refrescar()
  }

  async function aplicar(a: Accion, extra: Record<string, unknown> = {}): Promise<boolean> {
    if (enviando) return false
    setEnviando(true)
    try {
      const r = await leerJson<{ lote: string; hechos: number; omitidos: number }>(
        await pedir('/api/crm/limpieza', { accion: a, ids: seleccion.map((f) => f.id), ...extra }),
      )
      if (!r.ok) {
        toast.error(r.error)
        return false
      }
      const { lote, hechos, omitidos } = r.data
      const aparte = omitidos ? ` ${omitidos} no se ${omitidos === 1 ? 'tocó' : 'tocaron'}: ${a === 'asignar' ? 'ya tenían asesor o cambiaron' : 'cambiaron en el medio'}.` : ''
      toast(`${HECHO[a](hechos)}.${aparte}`, hechos ? { duration: 15_000, action: { label: 'Deshacer', onClick: () => void deshacer(lote) } } : undefined)
      setAccion(null)
      limpiar()
      refrescar()
      return true
    } catch {
      toast.error('No se pudo completar. Actualizá la página para ver si se aplicó.')
      return false
    } finally {
      setEnviando(false)
    }
  }

  if (!datos) {
    return (
      <div className="flex flex-col gap-4 p-4 md:p-6">
        <CabeceraCartera titulo="Limpieza de procesos" subtitulo="" />
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-4 text-sm">
          No se pudo cargar la lista.
          <button type="button" className={BOTON} onClick={refrescar} disabled={cargando}>Reintentar</button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 p-4 md:p-6" data-limpieza aria-busy={cargando}>
      <CabeceraCartera
        titulo="Limpieza de procesos"
        subtitulo={`${datos.filas.length} procesos abiertos sin movimiento hace más de 30 días, separados según por qué quedaron así. Nada se borra y todo se puede deshacer.`}
      />
      <div className="grid gap-3 md:grid-cols-3">
        {GRUPOS.map((g) => (
          <button
            key={g.grupo}
            type="button"
            aria-pressed={g.grupo === grupo}
            onClick={() => irA(g.grupo)}
            className={cn('flex flex-col gap-1 rounded-xl border bg-card p-4 text-left', g.grupo === grupo ? 'border-brand ring-1 ring-brand' : 'border-border hover:bg-accent')}
          >
            <span className="text-[28px] font-semibold leading-none tabular-nums">{datos.filas.filter((f) => f.grupo === g.grupo).length}</span>
            <span className="text-sm font-semibold">{g.titulo}</span>
            <span className="text-xs text-texto-suave">{g.texto}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar">
        {filtros.map((f) => (
          <button
            key={f.valor}
            type="button"
            aria-pressed={filtro === f.valor}
            onClick={() => { setFiltro(f.valor); limpiar(); setCuantas(DE_A) }}
            className={cn(CHIP, filtro === f.valor ? 'border-foreground bg-foreground text-background' : 'border-border bg-card')}
          >
            {f.etiqueta} <b className="font-semibold">{f.n}</b>
          </button>
        ))}
      </div>

      <section className="overflow-clip rounded-xl border border-border bg-card" aria-label="Procesos">
        <div className={cn('sticky top-0 z-10 flex flex-wrap items-center gap-2 px-3 py-2.5 text-sm', seleccion.length ? 'bg-foreground text-background' : 'border-b border-border bg-card')}>
          {seleccion.length === 0 ? (
            <>
              <button type="button" className={BOTON} disabled={elegibles.length === 0} onClick={() => setElegidos(new Set(elegibles.map((f) => f.id)))}>
                {`Elegir los ${elegibles.length}`}
              </button>
              {dudosos > 0 && <span className="text-[13px] text-texto-suave">{`${dudosos} ${dudosos === 1 ? 'dudoso se elige' : 'dudosos se eligen'} a mano`}</span>}
            </>
          ) : (
            <>
              <span className="mr-auto font-semibold" role="status">{`${seleccion.length} ${seleccion.length === 1 ? 'elegido' : 'elegidos'}`}</span>
              {ACCIONES_DE[grupo].map((a) => (
                <button
                  key={a}
                  type="button"
                  disabled={enviando}
                  className={cn(BOTON, a === 'descartar' && 'text-destructive')}
                  onClick={() => (a === 'no_copia' || a === 'revisado' ? void aplicar(a) : setAccion(a))}
                >
                  {NOMBRE_ACCION[a]}
                </button>
              ))}
              <button type="button" className={cn(BOTON, 'bg-transparent text-background hover:bg-background/10')} onClick={limpiar}>Quitar selección</button>
            </>
          )}
        </div>
        {visibles.length === 0 && <p className="p-8 text-center text-sm text-texto-suave">No queda nada por limpiar acá.</p>}
        <ul>
          {visibles.slice(0, cuantas).map((f) => (
            <FilaDeLimpieza key={f.id} f={f} elegida={elegidos.has(f.id)} alternar={() => alternar(f.id)} />
          ))}
        </ul>
        {visibles.length > cuantas && (
          <div className="flex items-center justify-between gap-2 p-3 text-[13px] text-texto-suave">
            <span>{`Se muestran ${cuantas} de ${visibles.length}`}</span>
            <button type="button" className={BOTON} onClick={() => setCuantas(cuantas + DE_A)}>Ver más</button>
          </div>
        )}
      </section>

      {datos.tandas.length > 0 && (
        <section className="rounded-xl border border-border bg-card p-4" aria-label="Últimas limpiezas">
          <h2 className="mb-2 text-sm font-semibold">Últimas limpiezas</h2>
          <ul className="flex flex-col gap-1">
            {datos.tandas.map((t) => (
              <li key={t.lote} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                <span>
                  {HECHO[t.accion](t.cuantos)}
                  {t.motivo && ` · ${t.motivo}`}
                  <span className="text-texto-suave">{` · ${t.autor ?? 'Sistema'}`} · <span suppressHydrationWarning>{haceCuanto(t.creadoEn, new Date())}</span></span>
                </span>
                <button type="button" className={BOTON} disabled={cargando} onClick={() => void deshacer(t.lote)}>Deshacer</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {accion && (
        <VentanaLimpieza accion={accion} filas={seleccion} enviando={enviando} alCerrar={() => setAccion(null)} alConfirmar={(extra) => void aplicar(accion, extra)} />
      )}
    </div>
  )
}

function FilaDeLimpieza({ f, elegida, alternar }: { f: FilaLimpieza; elegida: boolean; alternar: () => void }) {
  const href = f.contactoId ? `/contacts/${f.contactoId}?volver=${encodeURIComponent('/crm/limpieza')}` : `/pipeline/${f.id}`
  return (
    <li className={cn('flex items-start gap-3 border-b border-border px-3 py-2.5 last:border-b-0', elegida && 'bg-brand/5')} data-fila={f.id}>
      <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center md:size-9">
        <input type="checkbox" className="size-[18px] accent-brand" checked={elegida} onChange={alternar} aria-label={`Elegir ${f.nombre}`} />
      </label>
      <div className="grid min-w-0 flex-1 gap-x-4 gap-y-1 text-[13px] lg:grid-cols-[minmax(0,2fr)_8rem_6rem_minmax(0,1.6fr)_minmax(0,1fr)] lg:items-center">
        <Link href={href} className="flex min-w-0 items-center gap-2.5">
          <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold">{iniciales(f.nombre)}</span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{f.nombre}</span>
            <span className="block truncate text-xs text-texto-suave">{f.direccion || 'Sin dirección'}</span>
          </span>
        </Link>
        <PuntoEtapa etapa={f.etapa} etiqueta={NOMBRE_ETAPA[f.etapa]} />
        <span className="tabular-nums"><span className="text-texto-suave lg:hidden">Quieto hace </span>{`${f.dias} días`}</span>
        <span className="min-w-0">
          {f.destino ? (
            <>
              <span className="text-texto-suave">Queda: </span>
              <Link href={`/pipeline/${f.destino.id}`} className="font-medium text-brand underline-offset-2 hover:underline">
                {[f.destino.masAvanzado ? NOMBRE_ETAPA[f.destino.etapa] : 'Solicitud más nueva', f.destino.direccion, f.destino.asesor].filter(Boolean).join(' · ')}
              </Link>
            </>
          ) : f.grupo === 'frenado' ? (FALTA[f.etapa] ?? '') : 'Importado de GHL'}
          {f.dudoso && <span className="block font-medium text-destructive">{f.dudoso}</span>}
        </span>
        <span className={cn(f.sinAsesor && 'text-destructive')}>{f.asesor ?? 'Sin asesor'}</span>
      </div>
    </li>
  )
}

function opcionesDeFiltro(g: Grupo, filas: FilaLimpieza[]): { valor: string; etiqueta: string; n: number }[] {
  const todos = { valor: '', etiqueta: 'Todos', n: filas.length }
  if (g === 'copia') {
    return [todos, { valor: 'avanzado', etiqueta: 'Tiene otro más avanzado', n: filas.filter((f) => f.destino?.masAvanzado).length }, { valor: 'repetida', etiqueta: 'Se anotó dos veces', n: filas.filter((f) => !f.destino?.masAvanzado).length }]
  }
  const cuenta = new Map<EtapaCRM, number>()
  for (const f of filas) cuenta.set(f.etapa, (cuenta.get(f.etapa) ?? 0) + 1)
  return [todos, ...[...cuenta].sort((a, b) => b[1] - a[1]).map(([e, n]) => ({ valor: e, etiqueta: NOMBRE_ETAPA[e], n }))]
}

function pasa(f: FilaLimpieza, filtro: string): boolean {
  if (!filtro) return true
  if (filtro === 'avanzado') return !!f.destino?.masAvanzado
  if (filtro === 'repetida') return !!f.destino && !f.destino.masAvanzado
  return f.etapa === filtro
}

function pedir(url: string, cuerpo: unknown) {
  return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
}
