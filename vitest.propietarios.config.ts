import { defineConfig } from 'vitest/config'
import path from 'path'

/** Config ACOTADA a la landing de propietarios y a lo que toca del embudo de tasación. */
export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: [
      'lib/funnel/landing-propietarios.test.ts',
      'lib/funnel/video-keys.test.ts',
      'lib/funnel/heatmap-pages.test.ts',
      'lib/funnel/content*.test.ts',
      'lib/funnel/submit-schema.test.ts',
      'lib/funnel/create-funnel-lead.test.ts',
      'app/api/funnel/submit/route.test.ts',
      'app/**/tasacion-directa/*.test.{ts,tsx}',
      'components/funnel/FunnelLeadForm.preview.test.tsx',
      'components/funnel/FunnelLeadModal.test.tsx',
      'components/funnel/FunnelLeadForm.propiedad.test.tsx',
    ],
    exclude: ['**/node_modules/**'],
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, '.') },
  },
})
