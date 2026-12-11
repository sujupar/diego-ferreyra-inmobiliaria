// Config ACOTADA del change `revision-flujo-whatsapp` (ver CLAUDE.md § "Correr las pruebas en esta Mac").
// Los globs evitan `[revision]` y `(dashboard)`: picomatch los lee como clase de caracteres y grupo.
import { defineConfig } from 'vitest/config'
import path from 'node:path'

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: [
      'lib/revisiones/**/*.test.ts',
      'app/api/revisiones/**/*.test.ts',
      'app/api/public/revision/**/*.test.ts',
      'components/revisiones/**/*.test.tsx',
      // Sin corchetes en el glob (picomatch): cubre `app/revision/[token]/page.test.tsx`.
      'app/revision/**/*.test.tsx',
      'middleware.revision.test.ts',
    ],
    exclude: ['**/node_modules/**', '.next', '.netlify', '**/.claude/worktrees/**'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
      'server-only': path.resolve(__dirname, 'test/stubs/server-only.ts'),
    },
  },
})
