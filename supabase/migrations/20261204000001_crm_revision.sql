-- crm-revisar-pendientes: la nota (con autoguardado) y la decisión de cada proceso revisado desde
-- /crm/revisar-solicitudes y /crm/resultados-tasaciones. Solo service role: las rutas son la puerta.
CREATE TABLE IF NOT EXISTS public.crm_revision (
  deal_id uuid PRIMARY KEY REFERENCES public.deals(id) ON DELETE CASCADE,
  nota text NOT NULL DEFAULT '' CHECK (char_length(nota) <= 2000),
  decision jsonb,
  lote uuid,
  autor uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actualizado_en timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.crm_revision ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crm_revision FROM anon, authenticated;
