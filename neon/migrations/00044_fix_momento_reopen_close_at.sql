-- ============================================================================
-- S.I.G.A. — Corrección de reapertura de Momentos Pedagógicos (DDL puro)
-- Al reabrir un momento (`status = 'open'`), limpia una fecha previa de cierre
-- (`grade_entry_close_at <= now()`) para que los docentes puedan volver a
-- cargar calificaciones sin quedar bloqueados en modo de solo lectura.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.siga_gestionar_momento_estado(
  p_momento_id UUID,
  p_new_status TEXT,
  p_reason TEXT DEFAULT NULL::TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_prev_status TEXT;
  v_audit_action TEXT;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso denegado: sesión institucional verificada requerida' USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['control_estudios', 'subdirector_academico', 'direccion']) THEN
    RAISE EXCEPTION 'Acceso denegado: requiere rol de Control de Estudios, Subdirección Académica o Dirección' USING ERRCODE = '42501';
  END IF;

  IF p_new_status NOT IN ('scheduled', 'open', 'locked', 'closed') THEN
    RAISE EXCEPTION 'Estado de momento inválido' USING ERRCODE = '22023';
  END IF;

  SELECT status INTO v_prev_status
    FROM public.momentos
   WHERE id = p_momento_id
   FOR UPDATE;

  IF v_prev_status IS NULL THEN
    RAISE EXCEPTION 'Momento pedagógico no encontrado' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.momentos
     SET status = p_new_status,
         grade_entry_open_at = CASE
           WHEN p_new_status = 'open' AND grade_entry_open_at IS NULL THEN now()
           ELSE grade_entry_open_at
         END,
         grade_entry_close_at = CASE
           WHEN p_new_status IN ('locked', 'closed') THEN now()
           WHEN p_new_status = 'open'
            AND grade_entry_close_at IS NOT NULL
            AND grade_entry_close_at <= now() THEN NULL
           ELSE grade_entry_close_at
         END
   WHERE id = p_momento_id;

  v_audit_action := CASE
    WHEN p_new_status = 'open' AND v_prev_status IN ('locked', 'closed') THEN 'reopen_moment'
    WHEN p_new_status IN ('locked', 'closed') THEN 'lock_moment'
    ELSE 'update'
  END;

  INSERT INTO public.grade_audit_logs (
    target_table, target_record_id, actor_user_id, action, previous_value, new_value, reason
  ) VALUES (
    'momentos',
    p_momento_id,
    v_actor_id,
    v_audit_action,
    jsonb_build_object('status', v_prev_status),
    jsonb_build_object('status', p_new_status),
    COALESCE(NULLIF(trim(p_reason), ''), 'Cambio de estado de momento desde supervisión académica')
  );

  RETURN jsonb_build_object('ok', true, 'momentoId', p_momento_id, 'status', p_new_status);
END;
$function$;

REVOKE ALL ON FUNCTION public.siga_gestionar_momento_estado(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_gestionar_momento_estado(UUID, TEXT, TEXT) TO authenticated, service_role;
