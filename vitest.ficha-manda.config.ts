// Config ACOTADA (ver CLAUDE.md § "Correr las pruebas en esta Mac"): lo que toca
// el desarrollo "la ficha manda sobre los portales" y la republicación mensual.
import { defineConfig } from 'vitest/config'
import path from 'node:path'

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['lib/portals/**/*.test.ts', 'lib/properties/**/*.test.ts', 'components/properties/portales/**/*.test.ts', 'components/properties/wizards/**/*.test.ts'],
    exclude: ['**/node_modules/**', '.next', '.netlify', '**/.claude/worktrees/**'],
  },
  resolve: { alias: { '@': path.resolve(__dirname, '.') } },
})
