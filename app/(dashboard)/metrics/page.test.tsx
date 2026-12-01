import { beforeEach, describe, expect, it, vi } from 'vitest'

const { estado } = vi.hoisted(() => ({ estado: { role: 'coordinador' as string | null } }))
vi.mock('@/lib/auth/get-user', () => ({
  getUser: vi.fn(async () => (estado.role ? { id: 'u1', email: 'a@b.c', profile: { id: 'u1', role: estado.role, is_active: true } } : null)),
}))
vi.mock('next/navigation', () => ({ redirect: (a: string) => { throw new Error(`redirect:${a}`) } }))
vi.mock('@/components/metrics/llamadas/LlamadasCoordinacion', () => ({ LlamadasCoordinacion: () => null }))
vi.mock('./MetricasCompletas', () => ({ MetricasCompletas: () => null }))

import MetricsPage from './page'
import { LlamadasCoordinacion } from '@/components/metrics/llamadas/LlamadasCoordinacion'
import { MetricasCompletas } from './MetricasCompletas'

const tipo = async () => ((await MetricsPage()) as { type: unknown }).type

beforeEach(() => { estado.role = 'coordinador' })

describe('/metrics elige por rol (crm-llamadas-coordinacion)', () => {
  it('coordinación: solo sus llamadas; admin y dueño: lo de siempre', async () => {
    expect(await tipo()).toBe(LlamadasCoordinacion)
    for (const r of ['admin', 'dueno']) { estado.role = r; expect(await tipo()).toBe(MetricasCompletas) }
  })
  it('asesor y abogado por la dirección: al Inicio; sin sesión: al login', async () => {
    for (const r of ['asesor', 'abogado']) { estado.role = r; await expect(MetricsPage()).rejects.toThrow('redirect:/') }
    estado.role = null
    await expect(MetricsPage()).rejects.toThrow('redirect:/login')
  })
})
