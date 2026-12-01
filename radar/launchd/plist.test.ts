import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { extraerEnvRadar, parseRama, renderPlist, validarRama } from './plist'

const tpl = readFileSync(join(__dirname, 'ar.inmodf.radar-referencias.plist.tpl'), 'utf8')

describe('renderPlist', () => {
  const xml = renderPlist(tpl, { home: '/Users/apple' })
  it('resuelve todos los marcadores', () => expect(xml).not.toMatch(/\{\{/))
  it('programa cada hora en punto de 8 a 20, sin correr al cargar', () => {
    const horas = [...xml.matchAll(/<key>Hour<\/key>\s*<integer>(\d+)<\/integer>\s*<key>Minute<\/key>\s*<integer>0<\/integer>/g)].map((m) => Number(m[1]))
    expect(horas).toEqual([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
    expect(xml).toMatch(/<key>StartCalendarInterval<\/key>\s*<array>/)
    expect(xml).toMatch(/<key>RunAtLoad<\/key>\s*<false\/>/)
  })
  it('corre con caffeinate para que la Mac no se duerma a mitad de camino', () => {
    expect(xml).toMatch(/<string>\/usr\/bin\/caffeinate<\/string>\s*<string>-i<\/string>\s*<string>\/bin\/bash<\/string>/)
  })
  it('el PATH incluye homebrew y ~/.local/bin', () => {
    expect(xml).toContain('/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/Users/apple/.local/bin')
    expect(xml).toContain('<string>/Users/apple</string>')
  })
  it('apunta al script y al log del clon propio', () => {
    expect(xml).toContain('/Users/apple/.radar-referencias/app/radar/correr-diario.sh')
    expect(xml).toContain('/Users/apple/.radar-referencias/logs/launchd.log')
  })
  it('escapa XML en el home', () => expect(renderPlist(tpl, { home: '/Users/a&b' })).toContain('/Users/a&amp;b'))
})

describe('parseRama', () => {
  it('main por defecto', () => expect(parseRama([])).toBe('main'))
  it('--rama X y --rama=X', () => {
    expect(parseRama(['--rama', 'feat/x'])).toBe('feat/x')
    expect(parseRama(['--rama=feat/x'])).toBe('feat/x')
  })
  it('rechaza vacío y nombres raros', () => {
    expect(() => parseRama(['--rama'])).toThrow()
    expect(() => validarRama('a;rm -rf')).toThrow()
    expect(() => validarRama('-x')).toThrow()
  })
})

describe('extraerEnvRadar', () => {
  it('copia solo las dos claves', () => {
    const r = extraerEnvRadar('A=1\nNEXT_PUBLIC_SUPABASE_URL=https://x\nSUPABASE_SERVICE_ROLE_KEY=k\nOTRA=secreta\n')
    expect(r).toBe('NEXT_PUBLIC_SUPABASE_URL=https://x\nSUPABASE_SERVICE_ROLE_KEY=k\n')
  })
  it('null si falta una', () => expect(extraerEnvRadar('NEXT_PUBLIC_SUPABASE_URL=u\n')).toBeNull())
})
