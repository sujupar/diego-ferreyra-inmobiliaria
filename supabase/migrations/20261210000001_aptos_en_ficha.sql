-- portales-ficha-manda (1/2) — columnas, ANTES del deploy. Aditiva e inocua con el código viejo.
--
-- apto_credito / apto_profesional: la ficha pasa a ser la fuente de verdad de lo que se publica.
--   NULL = sin definir (no se manda nada al portal: un dato vacío nunca borra lo que tenga el aviso).
-- status_antes_de_descartar: al volver de 'descartada' se restaura el status anterior
--   (si no, la propiedad volvía como 'draft' y desaparecían Difusión, Informes y la landing).

ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS apto_credito boolean;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS apto_profesional boolean;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS status_antes_de_descartar text;

COMMENT ON COLUMN public.properties.apto_credito IS 'Apto crédito hipotecario. NULL = sin definir (no se manda al portal).';
COMMENT ON COLUMN public.properties.apto_profesional IS 'Apto uso profesional. NULL = sin definir (no se manda al portal).';
COMMENT ON COLUMN public.properties.status_antes_de_descartar IS 'Status que tenía la propiedad al pasar a descartada; se restaura al salir.';

-- BEFORE: solo modifica NEW, no escribe otra tabla (ver CLAUDE.md, triggers con FK).
CREATE OR REPLACE FUNCTION public.recordar_status_antes_de_descartar()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'descartada' AND OLD.status IS DISTINCT FROM 'descartada' THEN
    NEW.status_antes_de_descartar := OLD.status;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_recordar_status_antes_de_descartar ON public.properties;
CREATE TRIGGER trg_recordar_status_antes_de_descartar
  BEFORE UPDATE OF status ON public.properties
  FOR EACH ROW EXECUTE FUNCTION public.recordar_status_antes_de_descartar();
