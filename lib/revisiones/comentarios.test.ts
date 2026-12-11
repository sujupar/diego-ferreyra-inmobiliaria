import { describe, expect, it } from 'vitest'
import { agrupar, esRevision, leerComentario, MAX_GENERAL, MAX_POR_ITEM, puedeComentar } from './comentarios'
import { ITEMS_COMENTABLES, REVISION } from './flujo-whatsapp-tasaciones'

const u = (role: string, is_active = true) => ({ id: 'yo', profile: { role, is_active } })

describe('quién comenta', () => {
  it('dueño y admin activos sí', () => {
    expect(puedeComentar(u('dueno'))).toBe(true)
    expect(puedeComentar(u('admin'))).toBe(true)
  })
  it.each(['asesor', 'coordinador', 'abogado', 'viewer'])('%s no', (rol) => {
    expect(puedeComentar(u(rol))).toBe(false)
  })
  it('inactivo o sin sesión no', () => {
    expect(puedeComentar(u('dueno', false))).toBe(false)
    expect(puedeComentar(null)).toBe(false)
  })
})

describe('qué revisión existe', () => {
  it('la del flujo de WhatsApp sí; cualquier otra no', () => {
    expect(esRevision(REVISION)).toBe(true)
    expect(esRevision('otra')).toBe(false)
    expect(esRevision('__proto__')).toBe(false)
    expect(esRevision(undefined)).toBe(false)
  })
})

describe('leer un comentario', () => {
  it('acepta un ítem de la revisión con su texto, con tildes y saltos de línea', () => {
    const texto = 'Cambiaría la frase.\r\nMirá, está bárbaro'.normalize('NFD')
    const r = leerComentario(REVISION, { item: 'paso-1', texto, version: 7 })
    expect(r).toEqual({ ok: true, item: 'paso-1', texto: texto.replace(/\r\n/g, '\n'), version: 7 })
  })
  it('acepta texto vacío: borrar el comentario también se guarda', () => {
    expect(leerComentario(REVISION, { item: 'general', texto: '', version: 1 })).toEqual({ ok: true, item: 'general', texto: '', version: 1 })
  })
  it('rechaza un ítem que no está en la revisión, aunque parezca válido', () => {
    expect(leerComentario(REVISION, { item: 'paso-99', texto: 'x' }).ok).toBe(false)
    expect(leerComentario(REVISION, { item: 'paso-.*', texto: 'x' }).ok).toBe(false)
    expect(leerComentario(REVISION, { item: 'toString', texto: 'x' }).ok).toBe(false)
  })
  it('rechaza texto que no es string o un cuerpo nulo', () => {
    expect(leerComentario(REVISION, { item: 'paso-1', texto: 5 }).ok).toBe(false)
    expect(leerComentario(REVISION, null).ok).toBe(false)
  })
  it('pide una versión entera y positiva: sin ella no se puede ordenar el guardado', () => {
    expect(leerComentario(REVISION, { item: 'paso-1', texto: 'x' }).ok).toBe(false)
    expect(leerComentario(REVISION, { item: 'paso-1', texto: 'x', version: 0 }).ok).toBe(false)
    expect(leerComentario(REVISION, { item: 'paso-1', texto: 'x', version: 1.5 }).ok).toBe(false)
    expect(leerComentario(REVISION, { item: 'paso-1', texto: 'x', version: '9' }).ok).toBe(false)
  })
  it('tope por ítem y tope más amplio para el comentario general', () => {
    expect(leerComentario(REVISION, { item: 'paso-1', texto: 'x'.repeat(MAX_POR_ITEM), version: 1 }).ok).toBe(true)
    expect(leerComentario(REVISION, { item: 'paso-1', texto: 'x'.repeat(MAX_POR_ITEM + 1), version: 1 }).ok).toBe(false)
    expect(leerComentario(REVISION, { item: 'general', texto: 'x'.repeat(MAX_GENERAL), version: 1 }).ok).toBe(true)
    expect(leerComentario(REVISION, { item: 'general', texto: 'x'.repeat(MAX_GENERAL + 1), version: 1 }).ok).toBe(false)
  })
})

describe('agrupar los comentarios para la página', () => {
  const f = (item: string, autor: string | null, texto: string, nombre: string | null = 'Diego Ferreyra') =>
    ({ item, autor, texto, actualizado_en: '2026-12-11T15:00:00Z', autor_nombre: nombre })
  it('lo mío va al campo editable; lo de otros, a la lista de cada ítem', () => {
    const g = agrupar([f('paso-1', 'yo', 'mío'), f('paso-1', 'diego', 'de Diego'), f('general', 'diego', 'general')], 'yo')
    expect(g.mios).toEqual({ 'paso-1': 'mío' })
    expect(g.versiones).toEqual({ 'paso-1': 0 })
    expect(g.otros['paso-1']).toEqual([{ autor: 'Diego Ferreyra', texto: 'de Diego', actualizado_en: '2026-12-11T15:00:00Z' }])
    expect(g.otros.general).toHaveLength(1)
  })
  it('un comentario vacío de otro no se muestra; un autor borrado se ve como "Usuario eliminado"', () => {
    const g = agrupar([f('paso-1', 'diego', ''), f('paso-2', null, 'viejo', null)], 'yo')
    expect(g.otros['paso-1']).toBeUndefined()
    expect(g.otros['paso-2']?.[0].autor).toBe('Usuario eliminado')
  })
  it('un perfil que existe pero no tiene nombre se ve como "Sin nombre"', () => {
    expect(agrupar([f('paso-1', 'diego', 'x', null)], 'yo').otros['paso-1']?.[0].autor).toBe('Sin nombre')
  })
  it('descarta filas de ítems que ya no existen en la revisión', () => {
    expect(agrupar([f('paso-viejo', 'yo', 'x')], 'yo').mios).toEqual({})
  })
  it('todos los ítems comentables tienen id único', () => {
    expect(new Set(ITEMS_COMENTABLES).size).toBe(ITEMS_COMENTABLES.length)
  })
})
