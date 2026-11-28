-- ============================================================================
-- S.I.G.A. — Migración 00025: Eliminación definitiva del módulo de Biblioteca
-- Escolar (fuera de alcance).
-- (100 % DDL pura — cero INSERTs de datos, catálogos ni credenciales)
-- Motor: Neon PostgreSQL 18+ | Código DEA: OD01340701
-- ============================================================================

-- 1. ELIMINAR RPC Y TABLAS DE BIBLIOTECA
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.siga_devolver_prestamo_biblioteca(UUID);
DROP TABLE IF EXISTS public.library_loans CASCADE;
DROP TABLE IF EXISTS public.library_items CASCADE;

-- 2. ACTUALIZAR POLÍTICAS RLS DE `official_documents` SIN EL ROL `biblioteca`
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS pol_official_documents_select ON public.official_documents;
CREATE POLICY pol_official_documents_select ON public.official_documents
  FOR SELECT TO authenticated
  USING (
    student_user_id = (select siga_internal.current_user_id())
    OR (select siga_internal.has_any_role(ARRAY['direccion', 'control_estudios', 'coordinador_pasantias']))
  );

DROP POLICY IF EXISTS pol_official_documents_insert ON public.official_documents;
CREATE POLICY pol_official_documents_insert ON public.official_documents
  FOR INSERT TO authenticated
  WITH CHECK (
    (select siga_internal.has_any_role(ARRAY['direccion', 'control_estudios', 'coordinador_pasantias']))
  );

-- Retirar `solvencia_biblioteca` del CHECK de `document_type` si no existen registros históricos de ese tipo
DO $$
DECLARE
  v_constraint_name TEXT;
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM public.official_documents
     WHERE document_type = 'solvencia_biblioteca'
  ) THEN
    FOR v_constraint_name IN
      SELECT con.conname
        FROM pg_constraint con
       WHERE con.conrelid = 'public.official_documents'::regclass
         AND con.contype = 'c'
         AND pg_get_constraintdef(con.oid) ILIKE '%document_type%'
    LOOP
      EXECUTE format(
        'ALTER TABLE public.official_documents DROP CONSTRAINT IF EXISTS %I',
        v_constraint_name
      );
    END LOOP;

    ALTER TABLE public.official_documents
      ADD CONSTRAINT chk_official_documents_document_type
      CHECK (
        document_type IN (
          'boletin_momento',
          'constancia_estudio',
          'constancia_inscripcion',
          'certificacion_notas',
          'carta_postulacion_pasantia',
          'carta_aceptacion_pasantia',
          'solvencia_institucional'
        )
      );
  END IF;
END;
$$;

-- 3. ACTUALIZAR VERIFICADOR DE CARNET QR SIN EL ROL `biblioteca`
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.siga_verificar_token_carnet(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_parts TEXT[];
  v_payload_json JSONB;
  v_uid UUID;
  v_exp BIGINT;
  v_now_epoch BIGINT := floor(extract(epoch FROM now()))::BIGINT;
  v_user RECORD;
  v_expected_sig TEXT;
  v_grade_year SMALLINT;
  v_enrollment_status TEXT;
  v_section_letter TEXT;
  v_mencion_name TEXT;
  v_school_year_name TEXT;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.has_any_role(
    ARRAY['docente', 'control_estudios', 'direccion', 'coordinador_mencion', 'orientacion', 'coordinador_pasantias']
  ) THEN
    RAISE EXCEPTION 'Solo personal institucional autorizado puede validar carnets QR'
      USING ERRCODE = '42501';
  END IF;

  IF p_token IS NULL OR p_token !~ '^SIGAQR1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$' THEN
    RETURN jsonb_build_object('valid', false, 'status', 'invalid_format');
  END IF;

  v_parts := string_to_array(p_token, '.');

  BEGIN
    v_payload_json := convert_from(siga_internal.base64url_decode(v_parts[2]), 'UTF8')::jsonb;
    v_uid := (v_payload_json ->> 'uid')::UUID;
    v_exp := (v_payload_json ->> 'exp')::BIGINT;
  EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('valid', false, 'status', 'malformed_payload');
  END;

  IF v_uid IS NULL OR v_exp IS NULL THEN
    RETURN jsonb_build_object('valid', false, 'status', 'malformed_payload');
  END IF;

  SELECT u.id, u.cedula, u.first_name, u.last_name, u.institutional_email,
         u.avatar_webp_url, u.qr_token_secret, u.access_tier, u.is_active
    INTO v_user
    FROM public.users u
   WHERE u.id = v_uid
     AND u.deleted_at IS NULL;

  IF NOT FOUND OR NOT v_user.is_active OR v_user.access_tier <> 'verified_workspace' THEN
    RETURN jsonb_build_object('valid', false, 'status', 'user_inactive');
  END IF;

  v_expected_sig := siga_internal.base64url_encode(
    extensions.hmac(
      convert_to(v_parts[2], 'UTF8'),
      convert_to(v_user.qr_token_secret::text, 'UTF8'),
      'sha256'
    )
  );

  IF extensions.digest(convert_to(v_expected_sig, 'UTF8'), 'sha256')
     IS DISTINCT FROM extensions.digest(convert_to(v_parts[3], 'UTF8'), 'sha256') THEN
    RETURN jsonb_build_object('valid', false, 'status', 'invalid_signature');
  END IF;

  IF v_exp < v_now_epoch THEN
    RETURN jsonb_build_object('valid', false, 'status', 'expired');
  END IF;

  SELECT e.grade_year,
         e.enrollment_status,
         s.section_letter,
         m.name,
         sy.name
    INTO v_grade_year,
         v_enrollment_status,
         v_section_letter,
         v_mencion_name,
         v_school_year_name
    FROM public.enrollments e
    JOIN public.school_years sy ON sy.id = e.school_year_id
    JOIN public.sections s ON s.id = e.section_id
    JOIN public.menciones m ON m.id = e.mencion_id
   WHERE e.student_user_id = v_user.id
     AND e.deleted_at IS NULL
   ORDER BY sy.is_current DESC, e.created_at DESC
   LIMIT 1;

  RETURN jsonb_build_object(
    'valid', true,
    'status', 'active',
    'expires_at', to_timestamp(v_exp),
    'student', jsonb_build_object(
      'id', v_user.id,
      'full_name', trim(v_user.first_name || ' ' || v_user.last_name),
      'cedula', v_user.cedula,
      'avatar_webp_url', v_user.avatar_webp_url,
      'grade_year', v_grade_year,
      'section_letter', v_section_letter,
      'mencion_name', v_mencion_name,
      'school_year_name', v_school_year_name,
      'enrollment_status', v_enrollment_status
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_verificar_token_carnet(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_verificar_token_carnet(TEXT) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
