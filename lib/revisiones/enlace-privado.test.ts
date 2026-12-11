import { describe, expect, it } from 'vitest'
import { _ENLACES_PARA_PRUEBAS, revisionDelEnlace } from './enlace-privado'

// El token real NO está en el repositorio: estas pruebas solo pueden ver que lo demás se rechaza.
describe('revisionDelEnlace', () => {
  it('rechaza lo que no tiene la forma de un token', () => {
    for (const t of [undefined, null, 42, '', 'corto', 'a'.repeat(42), 'a'.repeat(44), `${'a'.repeat(42)}=`, `${'a'.repeat(42)}/`, `${'a'.repeat(42)}.`]) {
      expect(revisionDelEnlace(t)).toBeNull()
    }
  })
  it('rechaza un token con buena forma que no es el del enlace', () => {
    expect(revisionDelEnlace('A'.repeat(43))).toBeNull()
    expect(revisionDelEnlace('b69a6bb09478500d495bb3c21fb7adae81e265f5357')).toBeNull()
  })
  it('no acepta el hash guardado como si fuera el token', () => {
    expect(revisionDelEnlace('b69a6bb09478500d495bb3c21fb7adae81e265f53573b60d2a0dbd40d5bb6195')).toBeNull()
  })
})

describe('ENLACES', () => {
  it('cada clave es un SHA-256 en hex (64 caracteres)', () => {
    const claves = Object.keys(_ENLACES_PARA_PRUEBAS)
    expect(claves.length).toBeGreaterThan(0)
    for (const k of claves) expect(k).toMatch(/^[0-9a-f]{64}$/)
  })
})
