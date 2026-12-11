// Maqueta de un chat de WhatsApp para la revisión del flujo. Solo dibuja: los colores imitan
// WhatsApp a propósito (por eso van fijos y no con los tokens del tema).
import { Play, List, ExternalLink, Mic } from 'lucide-react'
import { segmentos } from '@/lib/revisiones/texto'
import type { Boton, Mensaje } from '@/lib/revisiones/flujo-whatsapp-tasaciones'

function Texto({ texto }: { texto: string }) {
  return (
    <>
      {segmentos(texto).map((s, i) =>
        s.negrita ? <strong key={i}>{s.texto}</strong>
          : s.resaltado ? <mark key={i} className="rounded-sm bg-amber-200/80 px-0.5 text-inherit">{s.texto}</mark>
            : <span key={i}>{s.texto}</span>,
      )}
    </>
  )
}

function Botones({ botones, tocado }: { botones: Boton[]; tocado?: string }) {
  return (
    <div className="mt-1 grid gap-1">
      {botones.map((b) => (
        <div
          key={b.texto}
          className={`flex items-center justify-center gap-1.5 rounded-lg bg-white py-2 text-[13px] font-medium text-[#027eb5] shadow-sm ${tocado === b.texto ? 'ring-2 ring-[#25d366]' : ''}`}
        >
          {b.tipo === 'enlace' && <ExternalLink aria-hidden className="size-3.5" />}
          {b.tipo === 'lista' && <List aria-hidden className="size-3.5" />}
          {b.texto}
        </div>
      ))}
    </div>
  )
}

export function TelefonoWhatsapp({ chat }: { chat: Mensaje[] }) {
  return (
    <div className="mx-auto w-full max-w-[360px] overflow-hidden rounded-[22px] border border-black/10 bg-[#efeae2] text-[14px] leading-snug text-[#111b21] shadow-md">
      <div className="flex items-center gap-2 bg-[#075e54] px-3 py-2.5 text-white">
        <div className="grid size-8 place-items-center rounded-full bg-white/20 text-xs font-semibold">DF</div>
        <div>
          <div className="text-[13px] font-semibold">Diego Ferreyra Inmobiliaria</div>
          <div className="text-[11px] opacity-80">Cuenta de empresa</div>
        </div>
      </div>
      <div className="flex flex-col gap-1.5 p-3">
        {chat.map((m, i) => {
          if (m.tipo === 'aviso') {
            return <div key={i} className="mx-auto rounded-md bg-[#fff5c4] px-2 py-0.5 text-center text-[11.5px] text-[#54656f]">{m.texto}</div>
          }
          if (m.tipo === 'lista') {
            return (
              <div key={i} className="overflow-hidden rounded-lg bg-white shadow-sm">
                <div className="border-b px-3 py-2 text-[12.5px] font-semibold">{m.titulo}</div>
                {m.opciones.map((o, j) => (
                  <div key={o} className={`flex items-center justify-between px-3 py-1.5 text-[13px] ${j === m.elegida ? 'bg-[#e7f8ee]' : ''}`}>
                    {o}<span className={`size-3.5 rounded-full border-2 ${j === m.elegida ? 'border-[#25d366] bg-[#25d366]' : 'border-[#8696a0]'}`} />
                  </div>
                ))}
              </div>
            )
          }
          if (m.tipo === 'persona') {
            return (
              <div key={i} className="ml-auto max-w-[85%] whitespace-pre-line rounded-lg rounded-tr-none bg-[#d9fdd3] px-2.5 py-1.5 shadow-sm">
                {m.texto.startsWith('Audio') ? <span className="inline-flex items-center gap-1"><Mic aria-hidden className="size-3.5" />{m.texto}</span> : <Texto texto={m.texto} />}
                {m.hora && <span className="float-right ml-2 mt-1 text-[10.5px] text-[#667781]">{m.hora}</span>}
              </div>
            )
          }
          return (
            <div key={i} className="max-w-[88%]">
              <div className="whitespace-pre-line rounded-lg rounded-tl-none bg-white px-2.5 py-1.5 shadow-sm">
                {m.imagen && (
                  <div className="relative -mx-1 -mt-0.5 mb-1.5 grid aspect-video place-items-center rounded-md bg-gradient-to-br from-[#1f3b4d] to-[#0b141a] text-white">
                    <span className="absolute left-2 top-2 rounded-full bg-black/40 px-2 py-0.5 text-[10.5px]">Imagen del video</span>
                    <Play aria-hidden className="size-9 rounded-full bg-white/25 p-2" />
                    <span className="absolute bottom-2 left-2 text-[11.5px] font-medium">{m.imagen}</span>
                  </div>
                )}
                <Texto texto={m.texto} />
                {m.hora && <span className="float-right ml-2 mt-1 text-[10.5px] text-[#667781]">{m.hora}</span>}
              </div>
              {m.botones && <Botones botones={m.botones} tocado={m.tocado} />}
            </div>
          )
        })}
      </div>
    </div>
  )
}
