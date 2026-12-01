import { NextResponse } from 'next/server'
import { sendFunnelReport, type FunnelReportType } from '@/lib/marketing/funnel-report'
import { accesoMetricas } from '@/lib/metrics/panel/permiso'

export const maxDuration = 60

const VALID_TYPES: FunnelReportType[] = ['daily', 'weekly', 'biweekly', 'monthly']
const FECHA = /^\d{4}-\d{2}-\d{2}$/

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
  if ('respuesta' in acceso) return acceso.respuesta
  try {
    const body = await request.json().catch(() => ({}))
    const type: FunnelReportType = body.type || 'daily'

    if (!VALID_TYPES.includes(type)) {
      return NextResponse.json({ error: 'Invalid report type' }, { status: 400 })
    }

    // Rango opcional: si viene solo dateFrom, se usa como día único (daily).
    const from: string | undefined = body.dateFrom
    const to: string | undefined = body.dateTo ?? body.dateFrom
    // Llegan a la consulta a Meta y al asunto del email: solo AAAA-MM-DD y en orden (D2).
    const malas = (from !== undefined && (typeof from !== 'string' || !FECHA.test(from)))
      || (to !== undefined && (typeof to !== 'string' || !FECHA.test(to)))
      || (from !== undefined && to !== undefined && from > to)
    if (malas) return NextResponse.json({ error: 'Fechas inválidas.' }, { status: 400 })

    const result = await sendFunnelReport(type, from && to ? { from, to } : {})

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
