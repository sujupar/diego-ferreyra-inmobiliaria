/**
 * Render de la revisión del flujo de WhatsApp (revision-flujo-whatsapp): estructura y textos.
 *   npx tsx scripts/revision-flujo.probe.tsx [salida.html]
 */
import React from 'react'
import { writeFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { RevisionFlujoWhatsapp } from '@/components/revisiones/RevisionFlujoWhatsapp'
import { ESCENARIOS, ITEMS_COMENTABLES, PASOS, PLANTILLAS } from '@/lib/revisiones/flujo-whatsapp-tasaciones'

function ok(x: unknown, m: string) { if (!x) throw new Error(`¡ALERTA! ${m}`); console.log(`✓ ${m}`) }

const html = renderToStaticMarkup(
  <RevisionFlujoWhatsapp comentarios={{ mios: { 'paso-1': 'Mi comentario de prueba' }, versiones: { 'paso-1': 1 }, otros: { general: [{ autor: 'Diego Ferreyra', texto: 'Comentario de Diego', actualizado_en: '2026-12-11T15:00:00Z' }] } }} yo="prueba" />,
)
const cajas = html.match(/data-comentario="/g)?.length ?? 0
ok(cajas === ITEMS_COMENTABLES.length, `una caja por ítem comentable (${cajas})`)
ok(html.includes('id="general"'), 'existe la sección de comentario general')
ok(html.includes('Mi comentario de prueba'), 'lo mío aparece en su caja')
ok(html.includes('Comentario de Diego'), 'lo de otros aparece debajo')
const alCliente = [
  ...PLANTILLAS.flatMap((t) => [t.marketing, t.utilidad]),
  ...[...PASOS, ...ESCENARIOS].flatMap((x) => x.chat.flatMap((m) => (m.tipo === 'asistente' ? [m.texto] : []))),
]
ok(alCliente.every((t) => !/no (pudo|ha podido) comunicarse|no (te )?llamó|todavía no pudo/i.test(t)), 'ningún mensaje al cliente dice que Paula no llamó')
ok(PLANTILLAS.every((t) => !/gratis|sin costo|sin compromiso|ahorr/i.test(t.utilidad)), 'los respaldos de utilidad no tienen palabras que Meta toma como marketing')
ok(!/opacity:\s*0/.test(html), 'nada invisible')
ok(!html.includes('Atención en vivo'), 'sin el pie de horario de atención')
ok(html.includes('id="cambios"') && html.includes('id="pendientes"'), 'versión 2: qué cambió y dudas')
ok(!/pre-?agend/i.test(html), 'sin visita pre-agendada')
ok(!html.includes('¿Qué día y en qué horario') && html.includes('¿Cuándo te gustaría que Diego vaya a ver la propiedad?'), 'el asistente pregunta cuándo, sin nombrar días ni horarios')
if (process.argv[2]) writeFileSync(process.argv[2], `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><script src="https://cdn.tailwindcss.com"></script></head><body>${html}</body></html>`)
