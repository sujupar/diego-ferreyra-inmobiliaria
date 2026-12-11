import 'server-only'
// Enlace privado de una revisión (change revision-enlace-privado). Abre la revisión SIN iniciar
// sesión: la seguridad es el token (32 bytes al azar, 256 bits), no la sesión. En el código vive
// SOLO el SHA-256 del token: el repositorio es público y el hash no deja reconstruir el enlace.
// Para revocar un enlace, se borra su línea de ENLACES y se publica. Para uno nuevo, se genera
// otro token (`crypto.randomBytes(32).toString('base64url')`) y se agrega su hash.
import { createHash, timingSafeEqual } from 'node:crypto'
import { REVISION } from './flujo-whatsapp-tasaciones'

/** hash (hex) del token → revisión que abre. Mapa sin prototipo, como REVISIONES. */
const ENLACES: Record<string, string> = Object.assign(Object.create(null) as Record<string, string>, {
  // Diego Ferreyra, revisión del flujo de WhatsApp (2026-12-11).
  b69a6bb09478500d495bb3c21fb7adae81e265f53573b60d2a0dbd40d5bb6195: REVISION,
})

// Una clave mal copiada haría fallar `timingSafeEqual` (largos distintos) con cualquier token: mejor
// que falle al cargar, en las pruebas y en el build, que en producción con un 500.
for (const hex of Object.keys(ENLACES)) {
  if (!/^[0-9a-f]{64}$/.test(hex)) throw new Error(`enlace-privado: hash inválido en ENLACES (${hex.slice(0, 8)}…)`)
}

/** 32 bytes en base64url, sin relleno: 43 caracteres de A-Z a-z 0-9 - _. */
const FORMA = /^[A-Za-z0-9_-]{43}$/

/** La revisión que abre el token, o null. Primero la forma (barato, sin tocar nada), después el hash. */
export { ENLACES as _ENLACES_PARA_PRUEBAS }

export function revisionDelEnlace(token: unknown): string | null {
  if (typeof token !== 'string' || !FORMA.test(token)) return null
  const hash = createHash('sha256').update(token).digest()
  for (const [hex, revision] of Object.entries(ENLACES)) {
    if (timingSafeEqual(hash, Buffer.from(hex, 'hex'))) return revision
  }
  return null
}
