// Pruebas de PANTALLA (happy-dom) del change portales-ficha-manda. Aparte de la
// config de lógica porque happy-dom tarda en frío (ver CLAUDE.md).
import { defineConfig } from 'vitest/config'
import path from 'node:path'

export default defineConfig({
  test: {
    globals: true,
    include: [
      'components/properties/detail/PropertyDetailsEditor.test.tsx',
      'components/properties/wizards/**/*.test.tsx',
      'components/properties/portales/**/*.test.tsx',
    ],
    exclude: ['**/node_modules/**', '.next', '.netlify', '**/.claude/worktrees/**'],
  },
  resolve: { alias: { '@': path.resolve(__dirname, '.') } },
})
