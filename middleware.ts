import { type NextRequest, NextResponse } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'

export async function middleware(request: NextRequest) {
  // Rutas públicas de landing (no requieren auth)
  // Rutas públicas de funnels (no requieren auth) — staging + producción
  const publicFunnelPaths = [
    '/tasacion-directa',
    // Landing de la campaña a zonas de valor alto (2026-12-04).
    '/tasacion-propietarios',
    '/vsl-clase-propietarios',
    '/gracias-tasacion',
    '/gracias-clase',
  ]
  if (
    request.nextUrl.pathname.startsWith('/p/') ||
    // `/v/<token>` es el link del RECORRIDO que se le manda por WhatsApp a un
    // comprador. Tiene que ser PÚBLICO: la persona no tiene cuenta en el CRM.
    // Faltaba en esta lista, así que el middleware la mandaba a /login y el
    // embudo entero moría ahí — verificado en producción el 2026-08-02: el link
    // devolvía 307 a `/login?redirectTo=/v/...`.
    // La seguridad de esa página NO es la sesión: es el token en sí (10
    // caracteres al azar, alfabeto sin ambigüedades, uno por persona).
    request.nextUrl.pathname.startsWith('/v/') ||
    // `/r/<código>` es el acortador propio: lo abre el asesor desde su WhatsApp,
    // sin sesión del CRM. Mismo criterio que `/v/`: la protección es el código
    // al azar, no el login, y del otro lado solo hay un chat de WhatsApp.
    request.nextUrl.pathname.startsWith('/r/') ||
    // `/encuesta/<token>` es la encuesta post-visita que se manda por WhatsApp (spec §11): la
    // responde un comprador sin cuenta. Mismo criterio que `/v/`: la seguridad es el token (128
    // bits), no la sesión. Con barra final: `/encuestas` NO es pública.
    request.nextUrl.pathname.startsWith('/encuesta/') ||
    // `/t/<código>` es la página del video de bienvenida que llega por WhatsApp a quien pidió una
    // tasación (change tasacion-video-bienvenida). La seguridad es el código (57^10). Con barra
    // final: `/tasks` NO es pública.
    request.nextUrl.pathname.startsWith('/t/') ||
    // `/revision/<token>` es el enlace privado de una revisión (change revision-enlace-privado): el
    // dueño la abre y comenta sin iniciar sesión. La seguridad es el token (256 bits; en el código
    // solo está su hash). Con barra final: `/revisiones` NO es pública.
    request.nextUrl.pathname.startsWith('/revision/') ||
    publicFunnelPaths.some((p) => request.nextUrl.pathname === p || request.nextUrl.pathname.startsWith(p + '/'))
  ) {
    // Rutas públicas: pasan sin tocar la sesión. Hasta el 2026-09-19 acá se dejaba
    // la cookie `df_lp_roll` (el número del reparto A/B por visitante). El reparto
    // ahora es por clic y se sortea en la página, así que el middleware ya no
    // participa del A/B. Las cookies viejas vencen solas; nadie las lee.
    return NextResponse.next()
  }
  return await updateSession(request)
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
