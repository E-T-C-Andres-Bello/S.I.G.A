-- ============================================================================
-- S.I.G.A. — Migración 00030: Módulo 1.13 · Portal del Pasante (6.º Año · 1440 h)
-- DDL 100 % puro (sin INSERTs). Incluye:
--   1) Ampliación del límite de semanas en internship_weekly_logs (1..45 para 1440 h)
--   2) Catálogo dinámico de guías, manuales, formatos y checklist (internship_guide_resources)
--   3) Galería dinámica de logotipos y lineamientos de marca (internship_brand_assets)
--   4) Registro de cuotas diarias del Revisor Normativo IA (internship_ai_usage_logs)
--   5) Actualización de siga_get_dashboard_session_context() con current_grade_year
--   6) RPCs SECURITY DEFINER para bitácoras, borradores PDF y cuotas/resultados IA
-- ============================================================================

-- 1. Ampliar week_number en internship_weekly_logs (1..45 semanas)
DO $$
DECLARE
  v_constraint_name TEXT;
BEGIN
  FOR v_constraint_name IN
    SELECT con.conname
      FROM pg_constraint con
      JOIN pg_class rel ON rel.oid = con.conrelid
      JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
     WHERE nsp.nspname = 'public'
       AND rel.relname = 'internship_weekly_logs'
       AND con.contype = 'c'
       AND pg_get_constraintdef(con.oid) ILIKE '%week_number%'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.internship_weekly_logs DROP CONSTRAINT IF EXISTS %I',
      v_constraint_name
    );
  END LOOP;

  ALTER TABLE public.internship_weekly_logs
    ADD CONSTRAINT chk_internship_weekly_logs_week_number
    CHECK (week_number BETWEEN 1 AND 45);
END;
$$;

CREATE INDEX IF NOT EXISTS idx_internship_weekly_logs_placement_week
  ON public.internship_weekly_logs(placement_id, week_number);

CREATE INDEX IF NOT EXISTS idx_internship_reports_placement_version
  ON public.internship_reports(placement_id, version_number DESC);

-- 2. Catálogo dinámico de guías, normas, capítulos, formatos y checklist
CREATE TABLE IF NOT EXISTS public.internship_guide_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]{3,80}$'),
  resource_kind TEXT NOT NULL CHECK (
    resource_kind IN (
      'manual',
      'format_template',
      'report_chapter',
      'normative_rule',
      'checklist_phase'
    )
  ),
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 3 AND 180),
  subtitle TEXT,
  summary TEXT NOT NULL CHECK (length(trim(summary)) BETWEEN 10 AND 600),
  body_markdown TEXT,
  mencion_code TEXT CHECK (
    mencion_code IS NULL OR mencion_code IN ('TELEMATICA', 'ADUANAS', 'TURISMO')
  ),
  file_url TEXT,
  pdf_template_key TEXT CHECK (
    pdf_template_key IS NULL OR pdf_template_key IN (
      'manual_pasante',
      'caratula_portada',
      'planilla_postulacion',
      'control_horas',
      'carta_postulacion',
      'rubrica_evaluacion'
    )
  ),
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  display_order SMALLINT NOT NULL DEFAULT 10 CHECK (display_order >= 0),
  is_official_institution BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_internship_guide_resources_kind_order
  ON public.internship_guide_resources(resource_kind, display_order)
  WHERE is_active = true;

DROP TRIGGER IF EXISTS trg_internship_guide_resources_updated_at ON public.internship_guide_resources;
CREATE TRIGGER trg_internship_guide_resources_updated_at
  BEFORE UPDATE ON public.internship_guide_resources
  FOR EACH ROW
  WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION siga_internal.set_updated_at();

ALTER TABLE public.internship_guide_resources ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pol_internship_guide_resources_select ON public.internship_guide_resources;
CREATE POLICY pol_internship_guide_resources_select
  ON public.internship_guide_resources
  FOR SELECT TO authenticated
  USING (
    is_active = true
    AND (select siga_internal.is_verified_workspace())
  );

DROP POLICY IF EXISTS pol_internship_guide_resources_manage ON public.internship_guide_resources;
CREATE POLICY pol_internship_guide_resources_manage
  ON public.internship_guide_resources
  FOR ALL TO authenticated
  USING ((select siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'direccion'])))
  WITH CHECK ((select siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'direccion'])));

-- 3. Galería dinámica de logotipos y lineamientos de marca (Brand Guidelines)
CREATE TABLE IF NOT EXISTS public.internship_brand_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]{3,80}$'),
  entity_name TEXT NOT NULL CHECK (length(trim(entity_name)) BETWEEN 3 AND 160),
  asset_category TEXT NOT NULL CHECK (
    asset_category IN ('institucion', 'ministerio', 'sistema')
  ),
  variant_label TEXT NOT NULL CHECK (length(trim(variant_label)) BETWEEN 3 AND 160),
  file_url TEXT NOT NULL,
  file_format TEXT NOT NULL CHECK (file_format IN ('PNG', 'WEBP', 'SVG')),
  recommended_placement TEXT NOT NULL,
  usage_dos JSONB NOT NULL DEFAULT '[]'::jsonb,
  usage_donts JSONB NOT NULL DEFAULT '[]'::jsonb,
  palette_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  typography_notes TEXT,
  display_order SMALLINT NOT NULL DEFAULT 10 CHECK (display_order >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_internship_brand_assets_cat_order
  ON public.internship_brand_assets(asset_category, display_order)
  WHERE is_active = true;

DROP TRIGGER IF EXISTS trg_internship_brand_assets_updated_at ON public.internship_brand_assets;
CREATE TRIGGER trg_internship_brand_assets_updated_at
  BEFORE UPDATE ON public.internship_brand_assets
  FOR EACH ROW
  WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION siga_internal.set_updated_at();

ALTER TABLE public.internship_brand_assets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pol_internship_brand_assets_select ON public.internship_brand_assets;
CREATE POLICY pol_internship_brand_assets_select
  ON public.internship_brand_assets
  FOR SELECT TO authenticated
  USING (
    is_active = true
    AND (select siga_internal.is_verified_workspace())
  );

DROP POLICY IF EXISTS pol_internship_brand_assets_manage ON public.internship_brand_assets;
CREATE POLICY pol_internship_brand_assets_manage
  ON public.internship_brand_assets
  FOR ALL TO authenticated
  USING ((select siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'direccion'])))
  WITH CHECK ((select siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'direccion'])));

-- 4. Registro de cuotas diarias del Revisor Normativo IA
CREATE TABLE IF NOT EXISTS public.internship_ai_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  report_id UUID NOT NULL REFERENCES public.internship_reports(id) ON DELETE CASCADE,
  usage_date DATE NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Caracas')::date),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed')),
  error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_internship_ai_usage_user_date
  ON public.internship_ai_usage_logs(user_id, usage_date, status);

CREATE INDEX IF NOT EXISTS idx_internship_ai_usage_report_id
  ON public.internship_ai_usage_logs(report_id);

ALTER TABLE public.internship_ai_usage_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pol_internship_ai_usage_select ON public.internship_ai_usage_logs;
CREATE POLICY pol_internship_ai_usage_select
  ON public.internship_ai_usage_logs
  FOR SELECT TO authenticated
  USING (
    user_id = (select siga_internal.current_user_id())
    OR (select siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'direccion']))
  );

-- 5. Incluir current_grade_year en siga_get_dashboard_session_context()
CREATE OR REPLACE FUNCTION public.siga_get_dashboard_session_context()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_auth_uid UUID := auth.uid();
  v_auth_email TEXT := lower(trim(COALESCE(auth.jwt() ->> 'email', '')));
  v_user RECORD;
  v_primary_role TEXT;
  v_any_requires_workspace BOOLEAN := false;
  v_unread_count INTEGER := 0;
  v_current_grade_year SMALLINT := NULL;
BEGIN
  IF v_auth_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'not_enrolled');
  END IF;

  SELECT u.id,
         u.first_name,
         u.last_name,
         u.cedula,
         u.institutional_email,
         u.recovery_email,
         u.phone,
         u.access_tier,
         u.avatar_webp_url,
         u.is_active
    INTO v_user
    FROM public.users u
   WHERE u.auth_user_id = v_auth_uid
     AND u.deleted_at IS NULL
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'not_enrolled');
  END IF;

  IF NOT v_user.is_active OR v_user.access_tier = 'suspended' THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'account_suspended');
  END IF;

  IF v_user.access_tier <> 'provisional_cedula'
     AND v_auth_email !~* '^[^@\s]+@etcandresbello\.org$' THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'domain_not_allowed');
  END IF;

  SELECT (array_agg(r.code ORDER BY r.hierarchy_level DESC))[1],
         COALESCE(bool_or(r.requires_workspace), false)
    INTO v_primary_role,
         v_any_requires_workspace
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
   WHERE ur.user_id = v_user.id
     AND ur.is_active = true
     AND r.is_active = true
     AND r.code = ANY(ARRAY[
       'direccion',
       'control_estudios',
       'orientacion',
       'coordinador_pasantias',
       'coordinador_mencion',
       'biblioteca',
       'docente',
       'estudiante'
     ]);

  IF v_primary_role IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'role_missing');
  END IF;

  IF v_user.access_tier = 'provisional_cedula' AND v_any_requires_workspace THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'domain_not_allowed');
  END IF;

  SELECT count(*)::integer
    INTO v_unread_count
    FROM public.notifications n
   WHERE n.recipient_user_id = v_user.id
     AND n.is_read = false;

  IF v_primary_role = 'estudiante' THEN
    SELECT e.grade_year
      INTO v_current_grade_year
      FROM public.enrollments e
      JOIN public.school_years sy ON sy.id = e.school_year_id
     WHERE e.student_user_id = v_user.id
       AND e.deleted_at IS NULL
     ORDER BY sy.is_current DESC, sy.start_date DESC NULLS LAST, e.grade_year DESC
     LIMIT 1;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'internal_user_id', v_user.id,
    'first_name', v_user.first_name,
    'last_name', v_user.last_name,
    'cedula', v_user.cedula,
    'institutional_email', v_user.institutional_email,
    'recovery_email', v_user.recovery_email,
    'phone', v_user.phone,
    'access_tier', v_user.access_tier,
    'avatar_webp_url', v_user.avatar_webp_url,
    'primary_role', v_primary_role,
    'unread_notifications_count', COALESCE(v_unread_count, 0),
    'current_grade_year', v_current_grade_year
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_get_dashboard_session_context() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_get_dashboard_session_context() TO authenticated, service_role;

-- 6. RPC: Registrar o actualizar bitácora semanal de pasantía (solo 6.º año verified_workspace)
CREATE OR REPLACE FUNCTION public.siga_registrar_bitacora_pasantia(
  p_placement_id UUID,
  p_week_number SMALLINT,
  p_hours_logged NUMERIC,
  p_activities_summary TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_clean_summary TEXT := trim(COALESCE(p_activities_summary, ''));
  v_placement RECORD;
  v_existing RECORD;
  v_log_id UUID;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso institucional verificado requerido para registrar bitácoras'
      USING ERRCODE = '42501';
  END IF;

  IF p_week_number IS NULL OR p_week_number < 1 OR p_week_number > 45 THEN
    RAISE EXCEPTION 'El número de semana debe estar entre 1 y 45'
      USING ERRCODE = '22023';
  END IF;

  IF p_hours_logged IS NULL OR p_hours_logged < 1 OR p_hours_logged > 45 THEN
    RAISE EXCEPTION 'Las horas semanales deben estar entre 1 y 45'
      USING ERRCODE = '22023';
  END IF;

  IF length(v_clean_summary) < 20 OR length(v_clean_summary) > 2000 THEN
    RAISE EXCEPTION 'El resumen de actividades debe tener entre 20 y 2000 caracteres'
      USING ERRCODE = '22023';
  END IF;

  SELECT ip.id, ip.status, e.student_user_id, e.grade_year
    INTO v_placement
    FROM public.internship_placements ip
    JOIN public.enrollments e ON e.id = ip.enrollment_id
   WHERE ip.id = p_placement_id
     AND e.deleted_at IS NULL
   LIMIT 1;

  IF NOT FOUND OR v_placement.student_user_id <> v_actor_id THEN
    RAISE EXCEPTION 'No tienes autorización sobre esta asignación de pasantía'
      USING ERRCODE = '42501';
  END IF;

  IF v_placement.grade_year <> 6 THEN
    RAISE EXCEPTION 'El registro de bitácoras está habilitado únicamente para 6.º año'
      USING ERRCODE = '42501';
  END IF;

  IF v_placement.status NOT IN ('active', 'postulated') THEN
    RAISE EXCEPTION 'Tu pasantía no se encuentra en estado activo para registrar semanas'
      USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('siga_pasantia_log_' || p_placement_id::text || '_' || p_week_number::text));

  SELECT id, tutor_approved
    INTO v_existing
    FROM public.internship_weekly_logs
   WHERE placement_id = p_placement_id
     AND week_number = p_week_number
   LIMIT 1;

  IF FOUND THEN
    IF v_existing.tutor_approved THEN
      RAISE EXCEPTION 'Esta semana ya fue validada por tu tutor académico y no puede modificarse'
        USING ERRCODE = '42501';
    END IF;

    UPDATE public.internship_weekly_logs
       SET hours_logged = round(p_hours_logged::numeric, 1),
           activities_summary = v_clean_summary
     WHERE id = v_existing.id
    RETURNING id INTO v_log_id;
  ELSE
    INSERT INTO public.internship_weekly_logs (
      placement_id,
      week_number,
      hours_logged,
      activities_summary
    )
    VALUES (
      p_placement_id,
      p_week_number,
      round(p_hours_logged::numeric, 1),
      v_clean_summary
    )
    RETURNING id INTO v_log_id;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'log_id', v_log_id,
    'week_number', p_week_number,
    'hours_logged', round(p_hours_logged::numeric, 1)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_registrar_bitacora_pasantia(UUID, SMALLINT, NUMERIC, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_registrar_bitacora_pasantia(UUID, SMALLINT, NUMERIC, TEXT) TO authenticated, service_role;

-- 7. RPC: Registrar nuevo borrador PDF del Informe Final
CREATE OR REPLACE FUNCTION public.siga_registrar_borrador_informe_pasantia(
  p_placement_id UUID,
  p_file_storage_key TEXT,
  p_submit_for_review BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_key TEXT := trim(COALESCE(p_file_storage_key, ''));
  v_placement RECORD;
  v_next_version SMALLINT;
  v_report_id UUID;
  v_target_status TEXT := CASE WHEN COALESCE(p_submit_for_review, false) THEN 'submitted' ELSE 'draft' END;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso institucional verificado requerido para registrar informes'
      USING ERRCODE = '42501';
  END IF;

  IF v_key !~ '^pasantias/[0-9a-f-]{36}/v[0-9]+-[0-9a-f-]{36}\.pdf$' THEN
    RAISE EXCEPTION 'Ruta de documento PDF inválida'
      USING ERRCODE = '22023';
  END IF;

  SELECT ip.id, ip.status, e.student_user_id, e.grade_year
    INTO v_placement
    FROM public.internship_placements ip
    JOIN public.enrollments e ON e.id = ip.enrollment_id
   WHERE ip.id = p_placement_id
     AND e.deleted_at IS NULL
   LIMIT 1;

  IF NOT FOUND OR v_placement.student_user_id <> v_actor_id THEN
    RAISE EXCEPTION 'No tienes autorización sobre esta asignación de pasantía'
      USING ERRCODE = '42501';
  END IF;

  IF v_placement.grade_year <> 6 THEN
    RAISE EXCEPTION 'La carga de informes está habilitada únicamente para 6.º año'
      USING ERRCODE = '42501';
  END IF;

  IF v_placement.status NOT IN ('active', 'completed') THEN
    RAISE EXCEPTION 'Tu pasantía debe estar activa para cargar borradores del informe'
      USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('siga_pasantia_report_' || p_placement_id::text));

  SELECT (COALESCE(max(version_number), 0) + 1)::smallint
    INTO v_next_version
    FROM public.internship_reports
   WHERE placement_id = p_placement_id;

  PERFORM set_config('siga.internal_rpc', '1', true);

  INSERT INTO public.internship_reports (
    placement_id,
    version_number,
    file_path_or_drive_id,
    academic_status
  )
  VALUES (
    p_placement_id,
    v_next_version,
    v_key,
    v_target_status
  )
  RETURNING id INTO v_report_id;

  RETURN jsonb_build_object(
    'ok', true,
    'report_id', v_report_id,
    'version_number', v_next_version,
    'academic_status', v_target_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_registrar_borrador_informe_pasantia(UUID, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_registrar_borrador_informe_pasantia(UUID, TEXT, BOOLEAN) TO authenticated, service_role;

-- 8. RPCs de Cuota y Persistencia del Revisor Normativo IA (vía Neon Function -> n8n)
CREATE OR REPLACE FUNCTION public.siga_consume_internship_ai_quota(
  p_report_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_today DATE := (now() AT TIME ZONE 'America/Caracas')::date;
  v_daily_limit CONSTANT INTEGER := 10;
  v_used INTEGER := 0;
  v_ticket_id UUID;
  v_owner_id UUID;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RETURN jsonb_build_object('ok', false, 'code', 'unauthorized');
  END IF;

  SELECT e.student_user_id
    INTO v_owner_id
    FROM public.internship_reports ir
    JOIN public.internship_placements ip ON ip.id = ir.placement_id
    JOIN public.enrollments e ON e.id = ip.enrollment_id
   WHERE ir.id = p_report_id
     AND e.deleted_at IS NULL
     AND e.grade_year = 6
   LIMIT 1;

  IF v_owner_id IS NULL OR v_owner_id <> v_actor_id THEN
    RETURN jsonb_build_object('ok', false, 'code', 'forbidden');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('siga_internship_ai_quota_' || v_actor_id::text || '_' || v_today::text));

  SELECT count(*)::integer
    INTO v_used
    FROM public.internship_ai_usage_logs l
   WHERE l.user_id = v_actor_id
     AND l.usage_date = v_today
     AND (
       l.status = 'completed'
       OR (l.status = 'pending' AND l.created_at > now() - interval '3 minutes')
     );

  IF v_used >= v_daily_limit THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'quota_exceeded',
      'remaining_today', 0,
      'daily_limit', v_daily_limit
    );
  END IF;

  INSERT INTO public.internship_ai_usage_logs (user_id, report_id, usage_date, status)
  VALUES (v_actor_id, p_report_id, v_today, 'pending')
  RETURNING id INTO v_ticket_id;

  RETURN jsonb_build_object(
    'ok', true,
    'ticket_id', v_ticket_id,
    'usage_date', v_today,
    'remaining_today', GREATEST(0, v_daily_limit - (v_used + 1)),
    'daily_limit', v_daily_limit
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_consume_internship_ai_quota(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_consume_internship_ai_quota(UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.siga_service_verify_internship_ai_ticket(
  p_ticket_id UUID,
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_row RECORD;
BEGIN
  SELECT id, user_id, report_id, status, created_at
    INTO v_row
    FROM public.internship_ai_usage_logs
   WHERE id = p_ticket_id
     AND user_id = p_user_id
   LIMIT 1;

  IF NOT FOUND OR v_row.status <> 'pending' OR v_row.created_at < now() - interval '5 minutes' THEN
    RETURN jsonb_build_object('ok', false);
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'ticket_id', v_row.id,
    'report_id', v_row.report_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_service_verify_internship_ai_ticket(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.siga_service_verify_internship_ai_ticket(UUID, UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.siga_finish_internship_ai_usage(
  p_ticket_id UUID,
  p_report_id UUID,
  p_status TEXT,
  p_review_json JSONB DEFAULT NULL,
  p_error_code TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF p_status NOT IN ('completed', 'failed') THEN
    RAISE EXCEPTION 'Estado de cuota IA inválido' USING ERRCODE = '22023';
  END IF;

  UPDATE public.internship_ai_usage_logs
     SET status = p_status,
         error_code = p_error_code,
         finished_at = now()
   WHERE id = p_ticket_id;

  IF p_status = 'completed' AND p_review_json IS NOT NULL AND p_report_id IS NOT NULL THEN
    PERFORM set_config('siga.internal_rpc', '1', true);

    UPDATE public.internship_reports
       SET ai_normative_review = p_review_json,
           academic_status = CASE
             WHEN academic_status = 'draft' THEN 'ai_reviewed'
             ELSE academic_status
           END
     WHERE id = p_report_id;
  END IF;

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.siga_finish_internship_ai_usage(UUID, UUID, TEXT, JSONB, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.siga_finish_internship_ai_usage(UUID, UUID, TEXT, JSONB, TEXT) TO service_role;

NOTIFY pgrst, 'reload schema';
