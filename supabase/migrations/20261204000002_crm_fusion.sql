-- crm-un-proceso-por-recorrido (D3): registro de la unificación de recorridos partidos.
-- Cada fila guarda ENTERO el proceso absorbido (y cómo estaba el que quedó) para poder
-- deshacer con scripts/deshacer-fusion.ts. La creó scripts/fusionar-recorridos.ts el
-- 2026-12-04; este archivo deja la misma definición en las migraciones (idempotente).
CREATE TABLE IF NOT EXISTS public.crm_fusion (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lote         uuid NOT NULL,
  absorbido_id uuid NOT NULL,
  queda_id     uuid NOT NULL REFERENCES public.deals(id) ON DELETE CASCADE,
  absorbido    jsonb NOT NULL,
  queda_antes  jsonb NOT NULL,
  movidos      jsonb NOT NULL,
  creado_en    timestamptz NOT NULL DEFAULT now(),
  deshecho_en  timestamptz
);
-- Solo service role (scripts): nadie con sesión la lee ni la escribe.
ALTER TABLE public.crm_fusion ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crm_fusion FROM anon, authenticated;
