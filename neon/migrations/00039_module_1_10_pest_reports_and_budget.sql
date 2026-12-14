-- ============================================================================
-- S.I.G.A. — Migración 00039: Módulo 1.10 · Informes PDF PEST y Presupuesto
-- E.T.C. "Andrés Bello" (DEA OD01340701) | 1.º a 5.º año
-- Migración 100 % DDL puro (cero INSERTs).
-- Incluye:
--   1) Columna budget_json en public.socioproductive_projects
--   2) Tabla public.socioproductive_project_reports (Anteproyecto e Informe Final)
--      con versionamiento, almacenamiento privado e índices + RLS
--   3) RPCs SECURITY DEFINER: siga_pest_guardar_presupuesto,
--      siga_pest_registrar_informe y siga_pest_revisar_informe
-- ============================================================================

-- 1. PRESUPUESTO Y COSTOS (FACTIBILIDAD ECONÓMICA) EN PROYECTOS PEST
-- ----------------------------------------------------------------------------
ALTER TABLE public.socioproductive_projects
  ADD COLUMN IF NOT EXISTS budget_json JSONB NOT NULL
    DEFAULT '{"currency":"USD","fundingStrategy":"","sustainabilityPlan":"","items":[]}'::jsonb;

-- 2. VERSIONES DE INFORMES PDF (ANTEPROYECTO E INFORME FINAL)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.socioproductive_project_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.socioproductive_projects(id) ON DELETE CASCADE,
  document_kind TEXT NOT NULL CHECK (document_kind IN ('anteproyecto', 'informe_final')),
  version_number SMALLINT NOT NULL CHECK (version_number BETWEEN 1 AND 30),
  file_name TEXT NOT NULL CHECK (char_length(trim(file_name)) BETWEEN 3 AND 180),
  storage_key TEXT NOT NULL CHECK (
    storage_key ~* '^pest-reports/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/v[0-9]+-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$'
  ),
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 20971520),
  student_notes TEXT NOT NULL DEFAULT '' CHECK (char_length(student_notes) <= 600),
  review_status TEXT NOT NULL DEFAULT 'submitted' CHECK (
    review_status IN ('draft', 'submitted', 'changes_requested', 'approved')
  ),
  tutor_feedback TEXT CHECK (
    tutor_feedback IS NULL OR char_length(tutor_feedback) <= 1500
  ),
  uploaded_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  reviewed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_pest_reports_project_kind_version
  ON public.socioproductive_project_reports (project_id, document_kind, version_number)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS ix_pest_reports_project_kind_created
  ON public.socioproductive_project_reports (project_id, document_kind, created_at DESC)
  WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_pest_reports_updated_at ON public.socioproductive_project_reports;
CREATE TRIGGER trg_pest_reports_updated_at
  BEFORE UPDATE ON public.socioproductive_project_reports
  FOR EACH ROW
  WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION siga_internal.set_updated_at();

GRANT SELECT ON public.socioproductive_project_reports TO authenticated;
GRANT ALL ON public.socioproductive_project_reports TO service_role;

ALTER TABLE public.socioproductive_project_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pol_pest_reports_select ON public.socioproductive_project_reports;
CREATE POLICY pol_pest_reports_select
  ON public.socioproductive_project_reports
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND (SELECT siga_internal.can_view_pest_project(project_id))
  );

-- 3. FUNCIONES RPC SECURITY DEFINER
-- ----------------------------------------------------------------------------

-- 3.1 Guardar cuadro de presupuesto, costos y factibilidad económica
CREATE OR REPLACE FUNCTION public.siga_pest_guardar_presupuesto(
  p_project_id UUID,
  p_budget_json JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_project RECORD;
  v_can_edit BOOLEAN := false;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Se requiere una cuenta institucional verificada.' USING ERRCODE = '42501';
  END IF;

  IF p_budget_json IS NULL OR jsonb_typeof(p_budget_json) <> 'object' THEN
    RAISE EXCEPTION 'Formato de presupuesto inválido.' USING ERRCODE = '22023';
  END IF;

  SELECT *
    INTO v_project
    FROM public.socioproductive_projects sp
   WHERE sp.id = p_project_id
     AND sp.deleted_at IS NULL
   LIMIT 1;

  IF v_project IS NULL THEN
    RAISE EXCEPTION 'No se encontró el proyecto solicitado.' USING ERRCODE = 'P0002';
  END IF;

  v_can_edit := siga_internal.is_pest_tutor(p_project_id)
    OR siga_internal.is_coord_of_mencion(v_project.mencion_id)
    OR siga_internal.has_any_role(ARRAY['direccion'])
    OR (
      siga_internal.is_pest_member(p_project_id)
      AND v_project.approval_status IN ('proposed', 'active', 'changes_requested')
    );

  IF NOT v_can_edit THEN
    RAISE EXCEPTION 'No tienes permisos para actualizar el presupuesto de este proyecto.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.socioproductive_projects
     SET budget_json = p_budget_json,
         updated_at = now()
   WHERE id = p_project_id;

  RETURN jsonb_build_object('ok', true, 'projectId', p_project_id);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_pest_guardar_presupuesto(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_pest_guardar_presupuesto(UUID, JSONB) TO authenticated, service_role;

-- 3.2 Registrar versión PDF de Anteproyecto o Informe Final
CREATE OR REPLACE FUNCTION public.siga_pest_registrar_informe(
  p_project_id UUID,
  p_document_kind TEXT,
  p_file_name TEXT,
  p_storage_key TEXT,
  p_file_size_bytes INTEGER,
  p_student_notes TEXT DEFAULT '',
  p_submit_for_review BOOLEAN DEFAULT TRUE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_project RECORD;
  v_can_upload BOOLEAN := false;
  v_next_version SMALLINT;
  v_status TEXT;
  v_report_id UUID;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Se requiere una cuenta institucional verificada.' USING ERRCODE = '42501';
  END IF;

  IF p_document_kind NOT IN ('anteproyecto', 'informe_final') THEN
    RAISE EXCEPTION 'Tipo de informe inválido.' USING ERRCODE = '22023';
  END IF;

  SELECT *
    INTO v_project
    FROM public.socioproductive_projects sp
   WHERE sp.id = p_project_id
     AND sp.deleted_at IS NULL
   LIMIT 1;

  IF v_project IS NULL THEN
    RAISE EXCEPTION 'No se encontró el proyecto solicitado.' USING ERRCODE = 'P0002';
  END IF;

  IF v_project.approval_status = 'archived' THEN
    RAISE EXCEPTION 'Este proyecto está archivado y no admite nuevas entregas.' USING ERRCODE = '42501';
  END IF;

  v_can_upload := siga_internal.is_pest_tutor(p_project_id)
    OR siga_internal.is_coord_of_mencion(v_project.mencion_id)
    OR siga_internal.has_any_role(ARRAY['direccion'])
    OR siga_internal.is_pest_member(p_project_id);

  IF NOT v_can_upload THEN
    RAISE EXCEPTION 'No tienes permisos para subir entregas en este proyecto.' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtext('pest_report_' || p_project_id::text || '_' || p_document_kind)
  );

  SELECT (COALESCE(MAX(r.version_number), 0) + 1)::smallint
    INTO v_next_version
    FROM public.socioproductive_project_reports r
   WHERE r.project_id = p_project_id
     AND r.document_kind = p_document_kind
     AND r.deleted_at IS NULL;

  IF v_next_version > 30 THEN
    RAISE EXCEPTION 'Se alcanzó el límite máximo de 30 versiones para este documento.' USING ERRCODE = '22023';
  END IF;

  v_status := CASE WHEN COALESCE(p_submit_for_review, TRUE) THEN 'submitted' ELSE 'draft' END;

  INSERT INTO public.socioproductive_project_reports (
    project_id,
    document_kind,
    version_number,
    file_name,
    storage_key,
    file_size_bytes,
    student_notes,
    review_status,
    uploaded_by
  )
  VALUES (
    p_project_id,
    p_document_kind,
    v_next_version,
    left(trim(COALESCE(NULLIF(trim(p_file_name), ''), p_document_kind || '.pdf')), 180),
    trim(p_storage_key),
    p_file_size_bytes,
    left(trim(COALESCE(p_student_notes, '')), 600),
    v_status,
    v_actor_id
  )
  RETURNING id INTO v_report_id;

  IF v_status = 'submitted'
     AND v_project.tutor_user_id IS NOT NULL
     AND v_project.tutor_user_id <> v_actor_id THEN
    INSERT INTO public.notifications (recipient_user_id, category, title, body, action_url)
    VALUES (
      v_project.tutor_user_id,
      'lms_task',
      CASE
        WHEN p_document_kind = 'anteproyecto' THEN 'Nuevo Anteproyecto PEST por revisar'
        ELSE 'Nuevo Informe Final PEST por revisar'
      END,
      'El equipo de "' || left(v_project.title, 80) || '" subió la versión ' || v_next_version || '.',
      '/docente/proyectos'
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'report_id', v_report_id,
    'version_number', v_next_version,
    'review_status', v_status
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_pest_registrar_informe(UUID, TEXT, TEXT, TEXT, INTEGER, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_pest_registrar_informe(UUID, TEXT, TEXT, TEXT, INTEGER, TEXT, BOOLEAN) TO authenticated, service_role;

-- 3.3 Revisar (aprobar o solicitar ajustes) una versión PDF del informe
CREATE OR REPLACE FUNCTION public.siga_pest_revisar_informe(
  p_report_id UUID,
  p_review_status TEXT,
  p_tutor_feedback TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_row RECORD;
  v_can_review BOOLEAN := false;
  v_feedback_clean TEXT;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Se requiere una cuenta institucional verificada.' USING ERRCODE = '42501';
  END IF;

  IF p_review_status NOT IN ('approved', 'changes_requested') THEN
    RAISE EXCEPTION 'El veredicto de revisión debe ser aprobado o con ajustes.' USING ERRCODE = '22023';
  END IF;

  SELECT r.id,
         r.project_id,
         r.document_kind,
         r.version_number,
         sp.mencion_id,
         sp.title AS project_title
    INTO v_row
    FROM public.socioproductive_project_reports r
    JOIN public.socioproductive_projects sp ON sp.id = r.project_id
   WHERE r.id = p_report_id
     AND r.deleted_at IS NULL
     AND sp.deleted_at IS NULL
   LIMIT 1;

  IF v_row IS NULL THEN
    RAISE EXCEPTION 'No se encontró la versión de informe solicitada.' USING ERRCODE = 'P0002';
  END IF;

  v_can_review := siga_internal.is_pest_tutor(v_row.project_id)
    OR siga_internal.is_coord_of_mencion(v_row.mencion_id)
    OR siga_internal.has_any_role(ARRAY['direccion']);

  IF NOT v_can_review THEN
    RAISE EXCEPTION 'Solo el docente tutor, Coordinación de Mención o Dirección pueden revisar informes PDF.' USING ERRCODE = '42501';
  END IF;

  v_feedback_clean := NULLIF(left(trim(COALESCE(p_tutor_feedback, '')), 1500), '');

  UPDATE public.socioproductive_project_reports
     SET review_status = p_review_status,
         tutor_feedback = v_feedback_clean,
         reviewed_by = v_actor_id,
         reviewed_at = now(),
         updated_at = now()
   WHERE id = p_report_id;

  INSERT INTO public.notifications (recipient_user_id, category, title, body, action_url)
  SELECT pm.student_user_id,
         'lms_task',
         CASE
           WHEN p_review_status = 'approved' THEN
             CASE
               WHEN v_row.document_kind = 'anteproyecto' THEN 'Anteproyecto PEST aprobado'
               ELSE 'Informe Final PEST aprobado'
             END
           ELSE
             CASE
               WHEN v_row.document_kind = 'anteproyecto' THEN 'Ajustes solicitados en Anteproyecto'
               ELSE 'Ajustes solicitados en Informe Final'
             END
         END,
         COALESCE(
           left(v_feedback_clean, 150),
           'Tu docente tutor registró una revisión en la versión ' || v_row.version_number || ' de "' || left(v_row.project_title, 70) || '".'
         ),
         '/estudiante/proyectos'
    FROM public.socioproductive_project_members pm
   WHERE pm.project_id = v_row.project_id;

  RETURN jsonb_build_object(
    'ok', true,
    'report_id', p_report_id,
    'review_status', p_review_status
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_pest_revisar_informe(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_pest_revisar_informe(UUID, TEXT, TEXT) TO authenticated, service_role;
