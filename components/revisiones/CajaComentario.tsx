'use client'
// Caja de comentario con autoguardado (change revision-flujo-whatsapp). Se guarda 800 ms después de
// dejar de escribir y al salir del campo. A diferencia de la nota del CRM, acá los guardados van
// DE A UNO, y cada texto lleva una versión que siempre crece: la base solo acepta una versión igual o
// más nueva que la que tiene, así un guardado viejo que llega tarde (por ejemplo, cruzado con el de
// cierre de pestaña) no pisa el último. Al cerrar o salir de la página, lo pendiente se manda con
// `keepalive`. Si un guardado falla por la red o el servidor, se reintenta solo, cada vez más
// espaciado y con un tope; si la base tiene una versión más nueva, la caja lo dice.
import { useEffect, useRef, useState } from 'react'
import { Check, Loader2, MessageSquare } from 'lucide-react'
import { Textarea } from '@/components/ui/textarea'
import type { ComentarioDeOtro } from '@/lib/revisiones/comentarios'

export type EstadoGuardado = '' | 'guardando' | 'guardado' | 'error' | 'conflicto'
/** ok: guardado. conflicto: la base ya tiene una versión más nueva (otro dispositivo).
 *  reintentar: falló la red o el servidor. fallo: el servidor lo rechazó (sesión, permiso). */
export type Resultado = 'ok' | 'conflicto' | 'reintentar' | 'fallo'
export type GuardarEnServidor = (texto: string, version: number, opciones?: { keepalive?: boolean }) => Promise<Resultado>
const MAX_REINTENTOS = 6

// Reloj de versiones de esta pestaña: hora en ms, y nunca repite ni retrocede. Arranca por encima
// de la versión que ya está en la base, aunque el reloj de otro dispositivo vaya adelantado.
let reloj = 0
function adelantarReloj(minimo: number): void { reloj = Math.max(reloj, minimo) }
function nuevaVersion(): number {
  reloj = Math.max(Date.now(), reloj + 1)
  return reloj
}
// Lo último escrito en cada caja mientras la pestaña sigue abierta. Al volver con "Atrás", Next
// muestra la página que tenía en memoria, con el texto de antes: esto evita mostrar (y guardar
// encima) un texto viejo. Gana lo de la base si su versión es más nueva. La clave lleva el id de
// quien escribe: si en la misma pestaña entra otra persona, no ve lo de la anterior.
const recuerdo = new Map<string, { texto: string; version: number }>()
/** Solo para pruebas: cada prueba arranca como una pestaña nueva. */
export function olvidarRecuerdo(): void { recuerdo.clear() }

interface Opciones { espera?: number; clave?: string; versionInicial?: number }

export function useAutoguardado(guardarEnServidor: GuardarEnServidor, inicial: string, opciones: Opciones = {}) {
  const { espera = 800, clave, versionInicial = 0 } = opciones
  const local = clave ? recuerdo.get(clave) : undefined
  const arranque = local && local.version > versionInicial ? local : { texto: inicial, version: versionInicial }
  adelantarReloj(Math.max(versionInicial, local?.version ?? 0))
  const [texto, setTexto] = useState(arranque.texto)
  const [estado, setEstado] = useState<EstadoGuardado>('')
  const guardado = useRef(inicial) // lo que la base ya confirmó
  const ultimo = useRef(arranque) // lo que hay en la caja ahora, con su versión
  const enVuelo = useRef<number | null>(null) // versión que se está mandando
  const despedido = useRef(0) // versión que ya salió con keepalive
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const reintento = useRef<ReturnType<typeof setTimeout> | null>(null)
  const fallos = useRef(0)
  const desmontado = useRef(false)
  const servidor = useRef(guardarEnServidor)
  // La función de guardar se renueva en cada render; el ref la deja al alcance de los listeners.
  useEffect(() => { servidor.current = guardarEnServidor })

  async function bombear(): Promise<void> {
    if (enVuelo.current !== null) return // al terminar, este mismo bucle manda lo último
    if (reintento.current) { clearTimeout(reintento.current); reintento.current = null }
    const u = ultimo.current
    if (u.texto === guardado.current) return
    enVuelo.current = u.version
    setEstado('guardando')
    const r: Resultado = await servidor.current(u.texto, u.version).catch(() => 'reintentar' as const)
    enVuelo.current = null
    if (r === 'conflicto') { setEstado('conflicto'); return }
    if (r !== 'ok') {
      setEstado('error')
      // Solo se reintenta si falló la red o el servidor: 2 s, 4 s, 8 s… hasta 30 s, con tope. Si la
      // caja ya no está en pantalla, un solo intento más: nadie más va a guardar ese texto.
      const tope = desmontado.current ? 1 : MAX_REINTENTOS
      if (r === 'reintentar' && fallos.current < tope) {
        const ms = Math.min(30_000, 2_000 * 2 ** fallos.current)
        fallos.current += 1
        reintento.current = setTimeout(() => { reintento.current = null; void bombear() }, ms)
      }
      return
    }
    fallos.current = 0
    guardado.current = u.texto
    // Si se siguió escribiendo (o se volvió atrás) mientras viajaba, se manda lo de ahora.
    if (ultimo.current.version !== u.version) await bombear()
    else setEstado('guardado')
  }
  function cambiar(t: string) {
    setTexto(t)
    ultimo.current = { texto: t, version: nuevaVersion() }
    if (clave) recuerdo.set(clave, ultimo.current)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void bombear(), espera)
  }
  function salir() {
    if (timer.current) clearTimeout(timer.current)
    void bombear()
  }
  useEffect(() => {
    desmontado.current = false // en desarrollo (StrictMode) el efecto se monta dos veces
    // Si se volvió a la página con un texto que la base quizá no tiene, se guarda de nuevo.
    if (ultimo.current.texto !== guardado.current) void bombear()
    // Cierre de pestaña, recarga o navegación: lo que no llegó a guardarse sale con keepalive, una
    // sola vez por versión (al ocultar la pestaña y al cerrarla llegan dos avisos seguidos).
    // Si hay uno en viaje con el mismo texto igual se manda: al cerrar, el navegador puede cortar el
    // envío común, y repetir la misma versión no pisa nada (es el mismo texto).
    const despedida = () => {
      const u = ultimo.current
      if (u.texto === guardado.current || u.version === despedido.current) return
      despedido.current = u.version
      void servidor.current(u.texto, u.version, { keepalive: true }).catch(() => false)
    }
    const alOcultar = () => { if (document.visibilityState === 'hidden') despedida() }
    const avisar = (e: BeforeUnloadEvent) => { if (ultimo.current.texto !== guardado.current) e.preventDefault() }
    window.addEventListener('pagehide', despedida)
    document.addEventListener('visibilitychange', alOcultar)
    window.addEventListener('beforeunload', avisar)
    return () => {
      desmontado.current = true
      if (timer.current) clearTimeout(timer.current)
      if (reintento.current) clearTimeout(reintento.current)
      window.removeEventListener('pagehide', despedida)
      document.removeEventListener('visibilitychange', alOcultar)
      window.removeEventListener('beforeunload', avisar)
      despedida()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se registra una vez; todo lo que lee está en refs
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
  /** Versión del comentario guardado (0 si no hay). */
  version?: number
  /** Id de quien escribe: separa lo que recuerda la pestaña por persona. */
  yo: string
  otros?: ComentarioDeOtro[]
  max: number
  etiqueta?: string
  ayuda?: string
  grande?: boolean
  /** Adónde se guarda. Sin esto, la ruta con sesión; el enlace privado pasa la suya. */
  destino?: string
}

export function CajaComentario({ revision, item, inicial, version = 0, yo, otros = [], max, etiqueta = 'Tu comentario sobre esta parte', ayuda, grande, destino }: Props) {
  const c = useAutoguardado(async (texto, v, opciones) => {
    const r = await fetch(destino ?? `/api/revisiones/${revision}/comentarios`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item, texto, version: v }), keepalive: opciones?.keepalive,
    })
    if (r.status >= 500) return 'reintentar'
    if (!r.ok) return 'fallo'
    const b = (await r.json().catch(() => null)) as { aplicado?: boolean } | null
    return b?.aplicado === false ? 'conflicto' : 'ok'
  }, inicial, { clave: `${yo}:${revision}:${item}`, versionInicial: version })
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
          {c.estado === 'conflicto' && <span className="text-destructive">Hay una versión más nueva de este comentario. Recargá la página para verla.</span>}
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
