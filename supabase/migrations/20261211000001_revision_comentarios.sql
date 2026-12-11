-- revision-flujo-whatsapp: comentarios con autoguardado sobre una propuesta que revisa el dueño
-- (/revisiones/flujo-whatsapp-tasaciones). Un comentario por persona y por ítem: el UNIQUE es el
-- que permite el upsert del autoguardado. Solo service role: la ruta es la puerta (dueño y admin).
-- `version` la manda la caja y siempre crece: un guardado viejo que llega tarde no pisa uno nuevo.
CREATE TABLE IF NOT EXISTS public.revision_comentarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  revision text NOT NULL CHECK (char_length(revision) BETWEEN 1 AND 80),
  item text NOT NULL CHECK (char_length(item) BETWEEN 1 AND 80),
  autor uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  texto text NOT NULL DEFAULT '' CHECK (char_length(texto) <= 10000),
  version bigint NOT NULL DEFAULT 0 CHECK (version >= 0),
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT revision_comentarios_uno_por_persona UNIQUE (revision, item, autor)
);
CREATE INDEX IF NOT EXISTS revision_comentarios_revision_idx ON public.revision_comentarios (revision);
ALTER TABLE public.revision_comentarios ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.revision_comentarios FROM anon, authenticated;
