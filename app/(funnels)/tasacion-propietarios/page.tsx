import type { Metadata } from 'next'
import { LandingVisitTracker } from '@/components/landing/LandingVisitTracker'
import { getActiveTestimonials } from '@/lib/funnel/testimonials'
import { funnelMediaUrl } from '@/lib/funnel/media'
import { TASACION_PROPIETARIOS_CONTENT as C, BRAND } from '@/lib/funnel/content'
import { TasacionPropietariosClient } from './TasacionPropietariosClient'

/**
 * `/tasacion-propietarios` — landing de la campaña a zonas de valor alto (2026-12-04).
 * Solo se llega por los anuncios de esa campaña: no se indexa.
 */
export const metadata: Metadata = {
  title: 'Tasación Profesional para Propietarios | Diego Ferreyra Inmobiliaria',
  description: C.hero.subhead,
  robots: { index: false, follow: false },
  openGraph: {
    title: 'Tasación Profesional para Propietarios',
    description: `${C.hero.headlineA} ${C.hero.headlineB}`,
    type: 'website',
  },
}

export const dynamic = 'force-dynamic'

export default async function TasacionPropietariosPage() {
  const testimonials = await getActiveTestimonials()
  return (
    <>
      <LandingVisitTracker slug="tasacion-propietarios" funnelType="tasacion" />
      <TasacionPropietariosClient
        testimonials={testimonials}
        heroVideoUrl={funnelMediaUrl(C.hero.videoPath)}
        heroPosterUrl={funnelMediaUrl(C.hero.posterPath)}
        logoUrl={funnelMediaUrl(BRAND.logoPath)}
        pixelId={process.env.META_PIXEL_ID ?? ''}
      />
    </>
  )
}
