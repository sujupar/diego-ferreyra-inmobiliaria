// Config ACOTADA: la raíz rastrea el proyecto entero en iCloud y tarda minutos
// (ver CLAUDE.md § "Correr las pruebas en esta Mac"). Solo lo que toca el trabajo
// de "procesos manuales en el CRM", el change `crm-ficha-y-llamadas` (design.md D10) y
// `crm-cartera-por-rol` (design.md D12; `components/crm/**` ya cubre `components/crm/cartera`).
// Los globs evitan `[id]` y `(dashboard)`: picomatch los lee como clase de
// caracteres y grupo, y el archivo nunca matchea. Por eso van con `*`.
import { defineConfig } from 'vitest/config'
import path from 'node:path'

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: [
      'lib/deals/**/*.test.ts',
      'lib/supabase/deals*.test.ts',
      'lib/supabase/visit-data*.test.ts',
      'lib/pipeline/**/*.test.ts',
      'app/api/deals/**/*.test.ts',
      'app/api/properties/**/*.test.ts',
      'components/deals/**/*.test.tsx',
      'components/pipeline/**/*.test.tsx',
      // crm-ficha-y-llamadas (design.md D10)
      'lib/crm/**/*.test.ts',
      'lib/tareas/**/*.test.ts',
      'lib/tasks/**/*.test.ts',
      'lib/auth/**/*.test.ts',
      'lib/supabase/tasks*.test.ts',
      'lib/supabase/cadencia*.test.ts',
      'lib/supabase/contactos*.test.ts',
      'lib/supabase/actividades*.test.ts',
      'lib/supabase/linea-de-tiempo*.test.ts',
      'lib/supabase/agenda-tareas*.test.ts',
      'lib/supabase/inicio*.test.ts',
      'app/api/contacts/**/*.test.ts',
      'app/api/appraisals/*/contact/**/*.test.ts',
      'app/api/tasks/**/*.test.ts',
      'components/crm/**/*.test.tsx',
      'components/tareas/**/*.test.tsx',
      'components/contacts/**/*.test.tsx',
      'app/*/contacts/**/*.test.tsx',
      'app/*/crm/**/*.test.tsx',
      'app/*/pipeline/**/*.test.tsx',
      'app/*/tasks/**/*.test.tsx',
      // crm-cartera-por-rol (design.md D9 y D12)
      'app/api/crm/**/*.test.ts',
      'lib/supabase/limpieza*.test.ts',
      'components/crm/completar/**/*.test.tsx',
      'app/api/inicio/**/*.test.ts',
      'components/inicio/**/*.test.tsx',
      'app/*/inicio/**/*.test.tsx',
      'lib/nav/**/*.test.ts',
      'lib/supabase/cartera*.test.ts',
      'lib/supabase/rpc-paginado*.test.ts',
      // 6.6: el menú, la barra superior y la de abajo marcan la sección de origen de la ficha.
      'components/nav/**/*.test.tsx',
      'components/dashboard/Topbar.test.tsx',
      // crm-llamadas-coordinacion
      'lib/metrics/acceso-metricas.test.ts',
      'app/api/metrics/llamadas/**/*.test.ts',
      'app/api/marketing/reports/route.test.ts',
      'app/api/marketing/diag-gemini/route.test.ts',
      'app/api/auth/me/route.test.ts',
      'app/api/admin/impersonate/route.test.ts',
      'lib/supabase/middleware.test.ts',
      'components/metrics/llamadas/**/*.test.tsx',
      'components/metrics/tablero/SeccionLlamadas.test.tsx',
      'app/*/metrics/page.test.tsx',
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
