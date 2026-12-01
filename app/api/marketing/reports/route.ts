import { NextResponse } from 'next/server'
import { sendFunnelReport, type FunnelReportType } from '@/lib/marketing/funnel-report'
import { accesoMetricas } from '@/lib/metrics/panel/permiso'
import { fechasDelPedido } from '@/lib/marketing/fechas-reporte'

export const maxDuration = 60

const VALID_TYPES: FunnelReportType[] = ['daily', 'weekly', 'biweekly', 'monthly']

/**
 * POST /api/marketing/reports
 * Body: { type: "daily" | "weekly" | "biweekly" | "monthly", dateFrom?: string, dateTo?: string }
 *
 * Dispara manualmente el reporte de Embudo (la misma tabla que llega en
 * automático por cron). Trae Meta Ads + Embudo CRM, arma la tabla y envía por
 * email a los destinatarios de report_settings. Si dateFrom/dateTo vienen en el
 * body se usan; si no, se calcula el rango por defecto del tipo.
 */
export async function POST(request: Request): Promise<Response> {
  // Solo quien ve Métricas (admin y dueño), donde está el botón (reportes-envio-permiso, D1).
  // Antes bastaba con tener sesión: cualquier rol podía disparar emails en loop. JSON 401/403,
  // nunca una redirección: el botón hace fetch y muestra `error`.
  const acceso = await accesoMetricas()
  if ('respuesta' in acceso) {
    if (acceso.respuesta.status !== 403) return acceso.respuesta
    return NextResponse.json({ error: 'No tenés permiso para enviar el reporte.' }, { status: 403 })
  }
  try {
    // Un cuerpo ilegible NO cae al reporte diario por defecto (revisión de código 2).
    const crudo: unknown = await request.json().catch(() => null)
    if (!crudo || typeof crudo !== 'object' || Array.isArray(crudo)) {
      return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })
    }
    const body = crudo as { type?: unknown; dateFrom?: unknown; dateTo?: unknown }
    // Sin `type`, diario (como siempre); un `type` presente tiene que ser válido ("" no es "daily").
    const type = (body.type === undefined ? 'daily' : body.type) as FunnelReportType

    if (!VALID_TYPES.includes(type)) {
      return NextResponse.json({ error: 'Invalid report type' }, { status: 400 })
    }

    // Rango opcional: si viene solo dateFrom, se usa como día único (daily). Llegan a la
    // consulta a Meta y al asunto del email: se validan (D2).
    const fechas = fechasDelPedido(body.dateFrom, body.dateTo)
    if (!fechas) return NextResponse.json({ error: 'Fechas inválidas.' }, { status: 400 })

    const result = await sendFunnelReport(type, fechas)

    return NextResponse.json({
      success: result.success,
      skipped: result.skipped ?? false,
      error: result.error,
      report: {
        type,
        date_from: result.from,
        date_to: result.to,
        recipients: result.recipients,
        subject: result.subject,
      },
    })
  } catch (error) {
    console.error('Report send error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal Server Error' },
      { status: 500 }
    )
  }
}
