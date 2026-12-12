// La revisión del flujo de WhatsApp para tasaciones: la propuesta con una caja de comentario por
// cada parte y un comentario general al final. Compone; no calcula (todo viene de lib/revisiones).
import type { ReactNode } from 'react'
import { CajaComentario } from './CajaComentario'
import { TelefonoWhatsapp } from './TelefonoWhatsapp'
import { MAX_GENERAL, MAX_POR_ITEM, type Comentarios } from '@/lib/revisiones/comentarios'
import {
  CAMBIOS, DECIDIDO, ESCENARIOS, PASOS, PLANTILLAS, PLANTILLAS_QUITADAS, POR_CONFIRMAR, RECORRIDO, REGLAS, REVISION,
  SEGUIMIENTOS, SITUACIONES, VERSION,
} from '@/lib/revisiones/flujo-whatsapp-tasaciones'

const SECCIONES = [
  ['cambios', 'Qué cambió'], ['conversacion', 'La conversación'], ['escenarios', 'Escenarios'], ['seguimientos', 'Seguimientos'],
  ['plantillas', 'Plantillas y respaldo'], ['situaciones', 'Según la situación'], ['reglas', 'Reglas'],
  ['decidido', 'Lo decidido'], ['pendientes', 'Dudas'], ['general', 'Comentario general'],
] as const

function Seccion({ id, titulo, intro, children }: { id: string; titulo: string; intro?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 border-t pt-8">
      <h2 className="text-xl font-bold">{titulo}</h2>
      {intro && <p className="mt-1 max-w-3xl text-sm text-texto-suave">{intro}</p>}
      <div className="mt-5">{children}</div>
    </section>
  )
}

interface Props {
  comentarios: Comentarios
  yo: string
  /** Enlace privado: adónde guardan las cajas y a nombre de quién (se muestra arriba). */
  enlace?: { destino: string; comoQuien: string }
}

export function RevisionFlujoWhatsapp({ comentarios, yo, enlace }: Props) {
  const caja = (item: string, extra?: { etiqueta?: string; ayuda?: string; grande?: boolean }) => (
    <CajaComentario revision={REVISION} item={item} yo={yo} inicial={comentarios.mios[item] ?? ''} version={comentarios.versiones[item] ?? 0} otros={comentarios.otros[item]}
      max={item === 'general' ? MAX_GENERAL : MAX_POR_ITEM} destino={enlace?.destino} {...extra} />
  )
  return (
    <div className="mx-auto max-w-5xl space-y-10 px-4 py-8">
      <header>
        <p className="text-xs font-medium uppercase tracking-wide text-texto-suave">Propuesta para revisar · Versión {VERSION.numero}, {VERSION.fecha}</p>
        <h1 className="mt-1 text-2xl font-bold">Flujo de WhatsApp para tasaciones</h1>
        <p className="mt-2 max-w-3xl text-sm text-texto-suave">
          Cuando Paula no está, el asistente hace por WhatsApp lo mismo que el guion de su llamada: escucha, aporta valor según la situación y anota cuándo le gustaría la visita a la persona y la dirección. No nombra días ni horarios ni confirma visitas: Paula llama y confirma con la agenda de Diego. Sale desde el WhatsApp de la plataforma, el mismo que hoy manda el video de bienvenida.
        </p>
        <p className="mt-2 max-w-3xl rounded-lg bg-brand-soft/50 px-3 py-2 text-sm">
          Esta versión incorpora tus comentarios. Lo que escribiste en la versión 1 sigue en cada caja: podés dejarlo, cambiarlo o borrarlo. Lo que escribís se guarda solo, y antes del comentario general están las dudas que quedan. Los ejemplos usan datos de muestra (Laura, propiedad en Belgrano).
          {enlace && <> Tus comentarios quedan guardados a nombre de <b>{enlace.comoQuien}</b>.</>}
        </p>
        <ol className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {RECORRIDO.map((p) => (
            <li key={p.n} className="flex items-start gap-2 rounded-lg border bg-card p-2 text-sm">
              <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${p.quien === 'persona' ? 'bg-[#d9fdd3]' : p.quien === 'paula' ? 'bg-amber-300' : 'bg-muted'}`}>{p.n}</span>
              <span><b className="block leading-tight">{p.titulo}</b><span className="text-xs text-texto-suave">{p.detalle}</span></span>
            </li>
          ))}
        </ol>
        <nav aria-label="Secciones" className="mt-5 flex flex-wrap gap-2 text-sm">
          {SECCIONES.map(([id, t]) => <a key={id} href={`#${id}`} className="rounded-full border px-3 py-1 hover:bg-muted">{t}</a>)}
        </nav>
      </header>

      <Seccion id="cambios" titulo="Qué cambió con tus comentarios" intro="Lo principal de la versión 2. Tocá cada cambio para ir a la parte de la página donde se ve.">
        <ol className="grid gap-3 sm:grid-cols-2">
          {CAMBIOS.map((c, i) => (
            <li key={c.titulo}>
              <a href={`#${c.seccion}`} className="flex h-full gap-3 rounded-lg border bg-card p-3 hover:bg-muted">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold">{i + 1}</span>
                <span><b className="block text-sm leading-tight">{c.titulo}</b><span className="mt-1 block text-sm text-texto-suave">{c.detalle}</span></span>
              </a>
            </li>
          ))}
        </ol>
      </Seccion>

      <Seccion id="conversacion" titulo="La conversación, paso a paso" intro="Viernes 11 de diciembre, 18:20 h. Laura pide una tasación desde el anuncio. Paula ya terminó su horario, así que se activa el flujo automático.">
        <div className="space-y-10">
          {PASOS.map((p) => (
            <article key={p.id} className="grid gap-5 md:grid-cols-[1fr_360px]">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-brand">{p.etapa}</p>
                <h3 className="mt-1 text-lg font-semibold">{p.titulo}</h3>
                <p className="mt-2 text-sm">{p.descripcion}</p>
                <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-sm"><b>Por qué así: </b>{p.porque}</p>
                {caja(p.id)}
              </div>
              <TelefonoWhatsapp chat={p.chat} />
            </article>
          ))}
        </div>
      </Seccion>

      <Seccion id="escenarios" titulo="Qué pasa en cada escenario" intro="La conversación de arriba es el camino ideal. Estos son los otros caminos que toma una persona real, y cómo responde el sistema en cada uno.">
        <div className="grid gap-8 md:grid-cols-2">
          {ESCENARIOS.map((x, i) => (
            <article key={x.id} className="flex flex-col">
              <h3 className="text-base font-semibold">{i + 1}. {x.titulo}</h3>
              <p className="mb-3 mt-1 text-sm text-texto-suave">{x.descripcion}</p>
              <TelefonoWhatsapp chat={x.chat} />
              {caja(x.id)}
            </article>
          ))}
        </div>
      </Seccion>

      <Seccion id="seguimientos" titulo="Qué seguimiento sale y cuándo" intro="Menos mensajes y menos videos que en la versión 1: el video va solo en la bienvenida y a las 24 h. Las 24 horas se cuentan desde que empieza el turno de Paula siguiente a la solicitud. Los mensajes nunca salen entre las 21 y las 9 h, y cada uno queda registrado en el CRM para medir cuál funciona.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead><tr className="border-b text-texto-suave"><th className="py-2 pr-3">Cuándo</th><th className="py-2 pr-3">Si pasa esto</th><th className="py-2">Qué mensaje sale</th></tr></thead>
            <tbody>
              {SEGUIMIENTOS.map((s, i) => (
                <tr key={i} className="border-b align-top"><td className="py-2 pr-3 font-medium">{s.momento}</td><td className="py-2 pr-3">{s.condicion}</td><td className="py-2">{s.mensaje}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        {caja('seguimientos')}
      </Seccion>

      <Seccion id="plantillas" titulo="Plantillas de marketing y su respaldo de utilidad" intro="WhatsApp limita cuántos mensajes de marketing recibe cada persona por día. Si el de marketing no llega, el sistema manda solo la versión de utilidad: la misma imagen, los mismos botones y casi las mismas palabras. Cambia la frase de venta, marcada en amarillo, porque palabras como ahorrar, gratis o sin compromiso hacen que Meta la pase a marketing. A veces el respaldo agrega la fecha de la solicitud.">
        <div className="space-y-10">
          {PLANTILLAS.map((t) => (
            <article key={t.id}>
              <h3 className="text-base font-semibold">{t.titulo}</h3>
              <p className="mt-1 text-sm text-texto-suave">{t.cuando}</p>
              <div className="mt-3 grid gap-5 md:grid-cols-2">
                {([['Marketing (principal)', t.marketing], ['Utilidad (respaldo)', t.utilidad]] as const).map(([rotulo, texto]) => (
                  <div key={rotulo}>
                    <span className="mb-2 inline-block rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">{rotulo}</span>
                    <TelefonoWhatsapp chat={[{ tipo: 'asistente', imagen: t.imagen, texto, botones: t.botones }]} />
                  </div>
                ))}
              </div>
              {caja(t.id)}
            </article>
          ))}
          {PLANTILLAS_QUITADAS.map((t) => (
            <article key={t.id} className="rounded-lg border border-dashed p-4">
              <span className="mb-2 inline-block rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">Se quitó en la versión 2</span>
              <h3 className="text-base font-semibold line-through">{t.titulo}</h3>
              <p className="mt-1 text-sm">{t.porque}</p>
              {caja(t.id)}
            </article>
          ))}
        </div>
      </Seccion>

      <Seccion id="situaciones" titulo="Qué responde según la situación del propietario" intro="Es el banco de caminos alternativos del guion de Paula, en versión corta para WhatsApp. Si la persona escribe o manda un audio en vez de tocar una opción, el asistente entiende el mensaje y elige el camino que corresponde.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead><tr className="border-b text-texto-suave"><th className="py-2 pr-3">Opción que toca</th><th className="py-2 pr-3">Situación del guion</th><th className="py-2">Qué le responde el asistente</th></tr></thead>
            <tbody>{SITUACIONES.map(([o, s, q]) => <tr key={s} className="border-b align-top"><td className="py-2 pr-3 font-medium">{o}</td><td className="py-2 pr-3">Situación {s}</td><td className="py-2">{q}</td></tr>)}</tbody>
          </table>
        </div>
        {caja('situaciones')}
      </Seccion>

      <Seccion id="reglas" titulo="Reglas del sistema">
        <div className="grid gap-3 sm:grid-cols-2">
          {REGLAS.map(([t, d]) => <div key={t} className="rounded-lg border bg-card p-3"><h3 className="text-sm font-semibold">{t}</h3><p className="mt-1 text-sm text-texto-suave">{d}</p></div>)}
        </div>
        {caja('reglas')}
      </Seccion>

      <Seccion id="decidido" titulo="Lo que ya decidimos">
        <ol className="list-decimal space-y-1 pl-5 text-sm">{DECIDIDO.map((d) => <li key={d}>{d}</li>)}</ol>
        <p className="mt-3 text-sm text-texto-suave">En la versión 1, acá preguntábamos si los textos te sonaban bien y si ofrecíamos sábados. Tu respuesta quedó en esta caja; las dudas nuevas están en la sección siguiente.</p>
        {caja('decidido', { etiqueta: 'Tu respuesta o comentario' })}
      </Seccion>

      <Seccion id="pendientes" titulo="Lo que queda por confirmar" intro="Cinco dudas que salieron de tus comentarios. Con tus respuestas cerramos la propuesta.">
        <ol className="list-decimal space-y-2 pl-5 text-sm">{POR_CONFIRMAR.map((d) => <li key={d}>{d}</li>)}</ol>
        {caja('pendientes', { etiqueta: 'Tus respuestas', ayuda: 'Podés responder con el número de cada duda, por ejemplo: 1. Con el enlace.' })}
      </Seccion>

      <Seccion id="general" titulo="Comentario general" intro="Tu opinión sobre todo el proceso, lo más detallada que puedas. Nos ayuda a mejorarlo antes de ponerlo en marcha.">
        {caja('general', {
          etiqueta: 'Tu comentario general',
          ayuda: 'Algunas ideas: ¿qué cambiarías del tono? ¿Falta algún caso que te pasa seguido con los propietarios? ¿Hay algo que el asistente nunca debería decir? ¿Qué te gustaría medir?',
          grande: true,
        })}
      </Seccion>
    </div>
  )
}
