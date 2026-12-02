'use client'

// El tablero de tarjetas del CRM (crm-tablero-tarjetas, design.md D3; maqueta aprobada,
// pantallas 1 y 4). Dibuja lo que arma `lib/crm/cartera-tablero.ts`: no decide nada.
// Desde `md`, una fila de columnas que se recorre con el teclado; debajo de `md`, un grupo
// de botones (uno por etapa) y una sola columna a lo ancho.

import { createContext, useContext, useId, useMemo, useState } from 'react'
import { DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import Link from 'next/link'
import { AlertTriangle, ArrowLeftRight, CalendarDays, Clock, GripVertical, LayoutGrid, List, RefreshCw, Trash2 } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { destinos, type Destino } from '@/lib/crm/mover-tarjeta'
import { MoverTarjeta, textoDestino } from './MoverTarjeta'
import type { FilaCartera, FiltrosCartera } from '@/lib/crm/cartera'
import type { Vista } from '@/lib/crm/cartera-vista'
import { datoAsesor, datoProximo, hrefDeFila, iniciales, miles, NOMBRE_ORIGEN, subtituloDeFila } from '@/lib/crm/cartera-pantalla'
import { armarTablero, numerosDeArriba, TARJETAS_POR_VEZ, tiempoDeLaTarjeta, type ColumnaTablero, type NumeroDeArriba } from '@/lib/crm/cartera-tablero'
import { colorDeEtapa } from '@/lib/crm/color-etapa'
import { textoLlamadas, type EnQueLlamada } from '@/lib/crm/en-que-llamada'
import { PuntosLlamadas } from './DatosFila'
import { NOMBRE_ETAPA, type EtapaCRM } from '@/lib/crm/etapas'
import { cn } from '@/lib/utils'

const TOCABLE = 'min-h-11 md:raton:min-h-9'

// ── Tablero / Lista ──────────────────────────────────────────────────────────────────────

export function ModoCartera({ modo, alCambiar }: { modo: 'tablero' | 'lista'; alCambiar: (m: 'tablero' | 'lista') => void }) {
  const boton = (m: 'tablero' | 'lista', texto: string, Icono: typeof List) => (
    <button
      type="button"
      aria-pressed={modo === m}
      onClick={() => alCambiar(m)}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md px-3 text-[13px] font-medium text-texto-suave',
        TOCABLE,
        modo === m && 'bg-card text-foreground shadow-sm',
      )}
    >
      <Icono aria-hidden className="size-4" />
      {texto}
    </button>
  )
  return (
    <div role="group" aria-label="Cómo ver los procesos" className="inline-flex gap-0.5 rounded-lg bg-muted p-[3px]" data-modo>
      {boton('tablero', 'Tablero', LayoutGrid)}
      {boton('lista', 'Lista', List)}
    </div>
  )
}

// ── Números de arriba ────────────────────────────────────────────────────────────────────

export function NumerosCartera({
  filas,
  vista,
  fuentes,
  ahora,
  clave,
  truncado,
  alFiltrar,
  alReintentar,
}: {
  filas: FilaCartera[]
  vista: Vista
  fuentes: { ultimoContacto: 'ok' | 'error'; tareas: 'ok' | 'error' }
  ahora: Date
  /** Cambia solo cuando llegan datos nuevos: los números no dependen de los filtros. */
  clave: string
  truncado: boolean
  alFiltrar: (f: NonNullable<NumeroDeArriba['filtro']>) => void
  alReintentar: () => void
}) {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `clave` resume filas, vista y fuentes
  const numeros = useMemo(() => numerosDeArriba(filas, vista, fuentes, ahora), [clave])
  return (
    <section aria-label="Números de la cartera" className="flex flex-col gap-2" data-numeros>
      <ul className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-5">
        {numeros.map((n) => {
          const contenido = (
            <>
              <span className="text-xs text-texto-suave">{n.etiqueta}</span>
              {n.valor === 'error' ? (
                <span className="flex items-center gap-1 text-[13px] font-medium text-texto-suave">
                  <AlertTriangle aria-hidden className="size-3.5" />
                  No se pudo contar
                </span>
              ) : (
                <span className={cn('text-xl font-semibold tabular-nums', n.alerta && n.valor > 0 && 'text-destructive-texto')}>{miles(n.valor)}</span>
              )}
            </>
          )
          const clases = 'flex h-full w-full flex-col items-start gap-0.5 rounded-xl border border-border bg-card px-3.5 py-2.5 text-left'
          return (
            <li key={n.clave} data-numero={n.clave}>
              {n.valor === 'error' ? (
                <div className={clases}>
                  {contenido}
                  <button type="button" onClick={alReintentar} className={cn('inline-flex items-center gap-1 text-xs font-medium text-brand', TOCABLE)}>
                    <RefreshCw aria-hidden className="size-3" /> Reintentar
                  </button>
                </div>
              ) : n.filtro ? (
                <button
                  type="button"
                  onClick={() => alFiltrar(n.filtro!)}
                  aria-label={`${n.etiqueta}: ${n.valor}. Ver en la lista`}
                  className={cn(clases, 'hover:border-brand/40 hover:bg-accent')}
                >
                  {contenido}
                </button>
              ) : (
                <div className={clases}>{contenido}</div>
              )}
            </li>
          )
        })}
      </ul>
      {truncado && <p className="text-xs text-texto-suave">La lista llegó al tope: estos números no son totales.</p>}
    </section>
  )
}

// ── La tarjeta ───────────────────────────────────────────────────────────────────────────

function ProximoDeTarjeta({ fila, ahora }: { fila: FilaCartera; ahora: Date }) {
  const d = datoProximo(fila, ahora)
  if (d.tipo === 'error') return <span className="text-xs text-texto-suave">Próximo paso: no se pudo cargar</span>
  if (d.tipo === 'nada' || d.tipo === 'cierre') {
    return <span className="self-start rounded-md bg-muted px-2 py-1 text-xs italic text-texto-suave">{d.tipo === 'nada' ? 'Sin próximo paso' : d.texto}</span>
  }
  const Icono = d.icono === 'alerta' ? AlertTriangle : d.icono === 'reloj' ? Clock : d.icono === 'calendario' ? CalendarDays : null
  return (
    <span
      data-estado={d.estado}
      className={cn(
        'flex flex-col gap-0.5 self-stretch rounded-md px-2 py-1.5 text-xs leading-snug',
        d.estado === 'vencida' ? 'bg-destructive-suave text-destructive-texto' : d.estado === 'hoy' ? 'bg-brand-soft text-brand' : 'bg-muted text-foreground',
      )}
    >
      <span className="font-medium">{d.titulo}</span>
      <span className="flex items-center gap-1">
        {Icono && <Icono aria-hidden className="size-3 shrink-0" />}
        {d.cuando}
      </span>
    </span>
  )
}

/** Lo que necesitan las tarjetas para ofrecer "Mover" (crm-mover-tarjetas, D4 y D5). null = no se mueve. */
interface Mover {
  columnas: EtapaCRM[]
  alMover: (fila: FilaCartera, destino: Destino) => void
}
const ContextoMover = createContext<Mover | null>(null)

function BotonMover({ fila }: { fila: FilaCartera }) {
  const mover = useContext(ContextoMover)
  if (!mover) return null
  const opciones = destinos(fila.etapa, mover.columnas)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Mover a ${fila.nombre}`}
        className="relative z-10 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-texto-suave hover:bg-accent hover:text-foreground md:raton:size-8"
      >
        <ArrowLeftRight aria-hidden className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onCloseAutoFocus={(e) => e.preventDefault()}>
        <DropdownMenuLabel>Pasar a…</DropdownMenuLabel>
        {opciones.map((d) => (
          // La ventana se abre después de que el menú termina de cerrarse: si no, los dos pelean
          // por el foco (revisión 2).
          <DropdownMenuItem key={d} onSelect={() => setTimeout(() => mover.alMover(fila, d), 0)} className={cn(d === 'descartar' && 'text-destructive-texto')}>
            {textoDestino(d)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * La tarjeta es un <div>: el enlace a la ficha va en el nombre y cubre toda la tarjeta
 * (`after:absolute`), y el asa y "Mover" son botones HERMANOS, encima (auditoría 9). Un solo
 * link por tarjeta; su descripción es el próximo paso, así un lector de pantalla oye lo vencido.
 */
function Tarjeta({ fila, ahora, volver, conAsesor, asa, fantasma, sinControles }: { fila: FilaCartera; ahora: Date; volver: string; conAsesor: boolean; asa?: React.ReactNode; fantasma?: boolean; sinControles?: boolean }) {
  const tiempo = tiempoDeLaTarjeta(fila, ahora)
  const asesor = datoAsesor(fila)
  const sub = subtituloDeFila(fila, 'cartera', { conOrigen: false })
  const idPaso = useId()
  return (
    <div
      data-tarjeta={fila.id}
      className={cn(
        'relative flex flex-col gap-2 rounded-xl border border-border bg-card p-3 shadow-sm hover:border-brand/40 hover:shadow-md has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-brand',
        fantasma && 'opacity-40',
      )}
    >
      <span className="flex items-start gap-2.5">
        <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[11px] font-semibold text-brand">
          {iniciales(fila.nombre) || '·'}
        </span>
        <span className="min-w-0 flex-1">
          <Link
            href={hrefDeFila(fila, volver)}
            aria-describedby={idPaso}
            className="block text-sm font-semibold leading-tight text-inherit no-underline outline-none after:absolute after:inset-0 after:rounded-xl after:content-['']"
          >
            {fila.nombre}
          </Link>
          {sub && <span className="mt-0.5 block text-xs leading-snug text-texto-suave">{sub}</span>}
        </span>
        <span className="-mr-1.5 -mt-1.5 flex shrink-0 items-center">
          {!sinControles && asa}
          {!sinControles && <BotonMover fila={fila} />}
        </span>
      </span>
      <span id={idPaso} className="flex flex-col">
        <ProximoDeTarjeta fila={fila} ahora={ahora} />
      </span>
      {fila.etapa === 'solicitud' && fila.llamadas !== null && <LlamadasDeTarjeta fila={fila} llamadas={fila.llamadas} />}
      {/* Video de bienvenida (tasacion-video-bienvenida, D6): el servidor solo la arma en las
          solicitudes abiertas. Gris neutro, como en la Lista: el rojo queda para lo vencido. */}
      {fila.video && (
        <span className="text-xs leading-snug text-texto-suave" data-video-bienvenida={fila.video.estado}>
          {fila.video.texto}
        </span>
      )}
      {/* Se acomoda en dos renglones si no entra: la etiqueta y el asesor nunca se parten (QA a 1280 px). */}
      <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-texto-suave">
        <span>{tiempo ?? ''}</span>
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          {fila.origen && NOMBRE_ORIGEN[fila.origen] && (
            <span className="shrink-0 rounded-full border border-border px-1.5 text-[11px]">{NOMBRE_ORIGEN[fila.origen]}</span>
          )}
          {conAsesor && asesor.tipo === 'nombre' && <span className={cn(asesor.baja && 'text-destructive-texto')}>{asesor.texto}</span>}
          {conAsesor && asesor.tipo === 'sin' && <span className="font-medium text-destructive-texto">Sin asesor</span>}
        </span>
      </span>
    </div>
  )
}

/** En qué llamada va, en la columna Solicitud (crm-en-que-llamada-va D4). */
function LlamadasDeTarjeta({ llamadas }: { fila: FilaCartera; llamadas: EnQueLlamada | 'error' }) {
  if (llamadas === 'error') return <span className="text-xs text-texto-suave" data-llamadas="error">Llamadas: no se pudo cargar</span>
  const t = textoLlamadas(llamadas)
  return (
    <span className="flex items-center gap-2 text-xs text-texto-suave" data-llamadas={t.corto}>
      <PuntosLlamadas llamadas={llamadas} />
      {t.largo}
    </span>
  )
}

function TarjetaArrastrable(p: { fila: FilaCartera; ahora: Date; volver: string; conAsesor: boolean }) {
  const { setNodeRef, setActivatorNodeRef, listeners, isDragging } = useDraggable({ id: p.fila.id, data: { fila: p.fila } })
  const asa = (
    // Solo puntero: con el teclado se usa "Mover" (D4). Un <span> sin los atributos de
    // dnd-kit (role="button", tabIndex): no toma el foco, así `aria-hidden` no esconde un
    // elemento enfocado (advertencia del QA en la vista previa).
    <span
      ref={setActivatorNodeRef}
      {...listeners}
      aria-hidden
      data-asa
      className="relative z-10 hidden size-8 cursor-grab touch-none items-center justify-center rounded-md text-texto-suave hover:bg-accent active:cursor-grabbing md:inline-flex"
    >
      <GripVertical className="size-4" />
    </span>
  )
  return (
    <div ref={setNodeRef}>
      <Tarjeta {...p} fantasma={isDragging} asa={asa} />
    </div>
  )
}

export function TarjetaProceso(p: { fila: FilaCartera; ahora: Date; volver: string; conAsesor: boolean; arrastrable?: boolean }) {
  const mover = useContext(ContextoMover)
  if (p.arrastrable && mover) return <TarjetaArrastrable fila={p.fila} ahora={p.ahora} volver={p.volver} conAsesor={p.conAsesor} />
  return <Tarjeta fila={p.fila} ahora={p.ahora} volver={p.volver} conAsesor={p.conAsesor} />
}

// ── Una columna ──────────────────────────────────────────────────────────────────────────

function Columna({
  col,
  ahora,
  volver,
  conAsesor,
  idTitulo,
  ancha,
  refSoltar,
  resaltada,
}: {
  col: ColumnaTablero
  ahora: Date
  volver: string
  conAsesor: boolean
  idTitulo: string
  ancha?: boolean
  refSoltar?: (el: HTMLElement | null) => void
  resaltada?: boolean
}) {
  const [cuantas, setCuantas] = useState(TARJETAS_POR_VEZ)
  const [cuantosTrabados, setCuantosTrabados] = useState(0)
  const faltan = col.tarjetas.length - cuantas
  const faltanTrabados = col.trabados.length - cuantosTrabados
  return (
    <section
      ref={refSoltar}
      aria-labelledby={idTitulo}
      className={cn('flex min-w-0 flex-col gap-2 rounded-xl', ancha ? 'w-full' : 'w-[268px] shrink-0', resaltada && 'bg-brand-soft/40 outline-2 outline-dashed outline-brand/50')}
      data-columna={col.etapa}
    >
      <h2 id={idTitulo} className="flex items-center gap-2 px-1 text-sm font-semibold">
        {NOMBRE_ETAPA[col.etapa]}
        <span className="rounded-full bg-muted px-2 text-xs font-normal text-texto-suave">{miles(col.total)}</span>
      </h2>
      <span aria-hidden className={cn('h-[3px] rounded-full', colorDeEtapa(col.etapa))} />
      {col.tarjetas.length === 0 && col.trabados.length === 0 && <p className="px-1 text-xs text-texto-suave">Nada en esta etapa.</p>}
      <ul className="flex flex-col gap-2">
        {col.tarjetas.slice(0, cuantas).map((f) => (
          <li key={f.id}>
            <TarjetaProceso fila={f} ahora={ahora} volver={volver} conAsesor={conAsesor} arrastrable={!ancha} />
          </li>
        ))}
      </ul>
      {faltan > 0 && (
        <button type="button" onClick={() => setCuantas((c) => c + TARJETAS_POR_VEZ)} className={cn('rounded-lg border border-border bg-card text-[13px] font-medium hover:bg-accent', TOCABLE)}>
          Ver {miles(Math.min(faltan, TARJETAS_POR_VEZ))} más
          {faltan > TARJETAS_POR_VEZ && <span className="font-normal text-texto-suave"> · quedan {miles(faltan)}</span>}
        </button>
      )}
      {col.trabados.length > 0 && (
        <>
          {cuantosTrabados > 0 && (
            <ul className="flex flex-col gap-2 opacity-80">
              {col.trabados.slice(0, cuantosTrabados).map((f) => (
                <li key={f.id}>
                  <TarjetaProceso fila={f} ahora={ahora} volver={volver} conAsesor={conAsesor} arrastrable={!ancha} />
                </li>
              ))}
            </ul>
          )}
          {faltanTrabados > 0 ? (
            <button
              type="button"
              aria-expanded={cuantosTrabados > 0}
              onClick={() => setCuantosTrabados((c) => c + TARJETAS_POR_VEZ)}
              className={cn('flex items-center justify-between rounded-xl border border-dashed border-border px-3 text-xs text-texto-suave hover:bg-accent', TOCABLE)}
            >
              <span>{cuantosTrabados === 0 ? 'Trabados +30 días' : 'Ver más trabados'}</span>
              <span className="font-semibold">{miles(faltanTrabados)} ▸</span>
            </button>
          ) : (
            <button type="button" aria-expanded onClick={() => setCuantosTrabados(0)} className={cn('rounded-xl border border-dashed border-border px-3 text-xs text-texto-suave hover:bg-accent', TOCABLE)}>
              Plegar los trabados
            </button>
          )}
        </>
      )}
    </section>
  )
}

/** Una columna que recibe tarjetas al arrastrar (solo computadora). */
function ColumnaSoltable(p: { col: ColumnaTablero; ahora: Date; volver: string; conAsesor: boolean; idTitulo: string }) {
  const { setNodeRef, isOver } = useDroppable({ id: p.col.etapa })
  return <Columna {...p} refSoltar={setNodeRef} resaltada={isOver} />
}

function ZonaDescartar() {
  const { setNodeRef, isOver } = useDroppable({ id: 'descartar' })
  return (
    <div
      ref={setNodeRef}
      className={cn(
        'fixed bottom-4 left-1/2 z-50 flex w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-destructive/50 bg-card px-4 py-3 text-sm font-medium text-destructive-texto shadow-lg',
        isOver && 'bg-destructive-suave',
      )}
      data-descartar
    >
      <Trash2 aria-hidden className="size-4" /> Soltar acá para descartar
    </div>
  )
}

const ANUNCIOS = {
  onDragStart: () => 'Se levantó la tarjeta.',
  onDragOver: ({ over }: { over: { id: string | number } | null }) => (over ? `Sobre ${String(over.id) === 'descartar' ? 'Descartar' : NOMBRE_ETAPA[over.id as EtapaCRM] ?? over.id}.` : 'Fuera de las columnas.'),
  onDragEnd: ({ over }: { over: { id: string | number } | null }) => (over ? 'Se soltó la tarjeta.' : 'La tarjeta volvió a su lugar.'),
  onDragCancel: () => 'La tarjeta volvió a su lugar.',
}

// ── El tablero ───────────────────────────────────────────────────────────────────────────

export function TableroCartera({
  filas,
  etapas,
  vista,
  orden,
  fuera,
  ahora,
  volver,
  conAsesor,
  claveDatos,
  claveFiltros,
  alVerEnLista,
  mover,
}: {
  /** Ya filtradas (sin la etapa). */
  filas: FilaCartera[]
  etapas: EtapaCRM[]
  vista: Vista
  orden: FiltrosCartera['orden']
  fuera: { etapa: EtapaCRM; total: number }[]
  ahora: Date
  volver: string
  conAsesor: boolean
  /** Cambia con datos nuevos o filtros: recalcula el tablero (no en cada render). */
  claveDatos: string
  /** Cambia solo con los filtros: reinicia la paginación de cada columna. El refresco de los
   *  datos (cada 5 min) NO la reinicia: plegaría lo que la persona desplegó (revisión 5). */
  claveFiltros: string
  alVerEnLista: (etapa: FiltrosCartera['etapa']) => void
  /** crm-mover-tarjetas (D5): quién mueve; sin esto el tablero es solo para mirar. */
  mover?: { rol: string; alMovido: () => void } | null
}) {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `claveDatos` resume filas, etapas, vista y orden
  const columnas = useMemo(() => armarTablero(filas, etapas, vista, orden, ahora), [claveDatos])
  const [elegida, setElegida] = useState<EtapaCRM | null>(null)
  const [moviendo, setMoviendo] = useState<{ fila: FilaCartera; destino: Destino } | null>(null)
  const [arrastrando, setArrastrando] = useState<FilaCartera | null>(null)
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  const movil = columnas.find((c) => c.etapa === elegida) ?? columnas[0]
  const contexto = useMemo<Mover | null>(
    () => (mover ? { columnas: etapas, alMover: (fila, destino) => setMoviendo({ fila, destino }) } : null),
    [mover, etapas],
  )
  const alSoltar = (e: DragEndEvent) => {
    setArrastrando(null)
    const fila = e.active.data.current?.fila as FilaCartera | undefined
    const destino = e.over?.id as Destino | undefined
    if (!fila || !destino || destino === fila.etapa) return
    setMoviendo({ fila, destino })
  }
  const escritorio = (
    <div className="flex min-w-max items-start gap-3.5">
      {columnas.map((c) =>
        mover ? (
          <ColumnaSoltable key={`${claveFiltros}|${c.etapa}`} col={c} ahora={ahora} volver={volver} conAsesor={conAsesor} idTitulo={`col-${c.etapa}`} />
        ) : (
          <Columna key={`${claveFiltros}|${c.etapa}`} col={c} ahora={ahora} volver={volver} conAsesor={conAsesor} idTitulo={`col-${c.etapa}`} />
        ),
      )}
    </div>
  )
  return (
    <ContextoMover.Provider value={contexto}>
    <div className="flex flex-col gap-3" data-tablero>
      {/* Celular: una etapa por vez. */}
      <div className="flex flex-col gap-3 md:hidden">
        <div role="group" aria-label="Etapas" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {columnas.map((c) => (
            <button
              key={c.etapa}
              type="button"
              aria-pressed={c.etapa === movil?.etapa}
              onClick={() => setElegida(c.etapa)}
              className={cn(
                'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-[13px] font-medium',
                c.etapa === movil?.etapa && 'border-foreground bg-foreground text-background',
              )}
            >
              {NOMBRE_ETAPA[c.etapa]} <span className="font-semibold">{miles(c.total)}</span>
            </button>
          ))}
        </div>
        {movil && <Columna key={`${claveFiltros}|${movil.etapa}`} col={movil} ahora={ahora} volver={volver} conAsesor={conAsesor} idTitulo={`col-m-${movil.etapa}`} ancha />}
      </div>
      {/* Computadora: todas las columnas, con scroll horizontal recorrible con el teclado. */}
      <div role="region" aria-label="Tablero de procesos por etapa" tabIndex={0} className="hidden overflow-x-auto pb-2 outline-none focus-visible:outline-2 focus-visible:outline-brand md:block">
        {mover ? (
          <DndContext
            sensors={sensores}
            accessibility={{ announcements: ANUNCIOS, screenReaderInstructions: { draggable: 'Para mover una tarjeta con el teclado, usá el botón Mover.' } }}
            onDragStart={(e) => setArrastrando((e.active.data.current?.fila as FilaCartera) ?? null)}
            onDragCancel={() => setArrastrando(null)}
            onDragEnd={alSoltar}
          >
            {escritorio}
            {arrastrando && <ZonaDescartar />}
            <DragOverlay>{arrastrando ? <div aria-hidden inert className="w-[268px] rotate-[-2deg] shadow-xl"><Tarjeta fila={arrastrando} ahora={ahora} volver={volver} conAsesor={conAsesor} sinControles /></div> : null}</DragOverlay>
          </DndContext>
        ) : (
          escritorio
        )}
      </div>
      {fuera.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-texto-suave" data-fuera>
          En la Lista:
          {fuera.map((x, i) => (
            <span key={x.etapa} className="inline-flex items-center gap-2">
              {i > 0 && <span aria-hidden>·</span>}
              <button type="button" onClick={() => alVerEnLista(x.etapa)} className={cn('inline-flex items-center font-medium text-brand hover:underline', TOCABLE)}>
                {NOMBRE_ETAPA[x.etapa]} {miles(x.total)}
              </button>
            </span>
          ))}
        </p>
      )}
      {moviendo && mover && (
        <MoverTarjeta fila={moviendo.fila} destino={moviendo.destino} rol={mover.rol} alCerrar={() => setMoviendo(null)} alHecho={mover.alMovido} />
      )}
    </div>
    </ContextoMover.Provider>
  )
}
