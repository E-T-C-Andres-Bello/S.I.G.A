-- ============================================================================
-- Migración 00031: Postulación de Empresa por el Estudiante (Módulo 1.13)
-- Permite que un pasante de 6.º año postule una empresa del directorio o una
-- empresa nueva conseguida por cuenta propia, notificando a Coordinación de
-- Pasantías y Dirección para revisión y formalización.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.internship_company_proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id UUID NOT NULL REFERENCES public.enrollments(id) ON DELETE RESTRICT,
  student_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  existing_company_id UUID REFERENCES public.internship_companies(id) ON DELETE SET NULL,
  company_business_name TEXT NOT NULL,
  company_rif TEXT NOT NULL CHECK (company_rif ~ '^[VEJG][0-9]{7,10}$'),
  company_sector TEXT NOT NULL CHECK (company_sector IN ('telematica', 'aduanas', 'turismo', 'administracion')),
  company_parish_zone TEXT NOT NULL,
  company_address TEXT NOT NULL,
  company_contact_name TEXT NOT NULL,
  company_contact_email TEXT,
  company_contact_phone TEXT,
  department_name TEXT NOT NULL,
  company_tutor_name TEXT NOT NULL,
  company_tutor_role TEXT,
  company_tutor_email TEXT,
  company_tutor_phone TEXT,
  proposed_start_date DATE NOT NULL,
  proposed_end_date DATE NOT NULL,
  student_notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending_review' CHECK (
    status IN ('pending_review', 'changes_requested', 'approved', 'rejected')
  ),
  admin_feedback TEXT,
  reviewed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (proposed_end_date >= proposed_start_date)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_internship_company_proposals_open
  ON public.internship_company_proposals(enrollment_id)
  WHERE status IN ('pending_review', 'changes_requested');

CREATE INDEX IF NOT EXISTS idx_internship_company_proposals_student
  ON public.internship_company_proposals(student_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_internship_company_proposals_status
  ON public.internship_company_proposals(status, created_at DESC);

DROP TRIGGER IF EXISTS trg_internship_company_proposals_updated_at
  ON public.internship_company_proposals;
CREATE TRIGGER trg_internship_company_proposals_updated_at
  BEFORE UPDATE ON public.internship_company_proposals
  FOR EACH ROW
  WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION siga_internal.set_updated_at();

ALTER TABLE public.internship_company_proposals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS internship_company_proposals_select_own_or_admin
  ON public.internship_company_proposals;
CREATE POLICY internship_company_proposals_select_own_or_admin
  ON public.internship_company_proposals
  FOR SELECT TO authenticated
  USING (
    student_user_id = (SELECT siga_internal.current_user_id())
    OR siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'direccion', 'control_estudios'])
  );

DROP POLICY IF EXISTS internship_company_proposals_admin_manage
  ON public.internship_company_proposals;
CREATE POLICY internship_company_proposals_admin_manage
  ON public.internship_company_proposals
  FOR ALL TO authenticated
  USING (siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'direccion']))
  WITH CHECK (siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'direccion']));

GRANT SELECT ON public.internship_company_proposals TO authenticated;
GRANT ALL ON public.internship_company_proposals TO service_role;

-- RPC SECURITY DEFINER: Postular empresa (del directorio o nueva) y notificar a Coordinación
CREATE OR REPLACE FUNCTION public.siga_postular_empresa_pasantia(
  p_existing_company_id UUID DEFAULT NULL,
  p_company_business_name TEXT DEFAULT NULL,
  p_company_rif TEXT DEFAULT NULL,
  p_company_sector TEXT DEFAULT NULL,
  p_company_parish_zone TEXT DEFAULT NULL,
  p_company_address TEXT DEFAULT NULL,
  p_company_contact_name TEXT DEFAULT NULL,
  p_company_contact_email TEXT DEFAULT NULL,
  p_company_contact_phone TEXT DEFAULT NULL,
  p_department_name TEXT DEFAULT NULL,
  p_company_tutor_name TEXT DEFAULT NULL,
  p_company_tutor_role TEXT DEFAULT NULL,
  p_company_tutor_email TEXT DEFAULT NULL,
  p_company_tutor_phone TEXT DEFAULT NULL,
  p_proposed_start_date DATE DEFAULT NULL,
  p_proposed_end_date DATE DEFAULT NULL,
  p_student_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_student_name TEXT;
  v_enr RECORD;
  v_has_placement BOOLEAN := false;
  v_dir_company RECORD;
  v_business_name TEXT;
  v_rif TEXT;
  v_sector TEXT;
  v_zone TEXT;
  v_address TEXT;
  v_contact_name TEXT;
  v_contact_email TEXT;
  v_contact_phone TEXT;
  v_department TEXT := trim(COALESCE(p_department_name, ''));
  v_tutor_name TEXT := trim(COALESCE(p_company_tutor_name, ''));
  v_tutor_role TEXT := NULLIF(trim(COALESCE(p_company_tutor_role, '')), '');
  v_tutor_email TEXT := NULLIF(lower(trim(COALESCE(p_company_tutor_email, ''))), '');
  v_tutor_phone TEXT := NULLIF(trim(COALESCE(p_company_tutor_phone, '')), '');
  v_notes TEXT := NULLIF(trim(COALESCE(p_student_notes, '')), '');
  v_existing_open_id UUID;
  v_proposal_id UUID;
  v_is_update BOOLEAN := false;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Debes contar con una cuenta institucional verificada para postular tu empresa'
      USING ERRCODE = '42501';
  END IF;

  SELECT trim(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, ''))
    INTO v_student_name
    FROM public.users u
   WHERE u.id = v_actor_id
     AND u.deleted_at IS NULL
   LIMIT 1;

  SELECT e.id, e.grade_year
    INTO v_enr
    FROM public.enrollments e
    JOIN public.school_years sy ON sy.id = e.school_year_id
   WHERE e.student_user_id = v_actor_id
     AND e.deleted_at IS NULL
   ORDER BY sy.is_current DESC, sy.start_date DESC NULLS LAST, e.grade_year DESC
   LIMIT 1;

  IF NOT FOUND OR v_enr.grade_year <> 6 THEN
    RAISE EXCEPTION 'La postulación de empresa está habilitada únicamente para estudiantes de 6.º año'
      USING ERRCODE = '42501';
  END IF;

  SELECT EXISTS (
    SELECT 1
      FROM public.internship_placements ip
     WHERE ip.enrollment_id = v_enr.id
       AND ip.status IN ('active', 'completed')
  ) INTO v_has_placement;

  IF v_has_placement THEN
    RAISE EXCEPTION 'Ya cuentas con una empresa formalizada para tu práctica profesional'
      USING ERRCODE = '22023';
  END IF;

  IF p_existing_company_id IS NOT NULL THEN
    SELECT c.id, c.rif, c.business_name, c.sector, c.parish_zone, c.address,
           c.contact_name, c.contact_email, c.contact_phone
      INTO v_dir_company
      FROM public.internship_companies c
     WHERE c.id = p_existing_company_id
       AND c.is_active = true
     LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'La empresa seleccionada del directorio no está disponible'
        USING ERRCODE = '22023';
    END IF;

    v_business_name := v_dir_company.business_name;
    v_rif := v_dir_company.rif;
    v_sector := v_dir_company.sector;
    v_zone := v_dir_company.parish_zone;
    v_address := v_dir_company.address;
    v_contact_name := v_dir_company.contact_name;
    v_contact_email := v_dir_company.contact_email;
    v_contact_phone := v_dir_company.contact_phone;
  ELSE
    v_business_name := trim(COALESCE(p_company_business_name, ''));
    v_rif := upper(regexp_replace(trim(COALESCE(p_company_rif, '')), '[^A-Za-z0-9]', '', 'g'));
    v_sector := lower(trim(COALESCE(p_company_sector, '')));
    v_zone := trim(COALESCE(p_company_parish_zone, ''));
    v_address := trim(COALESCE(p_company_address, ''));
    v_contact_name := trim(COALESCE(p_company_contact_name, ''));
    v_contact_email := NULLIF(lower(trim(COALESCE(p_company_contact_email, ''))), '');
    v_contact_phone := NULLIF(trim(COALESCE(p_company_contact_phone, '')), '');

    IF length(v_business_name) < 3 OR length(v_business_name) > 160 THEN
      RAISE EXCEPTION 'Indica la razón social de la empresa (3 a 160 caracteres)'
        USING ERRCODE = '22023';
    END IF;

    IF v_rif !~ '^[VEJG][0-9]{7,10}$' THEN
      RAISE EXCEPTION 'El RIF de la empresa debe iniciar con J, G, V o E seguido de 7 a 10 dígitos'
        USING ERRCODE = '22023';
    END IF;

    IF v_sector NOT IN ('telematica', 'aduanas', 'turismo', 'administracion') THEN
      RAISE EXCEPTION 'Selecciona un sector empresarial válido'
        USING ERRCODE = '22023';
    END IF;

    IF length(v_zone) < 3 OR length(v_address) < 8 OR length(v_contact_name) < 3 THEN
      RAISE EXCEPTION 'Completa la parroquia/zona, dirección y persona de contacto de la empresa'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  IF length(v_department) < 2 OR length(v_department) > 140 THEN
    RAISE EXCEPTION 'Indica el departamento o área donde realizarás tus pasantías'
      USING ERRCODE = '22023';
  END IF;

  IF length(v_tutor_name) < 3 OR length(v_tutor_name) > 140 THEN
    RAISE EXCEPTION 'Indica el nombre completo del tutor empresarial'
      USING ERRCODE = '22023';
  END IF;

  IF p_proposed_start_date IS NULL OR p_proposed_end_date IS NULL OR p_proposed_end_date < p_proposed_start_date THEN
    RAISE EXCEPTION 'Las fechas tentativas de inicio y culminación no son válidas'
      USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('siga_company_proposal_' || v_enr.id::text));

  SELECT id
    INTO v_existing_open_id
    FROM public.internship_company_proposals
   WHERE enrollment_id = v_enr.id
     AND status IN ('pending_review', 'changes_requested')
   LIMIT 1;

  IF v_existing_open_id IS NOT NULL THEN
    v_is_update := true;
    UPDATE public.internship_company_proposals
       SET existing_company_id = p_existing_company_id,
           company_business_name = v_business_name,
           company_rif = v_rif,
           company_sector = v_sector,
           company_parish_zone = v_zone,
           company_address = v_address,
           company_contact_name = v_contact_name,
           company_contact_email = v_contact_email,
           company_contact_phone = v_contact_phone,
           department_name = v_department,
           company_tutor_name = v_tutor_name,
           company_tutor_role = v_tutor_role,
           company_tutor_email = v_tutor_email,
           company_tutor_phone = v_tutor_phone,
           proposed_start_date = p_proposed_start_date,
           proposed_end_date = p_proposed_end_date,
           student_notes = v_notes,
           status = 'pending_review',
           admin_feedback = NULL
     WHERE id = v_existing_open_id
    RETURNING id INTO v_proposal_id;
  ELSE
    INSERT INTO public.internship_company_proposals (
      enrollment_id,
      student_user_id,
      existing_company_id,
      company_business_name,
      company_rif,
      company_sector,
      company_parish_zone,
      company_address,
      company_contact_name,
      company_contact_email,
      company_contact_phone,
      department_name,
      company_tutor_name,
      company_tutor_role,
      company_tutor_email,
      company_tutor_phone,
      proposed_start_date,
      proposed_end_date,
      student_notes,
      status
    )
    VALUES (
      v_enr.id,
      v_actor_id,
      p_existing_company_id,
      v_business_name,
      v_rif,
      v_sector,
      v_zone,
      v_address,
      v_contact_name,
      v_contact_email,
      v_contact_phone,
      v_department,
      v_tutor_name,
      v_tutor_role,
      v_tutor_email,
      v_tutor_phone,
      p_proposed_start_date,
      p_proposed_end_date,
      v_notes,
      'pending_review'
    )
    RETURNING id INTO v_proposal_id;
  END IF;

  -- Notificar in-app a Coordinación de Pasantías y Dirección
  INSERT INTO public.notifications (
    recipient_user_id,
    category,
    title,
    body,
    action_url
  )
  SELECT DISTINCT ur.user_id,
         'pasantias',
         CASE
           WHEN v_is_update THEN 'Postulación de empresa actualizada'
           ELSE 'Nueva postulación de empresa para pasantías'
         END,
         COALESCE(NULLIF(v_student_name, ''), 'Un pasante de 6.º año')
           || ' postuló la empresa ' || v_business_name
           || ' (RIF ' || v_rif || ') · Dpto. ' || v_department || '.',
         '/pasantias'
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    JOIN public.users u ON u.id = ur.user_id
   WHERE ur.is_active = true
     AND r.is_active = true
     AND u.is_active = true
     AND u.deleted_at IS NULL
     AND r.code IN ('coordinador_pasantias', 'direccion');

  RETURN jsonb_build_object(
    'ok', true,
    'proposal_id', v_proposal_id,
    'status', 'pending_review',
    'is_update', v_is_update
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_postular_empresa_pasantia(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
  TEXT, TEXT, TEXT, TEXT, TEXT, DATE, DATE, TEXT
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.siga_postular_empresa_pasantia(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
  TEXT, TEXT, TEXT, TEXT, TEXT, DATE, DATE, TEXT
) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
