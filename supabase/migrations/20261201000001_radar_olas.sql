-- Radar de referencias: clasificados (memoria de lo que la IA ya miró) y olas (tendencias).
-- Aditiva e idempotente (se puede re-correr). Escritura solo con service_role.

-- 1) Tablas -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.radar_clasificados (
  ig_shortcode    text PRIMARY KEY,
  cuenta          text NOT NULL,                 -- sin @
  categoria       text NOT NULL
    CHECK (categoria IN ('inmobiliario_ar','inmobiliario_otro_pais','formato_otro_rubro','no_sirve')),
  tema_categoria  text,
  tema_detalle    text NOT NULL,
  puntaje         smallint,
  multiplicador   numeric,
  vistas          bigint,
  publicado_at    timestamptz NOT NULL,
  comentarios     jsonb NOT NULL DEFAULT '[]',
  formato         text,
  clasificado_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS radar_clasificados_publicado_at_idx
  ON public.radar_clasificados (publicado_at);

CREATE TABLE IF NOT EXISTS public.radar_olas (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo                    text NOT NULL CHECK (tipo IN ('tema','formato')),
  titulo                  text NOT NULL,
  resumen                 text,
  preguntas_gente         text,
  adaptacion_diego        text,
  shortcodes              text[] NOT NULL DEFAULT '{}',   -- todos los reels de la ola
  ejemplos                text[] NOT NULL DEFAULT '{}',   -- hasta 3, reproducibles
  cuentas                 int,
  primera_vez             timestamptz,
  ultima_vez              timestamptz,
  cuentas_ultimos_3_dias  int,
  estado                  text NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa','terminada','oculta')),
  ejemplos_limpios_at     timestamptz,                    -- cuándo se limpiaron los videos de los ejemplos
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  run_id                  uuid
);
CREATE INDEX IF NOT EXISTS radar_olas_estado_idx ON public.radar_olas (estado);

-- 2) RLS: lectura para operaciones, escritura solo service_role (ignora RLS) -------------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['radar_clasificados','radar_olas'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=t
                   AND policyname = t || '_select_ops') THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.is_operations_user())',
        t || '_select_ops', t);
    END IF;
  END LOOP;
END $$;

-- 3) Semillas de config -------------------------------------------------------------------
INSERT INTO public.radar_config (clave, valor) VALUES
  ('olas_dias',        '7'::jsonb),
  ('olas_min_cuentas', '3'::jsonb)
ON CONFLICT (clave) DO NOTHING;

-- 4) Backfill: lo ya publicado por el radar cuenta como clasificado -----------------------
INSERT INTO public.radar_clasificados
  (ig_shortcode, cuenta, categoria, tema_categoria, tema_detalle, puntaje, multiplicador,
   vistas, publicado_at, comentarios, formato)
SELECT ig_shortcode, ltrim(cuenta, '@'), categoria, tema_categoria, coalesce(tema, ''), puntaje,
       multiplicador, vistas, coalesce((fecha_video + time '12:00') AT TIME ZONE 'America/Argentina/Buenos_Aires', created_at), '[]'::jsonb, formato
FROM public.video_refs
WHERE fuente = 'radar' AND ig_shortcode IS NOT NULL AND categoria IS NOT NULL AND cuenta IS NOT NULL
ON CONFLICT (ig_shortcode) DO NOTHING;
