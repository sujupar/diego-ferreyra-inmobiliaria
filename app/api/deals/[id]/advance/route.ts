import { NextRequest, NextResponse } from 'next/server'
import { updateDealStage, linkAppraisalToDeal, linkPropertyToDeal, getDeal, DealStage } from '@/lib/supabase/deals'
import { createTaskForRole } from '@/lib/supabase/tasks'
import { requirePermission } from '@/lib/auth/require-role'
import { leerDatosDelProceso, respuestaDatosIncompletos } from '@/lib/deals/datos-cliente'
import { exigeDatosParaMover } from '@/lib/deals/proceso-manual'
import { notifyAppraisalSent } from '@/lib/email/notifications/appraisal-sent'
import { notifyVisitCompleted } from '@/lib/email/notifications/visit-completed'
import { notifyWithEscalation } from '@/lib/email/notify-with-escalation'
import { puedeCerrarProceso } from '@/lib/crm/deal-activo'
import { etapaCRM, NOMBRE_ETAPA, type EtapaCRM } from '@/lib/crm/etapas'

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requirePermission('pipeline.advance')
    const { id } = await params
    const { stage, notes, appraisal_id, property_id, desde, nota } = await request.json()

    if (!stage) return NextResponse.json({ error: 'Missing stage' }, { status: 400 })

    const validStages: DealStage[] = ['clase_gratuita', 'request', 'scheduled', 'not_visited', 'visited', 'appraisal_sent', 'followup', 'captured', 'lost']
    if (!validStages.includes(stage)) return NextResponse.json({ error: 'Invalid stage' }, { status: 400 })
    if (desde !== undefined && !(typeof desde === 'string' && Object.hasOwn(NOMBRE_ETAPA, desde))) {
      return NextResponse.json({ error: 'Etapa de origen inválida' }, { status: 400 })
    }

    // crm-mover-tarjetas (D2). Solo quien puede tocar ESTE proceso: la regla de cerrarlo
    // desde la ficha (coordinación, dueño y admin cualquiera; el asesor los suyos; el rol
    // viejo `agent` ninguno). Antes solo se miraba el permiso: un asesor movía uno ajeno.
    let actual: Awaited<ReturnType<typeof getDeal>>
    try {
      actual = await getDeal(id)
    } catch (e) {
      // Solo "cero filas" es 404; un error de red o de la base sigue siendo 500 (revisión 6).
      if ((e as { code?: string })?.code === 'PGRST116') return NextResponse.json({ error: 'Proceso no encontrado' }, { status: 404 })
      throw e
    }
    if (!actual || !puedeCerrarProceso({ id: user.id, role: user.profile.role, puedeAvanzar: true }, actual)) {
      return NextResponse.json({ error: 'No podés cambiar la etapa de este proceso.' }, { status: 403 })
    }
    // `desde`: la etapa que vio quien mueve (una tarjeta vieja del tablero). Si el proceso
    // ya no está ahí, no se mueve: "El proceso cambió". No es atómico (lectura y escritura
    // separadas), pero cubre el caso real de una pantalla abierta hace rato.
    if (desde !== undefined && etapaCRM(actual) !== (desde as EtapaCRM)) {
      return NextResponse.json(
        { error: 'El proceso cambió: actualizá el tablero.', code: 'YA_CAMBIO_DE_ETAPA' },
        { status: 409 },
      )
    }
    // `nota`: se AGREGA debajo de las notas (mensaje del lead, notas del agente…), nunca las
    // pisa. `notes` (reemplazo) sigue para la página del proceso, que manda el texto entero.
    const notaNueva = typeof nota === 'string' ? nota.trim() : ''
    const notasFinales: string | undefined = notaNueva
      ? (typeof actual.notes === 'string' && actual.notes.trim() ? `${actual.notes}\n\n${notaNueva}` : notaNueva)
      : notes

    // VINCULAR la tasación al proceso (esto pasa al CREAR el documento, NO al
    // entregarlo). Solo enlaza + crea la tarea de coordinación. NO avanza el
    // stage y NO envía el email "Tasación entregada": crear ≠ entregar.
    if (appraisal_id && stage === 'appraisal_sent') {
      await linkAppraisalToDeal(id, appraisal_id)

      // Create task for coordinadores to update contact data
      try {
        const deal = await getDeal(id)
        await createTaskForRole('coordinador', {
          type: 'update_contact',
          created_by: user.id, // crm-linea-de-tiempo D2
          title: `Actualizar contacto: ${deal.property_address}`,
          description: `El asesor creo una tasacion. Verificar y completar datos del contacto.`,
          deal_id: id,
          contact_id: deal.contact_id,
          appraisal_id,
        })
      } catch (e) { console.error('Task creation error:', e) }

      return NextResponse.json({ success: true })
    }

    // DATOS DEL CLIENTE PARA AVANZAR (decisión del dueño, 2026-09-18). Todo
    // avance exige nombre real, teléfono, email y asesor; descartar y "no se
    // realizó" no. Va DESPUÉS de vincular la tasación (eso no mueve la etapa) y
    // ANTES de cualquier movimiento: si faltan datos, responde 422 con la lista
    // y la pantalla abre la ventana para completarlos.
    const datosDelProceso = await leerDatosDelProceso(id)
    if (!datosDelProceso) return NextResponse.json({ error: 'Proceso no encontrado' }, { status: 404 })
    if (exigeDatosParaMover(datosDelProceso.stage, stage) && datosDelProceso.faltan.length > 0) {
      return respuestaDatosIncompletos(id, datosDelProceso.faltan)
    }

    // If linking a property, use the dedicated function
    if (property_id && stage === 'captured') {
      await linkPropertyToDeal(id, property_id, user.id)
      return NextResponse.json({ success: true })
    }

    // Capturamos el estado PREVIO antes de actualizar, para disparar emails solo
    // en una TRANSICIÓN real de stage (evita reenviar la notificación si se vuelve
    // a marcar el mismo stage — p.ej. doble click en "Marcar Tasación Entregada").
    const priorStage: string | null = actual.stage ?? null
    const linkedAppraisalId: string | null = actual.appraisal_id ?? null

    // Otherwise just update the stage
    await updateDealStage(id, stage, { autorId: user.id, notes: notasFinales })

    // N2: visita realizada — notificar coordinador+admins+dueños (solo en transición).
    if (stage === 'visited' && priorStage !== 'visited') {
      await notifyWithEscalation(
        () => notifyVisitCompleted(id),
        { failedNotificationType: 'visit_completed', entityType: 'deal', entityId: id },
      )
    }

    // N3: TASACIÓN ENTREGADA — momento correcto: el asesor marcó manualmente
    // "Marcar Tasación Entregada" (avanza a appraisal_sent SIN appraisal_id en el
    // request; la tasación ya estaba vinculada al crearla). Enviamos el email con
    // el PDF SOLO si: (a) es una transición real (no estaba ya en appraisal_sent)
    // y (b) hay una tasación vinculada que entregar.
    if (stage === 'appraisal_sent' && priorStage !== 'appraisal_sent' && linkedAppraisalId) {
      await notifyWithEscalation(
        () => notifyAppraisalSent(id, linkedAppraisalId!),
        { failedNotificationType: 'appraisal_sent', entityType: 'deal', entityId: id },
      )
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Error' }, { status: 500 })
  }
}
