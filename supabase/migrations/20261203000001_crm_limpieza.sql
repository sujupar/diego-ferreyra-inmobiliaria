-- crm-limpieza: registro de las tandas y las dos funciones que las aplican y las deshacen.
-- Solo service role: la ruta /api/crm/limpieza es la única puerta (dueño y admin).
CREATE TABLE IF NOT EXISTS public.crm_limpieza (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lote uuid NOT NULL,
  deal_id uuid NOT NULL REFERENCES public.deals(id) ON DELETE CASCADE,
  accion text NOT NULL CHECK (accion IN ('descartar','copia','no_copia','revisado','asignar')),
  motivo text,
  destino_id uuid REFERENCES public.deals(id) ON DELETE SET NULL,
  antes jsonb NOT NULL DEFAULT '{}'::jsonb,
  autor uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  deshecho_en timestamptz,
  deshecho_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_crm_limpieza_deal ON public.crm_limpieza (deal_id);
CREATE INDEX IF NOT EXISTS idx_crm_limpieza_lote ON public.crm_limpieza (lote);
CREATE INDEX IF NOT EXISTS idx_crm_limpieza_destino ON public.crm_limpieza (destino_id);
ALTER TABLE public.crm_limpieza ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crm_limpieza FROM anon, authenticated;

-- p_items: [{id, etapa, cambio, dia, destino, destino_etapa}]. `etapa`, `cambio` (stage_changed_at) y `dia` son los que
-- vio el servidor: si el proceso ya no está así, se omite.
CREATE OR REPLACE FUNCTION public.crm_limpieza_aplicar(
  p_lote uuid, p_accion text, p_items jsonb, p_autor uuid, p_motivo text, p_asesor uuid, p_tarea boolean
) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  it jsonb; d deals%ROWTYPE; t deals%ROWTYPE;
  v_antes jsonb; v_tareas uuid[]; v_nota uuid; v_tarea uuid; v_sumado text; v_meta boolean; v_nombre text;
  n integer := 0;
BEGIN
  FOR it IN SELECT value FROM jsonb_array_elements(p_items) ORDER BY value->>'id' LOOP
    SELECT * INTO d FROM deals WHERE id = (it->>'id')::uuid FOR UPDATE;
    CONTINUE WHEN NOT FOUND OR d.stage <> it->>'etapa'
      OR d.stage_changed_at IS DISTINCT FROM (it->>'cambio')::timestamptz
      OR d.scheduled_date IS DISTINCT FROM (it->>'dia')::date;
    v_antes := '{}'::jsonb;

    IF p_accion IN ('descartar','copia') THEN
      IF p_accion = 'copia' THEN
        SELECT * INTO t FROM deals WHERE id = (it->>'destino')::uuid AND id <> d.id FOR UPDATE;
        -- El que queda tiene que seguir donde se lo vio: si se cerró en el medio, la persona quedaría sin proceso.
        CONTINUE WHEN NOT FOUND OR t.stage IS DISTINCT FROM it->>'destino_etapa';
      END IF;
      -- Antes de mover la etapa: si no, el trigger de las tareas de entrada las "completa".
      WITH c AS (
        UPDATE tasks SET status = 'dismissed', completed_at = now(), completed_by = p_autor
         WHERE deal_id = d.id AND status = 'pending' RETURNING id
      ) SELECT coalesce(array_agg(id), '{}') INTO v_tareas FROM c;
      UPDATE deals SET stage = 'lost', stage_changed_by = p_autor, stage_changed_at = now(), updated_at = now() WHERE id = d.id;
      -- El trigger pone lost_at: se vuelve al de antes para no contar pérdidas en el mes.
      UPDATE deals SET lost_at = d.lost_at WHERE id = d.id;
      v_nota := NULL;
      IF d.contact_id IS NOT NULL THEN
        INSERT INTO contact_activities (contact_id, deal_id, created_by, kind, automatic, body)
        VALUES (d.contact_id, d.id, p_autor, 'note', true, left('Nota automática: descartado desde Limpieza. Motivo: ' || p_motivo, 2000))
        RETURNING id INTO v_nota;
      END IF;
      v_sumado := NULL; v_meta := false;
      IF p_accion = 'copia' THEN
        IF nullif(btrim(d.notes), '') IS NOT NULL AND position(btrim(d.notes) IN coalesce(t.notes, '')) = 0 THEN
          v_sumado := CASE WHEN nullif(btrim(t.notes), '') IS NULL THEN '' ELSE E'\n\n' END
            || 'De su solicitud repetida: ' || btrim(d.notes);
          UPDATE deals SET notes = coalesce(t.notes, '') || v_sumado WHERE id = t.id;
        END IF;
        IF coalesce(t.meta_campaign_id, t.meta_campaign_name, t.meta_ad_id, t.meta_ad_name) IS NULL
           AND coalesce(d.meta_campaign_id, d.meta_campaign_name, d.meta_ad_id, d.meta_ad_name) IS NOT NULL THEN
          v_meta := true;
          UPDATE deals SET meta_campaign_id = d.meta_campaign_id, meta_campaign_name = d.meta_campaign_name,
            meta_adset_id = d.meta_adset_id, meta_adset_name = d.meta_adset_name, meta_ad_id = d.meta_ad_id,
            meta_ad_name = d.meta_ad_name, meta_placement = d.meta_placement, meta_site_source = d.meta_site_source
          WHERE id = t.id;
        END IF;
      END IF;
      v_antes := jsonb_build_object('stage', d.stage, 'stage_changed_at', d.stage_changed_at, 'lost_at', d.lost_at,
        'scheduled_at', d.scheduled_at, 'visited_at', d.visited_at, 'delivered_at', d.delivered_at,
        'cerrado_en', now(), 'tareas', to_jsonb(v_tareas), 'nota', v_nota,
        'sumado', v_sumado, 'notas_vacias', t.notes IS NULL, 'meta', v_meta);
    ELSIF p_accion = 'asignar' THEN
      CONTINUE WHEN d.assigned_to IS NOT NULL;
      UPDATE deals SET assigned_to = p_asesor, updated_at = now() WHERE id = d.id;
      v_tarea := NULL;
      IF p_tarea THEN
        SELECT full_name INTO v_nombre FROM contacts WHERE id = d.contact_id;
        INSERT INTO tasks (type, title, assigned_to, deal_id, contact_id, channel, due_date, all_day, created_by)
        VALUES ('follow_up', 'Retomar el contacto: ' || coalesce(nullif(btrim(v_nombre), ''), d.property_address),
          p_asesor, d.id, d.contact_id, 'call', (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date + 1, true, p_autor)
        RETURNING id INTO v_tarea;
      END IF;
      v_antes := jsonb_build_object('asesor', p_asesor, 'tarea', v_tarea, 'stage_changed_at', d.stage_changed_at, 'dia', d.scheduled_date);
    ELSIF p_accion NOT IN ('revisado','no_copia') THEN
      RAISE EXCEPTION 'acción desconocida: %', p_accion;
    END IF;

    INSERT INTO crm_limpieza (lote, deal_id, accion, motivo, destino_id, antes, autor)
    VALUES (p_lote, d.id, p_accion, p_motivo, CASE WHEN p_accion = 'copia' THEN t.id END, v_antes, p_autor);
    n := n + 1;
  END LOOP;
  RETURN n;
END;
$$;

CREATE OR REPLACE FUNCTION public.crm_limpieza_deshacer(p_lote uuid, p_autor uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  l crm_limpieza%ROWTYPE; d deals%ROWTYPE; t deals%ROWTYPE; v_tarea uuid; v_sumado text;
  n integer := 0;
BEGIN
  -- Al revés de como se aplicó: dos copias pudieron sumarle notas al mismo proceso.
  FOR l IN SELECT * FROM crm_limpieza WHERE lote = p_lote AND deshecho_en IS NULL ORDER BY deal_id DESC FOR UPDATE LOOP
    SELECT * INTO d FROM deals WHERE id = l.deal_id FOR UPDATE;
    IF l.accion IN ('descartar','copia') THEN
      CONTINUE WHEN d.stage <> 'lost' OR d.stage_changed_at IS DISTINCT FROM (l.antes->>'cerrado_en')::timestamptz;
      UPDATE deals SET stage = l.antes->>'stage', stage_changed_by = p_autor, updated_at = now() WHERE id = d.id;
      -- Los triggers completan fechas al cambiar de etapa: se dejan como estaban.
      UPDATE deals SET stage_changed_at = (l.antes->>'stage_changed_at')::timestamptz, lost_at = (l.antes->>'lost_at')::timestamptz,
        scheduled_at = (l.antes->>'scheduled_at')::timestamptz, visited_at = (l.antes->>'visited_at')::timestamptz,
        delivered_at = (l.antes->>'delivered_at')::timestamptz WHERE id = d.id;
      FOR v_tarea IN SELECT value::uuid FROM jsonb_array_elements_text(l.antes->'tareas') LOOP
        BEGIN
          UPDATE tasks SET status = 'pending', completed_at = NULL, completed_by = NULL WHERE id = v_tarea AND status = 'dismissed';
        EXCEPTION WHEN unique_violation THEN NULL;
        END;
      END LOOP;
      DELETE FROM contact_activities WHERE id = (l.antes->>'nota')::uuid AND automatic;
      IF l.accion = 'copia' THEN
        SELECT * INTO t FROM deals WHERE id = l.destino_id FOR UPDATE;
        IF FOUND THEN
          v_sumado := l.antes->>'sumado';
          IF v_sumado IS NOT NULL AND right(t.notes, length(v_sumado)) = v_sumado THEN
            UPDATE deals SET notes = CASE WHEN (l.antes->>'notas_vacias')::boolean THEN nullif(left(t.notes, length(t.notes) - length(v_sumado)), '')
              ELSE left(t.notes, length(t.notes) - length(v_sumado)) END WHERE id = t.id;
          END IF;
          IF (l.antes->>'meta')::boolean AND t.meta_ad_id IS NOT DISTINCT FROM d.meta_ad_id
             AND t.meta_campaign_id IS NOT DISTINCT FROM d.meta_campaign_id THEN
            UPDATE deals SET meta_campaign_id = NULL, meta_campaign_name = NULL, meta_adset_id = NULL, meta_adset_name = NULL,
              meta_ad_id = NULL, meta_ad_name = NULL, meta_placement = NULL, meta_site_source = NULL WHERE id = t.id;
          END IF;
        END IF;
      END IF;
    ELSIF l.accion = 'asignar' THEN
      CONTINUE WHEN d.assigned_to IS DISTINCT FROM (l.antes->>'asesor')::uuid
        OR d.stage_changed_at IS DISTINCT FROM (l.antes->>'stage_changed_at')::timestamptz
        OR d.scheduled_date IS DISTINCT FROM (l.antes->>'dia')::date
        OR EXISTS (SELECT 1 FROM tasks WHERE id = (l.antes->>'tarea')::uuid AND status <> 'pending');
      UPDATE deals SET assigned_to = NULL, updated_at = now() WHERE id = d.id;
      UPDATE tasks SET status = 'dismissed', completed_at = now(), completed_by = p_autor
       WHERE id = (l.antes->>'tarea')::uuid AND status = 'pending';
    END IF;
    UPDATE crm_limpieza SET deshecho_en = now(), deshecho_por = p_autor WHERE id = l.id;
    n := n + 1;
  END LOOP;
  RETURN n;
END;
$$;
REVOKE ALL ON FUNCTION public.crm_limpieza_aplicar(uuid, text, jsonb, uuid, text, uuid, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.crm_limpieza_deshacer(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crm_limpieza_aplicar(uuid, text, jsonb, uuid, text, uuid, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.crm_limpieza_deshacer(uuid, uuid) TO service_role;
GRANT ALL ON public.crm_limpieza TO service_role;
