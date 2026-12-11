import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const { actualizar } = vi.hoisted(() => ({
  actualizar: vi.fn(async () => new Response(null, { status: 307, headers: { location: '/login' } })),
}))
vi.mock('@/lib/supabase/middleware', () => ({ updateSession: actualizar }))

import { middleware } from './middleware'

beforeEach(() => { actualizar.mockClear() })

describe('middleware raíz: enlace privado de una revisión', () => {
  it('/revision/<token> pasa sin sesión', async () => {
    const res = await middleware(new NextRequest(`https://inmodf.com.ar/revision/${'a'.repeat(43)}`))
    expect(actualizar).not.toHaveBeenCalled()
    expect(res.status).toBe(200)
  })
  it('/revisiones/... sigue pidiendo sesión', async () => {
    await middleware(new NextRequest('https://inmodf.com.ar/revisiones/flujo-whatsapp-tasaciones'))
    expect(actualizar).toHaveBeenCalled()
  })
  it('/revision sin barra final no se cuela', async () => {
    await middleware(new NextRequest('https://inmodf.com.ar/revision'))
    expect(actualizar).toHaveBeenCalled()
  })
})
