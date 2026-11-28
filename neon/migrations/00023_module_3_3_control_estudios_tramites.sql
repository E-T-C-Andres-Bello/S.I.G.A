-- ============================================================================
-- S.I.G.A. — Migración 00023: Módulo 3.3 Control de Estudios (Trámites y
-- Documentos Oficiales Verificables QR en todo el ecosistema)
-- (100 % DDL pura — cero INSERTs de datos, catálogos ni credenciales)
-- Motor: Neon PostgreSQL 18+ | Código DEA: OD01340701
-- ============================================================================

-- 1. EVOLUCIÓN DE ESQUEMA EN `student_requests` Y `official_documents`
-- ----------------------------------------------------------------------------
ALTER TABLE public.student_requests
  ADD COLUMN IF NOT EXISTS resolution_note TEXT;

ALTER TABLE public.official_documents
  ADD COLUMN IF NOT EXISTS revocation_reason TEXT;

ALTER TABLE public.official_documents
  ADD COLUMN IF NOT EXISTS revoked_by UUID REFERENCES public.users(id) ON DELETE SET NULL;

-- Ampliar de forma idempotente el CHECK de `document_type` para incluir `solvencia_institucional`
DO $$
DECLARE
  v_constraint_name TEXT;
BEGIN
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
        'solvencia_biblioteca',
        'solvencia_institucional'
      )
    );
END;
$$;

-- 2. ÍNDICES PARA COLA ADMINISTRATIVA SLA Y REGISTRO DOCUMENTAL
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_student_requests_admin_queue
  ON public.student_requests(status, sla_entered_at ASC);

CREATE INDEX IF NOT EXISTS idx_student_requests_created_desc
  ON public.student_requests(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_official_documents_issued_desc
  ON public.official_documents(issued_at DESC);

CREATE INDEX IF NOT EXISTS idx_official_documents_status_issued
  ON public.official_documents(status, issued_at DESC);

CREATE INDEX IF NOT EXISTS idx_official_documents_revoked_by
  ON public.official_documents(revoked_by)
  WHERE revoked_by IS NOT NULL;

-- 3. ACTUALIZACIÓN DE `siga_crear_solicitud_estudiante`: ALERTA IN-APP A SECRETARÍA
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.siga_crear_solicitud_estudiante(
  p_request_type TEXT,
  p_reason TEXT DEFAULT NULL,
  p_client_request_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_enrollment_id UUID;
  v_clean_reason TEXT := NULLIF(trim(COALESCE(p_reason, '')), '');
  v_existing RECORD;
  v_created RECORD;
  v_student_name TEXT;
  v_request_label TEXT;
  v_ref_code TEXT;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Sesión institucional requerida' USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['estudiante']) THEN
    RAISE EXCEPTION 'Solo los estudiantes pueden generar trámites estudiantiles'
      USING ERRCODE = '42501';
  END IF;

  IF p_request_type IS NULL OR p_request_type NOT IN (
    'constancia_estudio',
    'constancia_inscripcion',
    'solvencia',
    'revision_notas',
    'activacion_workspace'
  ) THEN
    RAISE EXCEPTION 'Tipo de trámite no permitido' USING ERRCODE = '22023';
  END IF;

  IF p_request_type <> 'activacion_workspace' AND NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Activa primero tu cuenta @etcandresbello.org para solicitar constancias o revisiones académicas'
      USING ERRCODE = '42501';
  END IF;

  IF p_client_request_id IS NOT NULL THEN
    SELECT sr.id, sr.request_type, sr.status, sr.reason, sr.created_at
      INTO v_existing
      FROM public.student_requests sr
     WHERE sr.client_request_id = p_client_request_id
       AND sr.student_user_id = v_actor_id;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'success', true,
        'idempotent', true,
        'request', row_to_json(v_existing)
      );
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.student_requests sr
     WHERE sr.student_user_id = v_actor_id
       AND sr.request_type = p_request_type
       AND sr.status IN ('pending', 'in_review')
  ) THEN
    RAISE EXCEPTION 'Ya tienes una solicitud activa de este mismo tipo en proceso'
      USING ERRCODE = '23505';
  END IF;

  SELECT e.id
    INTO v_enrollment_id
    FROM public.enrollments e
    JOIN public.school_years sy ON sy.id = e.school_year_id
   WHERE e.student_user_id = v_actor_id
     AND e.deleted_at IS NULL
   ORDER BY sy.is_current DESC, e.created_at DESC
   LIMIT 1;

  IF p_request_type <> 'activacion_workspace' AND v_enrollment_id IS NULL THEN
    RAISE EXCEPTION 'Debes contar con una matrícula activa para emitir solicitudes académicas'
      USING ERRCODE = '22023';
  END IF;

  IF p_request_type = 'revision_notas' AND (v_clean_reason IS NULL OR length(v_clean_reason) < 10) THEN
    RAISE EXCEPTION 'Indica el motivo y la asignatura de la revisión (mínimo 10 caracteres)'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.student_requests (
    student_user_id,
    enrollment_id,
    request_type,
    reason,
    client_request_id
  )
  VALUES (
    v_actor_id,
    v_enrollment_id,
    p_request_type,
    v_clean_reason,
    p_client_request_id
  )
  RETURNING id, request_type, status, reason, sla_entered_at, created_at
    INTO v_created;

  -- Notificación in-app inmediata al personal de Control de Estudios
  SELECT trim(u.first_name || ' ' || u.last_name)
    INTO v_student_name
    FROM public.users u
   WHERE u.id = v_actor_id;

  v_request_label := CASE p_request_type
    WHEN 'constancia_estudio' THEN 'Constancia de Estudio'
    WHEN 'constancia_inscripcion' THEN 'Constancia de Inscripción'
    WHEN 'solvencia' THEN 'Solvencia Institucional'
    WHEN 'revision_notas' THEN 'Revisión Formal de Calificación'
    WHEN 'activacion_workspace' THEN 'Activación de Cuenta Institucional'
    ELSE 'Solicitud Estudiantil'
  END;

  v_ref_code := 'TRM-' || upper(left(v_created.id::text, 8));

  INSERT INTO public.notifications (
    recipient_user_id,
    category,
    title,
    body,
    action_url
  )
  SELECT DISTINCT
         u.id,
         'request_status',
         'Nuevo trámite: ' || v_request_label,
         COALESCE(v_student_name, 'Un estudiante') || ' registró la solicitud ' || v_ref_code || '.',
         '/control-estudios/tramites'
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    JOIN public.users u ON u.id = ur.user_id
   WHERE ur.is_active = true
     AND ur.valid_from <= CURRENT_DATE
     AND (ur.valid_until IS NULL OR ur.valid_until >= CURRENT_DATE)
     AND r.code = 'control_estudios'
     AND u.is_active = true
     AND u.deleted_at IS NULL
     AND u.id <> v_actor_id;

  RETURN jsonb_build_object(
    'success', true,
    'idempotent', false,
    'request', row_to_json(v_created)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_crear_solicitud_estudiante(TEXT, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_crear_solicitud_estudiante(TEXT, TEXT, UUID) TO authenticated, service_role;

-- 4. RPC ADMINISTRATIVO: GESTIONAR / RESOLVER SOLICITUD ESTUDIANTIL
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.siga_gestionar_solicitud_estudiante(
  p_request_id UUID,
  p_next_status TEXT,
  p_resolution_note TEXT DEFAULT NULL,
  p_institutional_email TEXT DEFAULT NULL,
  p_issue_document BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_req public.student_requests%ROWTYPE;
  v_student RECORD;
  v_enr RECORD;
  v_clean_note TEXT := NULLIF(trim(COALESCE(p_resolution_note, '')), '');
  v_clean_email TEXT := NULLIF(lower(trim(COALESCE(p_institutional_email, ''))), '');
  v_doc_id UUID;
  v_doc_type TEXT;
  v_verification_code TEXT;
  v_doc_hash TEXT;
  v_payload_snapshot JSONB;
  v_issued_doc RECORD;
  v_request_label TEXT;
  v_ref_code TEXT;
  v_notif_title TEXT;
  v_notif_body TEXT;
  v_notif_url TEXT;
  v_updated_req RECORD;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Sesión institucional verificada requerida' USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['control_estudios', 'direccion']) THEN
    RAISE EXCEPTION 'Solo Control de Estudios o Dirección puede gestionar trámites estudiantiles'
      USING ERRCODE = '42501';
  END IF;

  IF p_request_id IS NULL THEN
    RAISE EXCEPTION 'Identificador de trámite inválido' USING ERRCODE = '22023';
  END IF;

  IF p_next_status IS NULL OR p_next_status NOT IN ('in_review', 'approved', 'rejected', 'delivered') THEN
    RAISE EXCEPTION 'Estado destino de trámite no permitido' USING ERRCODE = '22023';
  END IF;

  IF v_clean_note IS NOT NULL AND length(v_clean_note) > 800 THEN
    RAISE EXCEPTION 'La observación oficial no puede superar los 800 caracteres'
      USING ERRCODE = '22023';
  END IF;

  SELECT *
    INTO v_req
    FROM public.student_requests sr
   WHERE sr.id = p_request_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La solicitud indicada no existe o fue retirada por el estudiante'
      USING ERRCODE = 'P0002';
  END IF;

  -- Validar matriz estricta de transiciones de estado
  IF NOT (
    (v_req.status = 'pending' AND p_next_status IN ('in_review', 'approved', 'rejected'))
    OR (v_req.status = 'in_review' AND p_next_status IN ('approved', 'rejected'))
    OR (v_req.status = 'approved' AND p_next_status = 'delivered')
  ) THEN
    RAISE EXCEPTION 'No es posible cambiar este trámite del estado actual al estado solicitado'
      USING ERRCODE = '22023';
  END IF;

  IF p_next_status = 'rejected' AND (v_clean_note IS NULL OR length(v_clean_note) < 6) THEN
    RAISE EXCEPTION 'Debes indicar el motivo del rechazo (mínimo 6 caracteres)'
      USING ERRCODE = '22023';
  END IF;

  IF p_next_status = 'approved'
     AND v_req.request_type = 'revision_notas'
     AND (v_clean_note IS NULL OR length(v_clean_note) < 6) THEN
    RAISE EXCEPTION 'Indica la respuesta oficial de la revisión de calificación (mínimo 6 caracteres)'
      USING ERRCODE = '22023';
  END IF;

  SELECT u.id, u.first_name, u.last_name, u.cedula, u.institutional_email, u.access_tier
    INTO v_student
    FROM public.users u
   WHERE u.id = v_req.student_user_id
     AND u.deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El expediente del estudiante solicitante no se encuentra activo'
      USING ERRCODE = 'P0002';
  END IF;

  -- Si es activación Workspace y se indica correo @etcandresbello.org, asignarlo/confirmarlo sin saltar OAuth
  IF p_next_status = 'approved'
     AND v_req.request_type = 'activacion_workspace'
     AND v_clean_email IS NOT NULL THEN
    IF v_clean_email !~* '^[a-z0-9._%+-]+@etcandresbello\.org$' THEN
      RAISE EXCEPTION 'El correo institucional debe pertenecer al dominio @etcandresbello.org'
        USING ERRCODE = '22023';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM public.users u2
       WHERE lower(u2.institutional_email) = v_clean_email
         AND u2.id <> v_student.id
         AND u2.deleted_at IS NULL
    ) THEN
      RAISE EXCEPTION 'Ese correo institucional ya se encuentra asignado a otra persona'
        USING ERRCODE = '23505';
    END IF;

    PERFORM set_config('siga.internal_rpc', '1', true);

    UPDATE public.users
       SET institutional_email = v_clean_email
     WHERE id = v_student.id
       AND deleted_at IS NULL;
  END IF;

  -- Emisión automática atómica de documento oficial QR cuando aplica
  v_doc_id := v_req.official_document_id;

  IF p_next_status = 'approved'
     AND COALESCE(p_issue_document, true) = true
     AND v_doc_id IS NULL
     AND v_req.request_type IN ('constancia_estudio', 'constancia_inscripcion', 'solvencia') THEN

    v_doc_type := CASE v_req.request_type
      WHEN 'constancia_estudio' THEN 'constancia_estudio'
      WHEN 'constancia_inscripcion' THEN 'constancia_inscripcion'
      WHEN 'solvencia' THEN 'solvencia_institucional'
      ELSE NULL
    END;

    SELECT e.grade_year,
           e.enrollment_status,
           s.section_letter,
           m.name AS mencion_name,
           sy.name AS school_year_name,
           sy.code AS school_year_code
      INTO v_enr
      FROM public.enrollments e
      JOIN public.school_years sy ON sy.id = e.school_year_id
      LEFT JOIN public.sections s ON s.id = e.section_id
      LEFT JOIN public.menciones m ON m.id = e.mencion_id
     WHERE (
       (v_req.enrollment_id IS NOT NULL AND e.id = v_req.enrollment_id)
       OR (v_req.enrollment_id IS NULL AND e.student_user_id = v_student.id AND e.deleted_at IS NULL)
     )
     ORDER BY sy.is_current DESC, e.created_at DESC
     LIMIT 1;

    v_verification_code :=
      'SIGA-' ||
      to_char(now() AT TIME ZONE 'America/Caracas', 'YYYY') ||
      '-' ||
      upper(encode(extensions.gen_random_bytes(4), 'hex'));

    v_ref_code := 'TRM-' || upper(left(v_req.id::text, 8));

    v_payload_snapshot := jsonb_strip_nulls(
      jsonb_build_object(
        'estudiante', trim(v_student.first_name || ' ' || v_student.last_name),
        'institucion', 'E.T.C. "Andrés Bello"',
        'codigo_dea', 'OD01340701',
        'periodo_escolar', COALESCE(v_enr.school_year_name, 'Período vigente'),
        'anio_escolar', CASE WHEN v_enr.grade_year IS NOT NULL THEN v_enr.grade_year::text || '.º Año' ELSE NULL END,
        'mencion', v_enr.mencion_name,
        'seccion', v_enr.section_letter,
        'referencia_tramite', v_ref_code,
        'observacion_oficial', v_clean_note
      )
    );

    v_doc_hash := encode(
      extensions.digest(
        convert_to(
          v_verification_code || '|' ||
          v_doc_type || '|' ||
          v_student.id::text || '|' ||
          v_payload_snapshot::text || '|' ||
          extract(epoch FROM now())::text,
          'UTF8'
        ),
        'sha256'
      ),
      'hex'
    );

    INSERT INTO public.official_documents (
      verification_code,
      document_hash,
      document_type,
      student_user_id,
      issued_by,
      payload_snapshot,
      status
    )
    VALUES (
      v_verification_code,
      v_doc_hash,
      v_doc_type,
      v_student.id,
      v_actor_id,
      v_payload_snapshot,
      'valid'
    )
    RETURNING id, verification_code, document_hash, document_type, status, issued_at, payload_snapshot
      INTO v_issued_doc;

    v_doc_id := v_issued_doc.id;
  END IF;

  UPDATE public.student_requests
     SET status = p_next_status,
         resolved_at = CASE
           WHEN p_next_status IN ('approved', 'rejected', 'delivered') THEN COALESCE(resolved_at, now())
           ELSE resolved_at
         END,
         resolved_by = CASE
           WHEN p_next_status IN ('approved', 'rejected', 'delivered') THEN v_actor_id
           ELSE resolved_by
         END,
         resolution_note = COALESCE(v_clean_note, resolution_note),
         official_document_id = COALESCE(v_doc_id, official_document_id)
   WHERE id = v_req.id
  RETURNING id, request_type, status, reason, resolution_note, official_document_id, resolved_at, updated_at
    INTO v_updated_req;

  -- Notificación in-app al estudiante solicitante
  v_request_label := CASE v_req.request_type
    WHEN 'constancia_estudio' THEN 'Constancia de Estudio'
    WHEN 'constancia_inscripcion' THEN 'Constancia de Inscripción'
    WHEN 'solvencia' THEN 'Solvencia Institucional'
    WHEN 'revision_notas' THEN 'Revisión Formal de Calificación'
    WHEN 'activacion_workspace' THEN 'Activación de Cuenta Institucional'
    ELSE 'Solicitud Estudiantil'
  END;

  v_ref_code := 'TRM-' || upper(left(v_req.id::text, 8));
  v_notif_url := CASE
    WHEN v_student.access_tier = 'provisional_cedula' THEN '/estudiante'
    ELSE '/estudiante/tramites'
  END;

  IF p_next_status = 'in_review' THEN
    v_notif_title := 'Trámite en revisión: ' || v_request_label;
    v_notif_body := 'Control de Estudios tomó tu solicitud ' || v_ref_code || ' para revisión.';
  ELSIF p_next_status = 'approved' THEN
    v_notif_title := 'Trámite aprobado: ' || v_request_label;
    IF v_issued_doc.verification_code IS NOT NULL THEN
      v_notif_body := 'Tu documento oficial (' || v_issued_doc.verification_code || ') ya está listo para descargar en PDF.';
    ELSIF v_req.request_type = 'activacion_workspace' THEN
      v_notif_body := COALESCE(
        'Tu cuenta institucional ' || COALESCE(v_clean_email, v_student.institutional_email, '@etcandresbello.org') || ' está habilitada. Ya puedes vincularla con Google.',
        'Tu solicitud de cuenta institucional fue aprobada. Ya puedes vincularla con Google.'
      );
    ELSE
      v_notif_body := COALESCE(v_clean_note, 'Tu solicitud ' || v_ref_code || ' fue aprobada por Control de Estudios.');
    END IF;
  ELSIF p_next_status = 'delivered' THEN
    v_notif_title := 'Trámite entregado: ' || v_request_label;
    v_notif_body := 'Control de Estudios marcó como entregada tu solicitud ' || v_ref_code || '.';
  ELSE
    v_notif_title := 'Trámite observado / rechazado: ' || v_request_label;
    v_notif_body := 'Solicitud ' || v_ref_code || ': ' || left(COALESCE(v_clean_note, 'Consulta con Secretaría.'), 220);
  END IF;

  INSERT INTO public.notifications (
    recipient_user_id,
    category,
    title,
    body,
    action_url
  )
  VALUES (
    v_student.id,
    'request_status',
    v_notif_title,
    v_notif_body,
    v_notif_url
  );

  RETURN jsonb_build_object(
    'success', true,
    'request', row_to_json(v_updated_req),
    'official_document', CASE
      WHEN v_issued_doc.id IS NOT NULL THEN row_to_json(v_issued_doc)
      ELSE NULL
    END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_gestionar_solicitud_estudiante(UUID, TEXT, TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_gestionar_solicitud_estudiante(UUID, TEXT, TEXT, TEXT, BOOLEAN) TO authenticated, service_role;

-- 5. RPC ADMINISTRATIVO: EMISIÓN DIRECTA DE DOCUMENTO OFICIAL (DE OFICIO)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.siga_emitir_documento_oficial(
  p_student_user_id UUID,
  p_document_type TEXT,
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_clean_note TEXT := NULLIF(trim(COALESCE(p_note, '')), '');
  v_student RECORD;
  v_enr RECORD;
  v_verification_code TEXT;
  v_doc_hash TEXT;
  v_payload_snapshot JSONB;
  v_issued_doc RECORD;
  v_doc_label TEXT;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Sesión institucional verificada requerida' USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['control_estudios', 'direccion']) THEN
    RAISE EXCEPTION 'Solo Control de Estudios o Dirección puede emitir documentos oficiales'
      USING ERRCODE = '42501';
  END IF;

  IF p_student_user_id IS NULL THEN
    RAISE EXCEPTION 'Selecciona un estudiante válido' USING ERRCODE = '22023';
  END IF;

  IF p_document_type IS NULL OR p_document_type NOT IN (
    'constancia_estudio',
    'constancia_inscripcion',
    'solvencia_institucional',
    'certificacion_notas',
    'boletin_momento'
  ) THEN
    RAISE EXCEPTION 'Tipo de documento oficial no permitido para emisión directa'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_note IS NOT NULL AND length(v_clean_note) > 600 THEN
    RAISE EXCEPTION 'La observación del documento no puede superar los 600 caracteres'
      USING ERRCODE = '22023';
  END IF;

  SELECT u.id, u.first_name, u.last_name, u.cedula, u.access_tier
    INTO v_student
    FROM public.users u
   WHERE u.id = p_student_user_id
     AND u.deleted_at IS NULL
     AND u.is_active = true
     AND EXISTS (
       SELECT 1
         FROM public.user_roles ur
         JOIN public.roles r ON r.id = ur.role_id
        WHERE ur.user_id = u.id
          AND ur.is_active = true
          AND r.code = 'estudiante'
     );

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No se encontró un estudiante activo con ese identificador'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT e.grade_year,
         e.enrollment_status,
         s.section_letter,
         m.name AS mencion_name,
         sy.name AS school_year_name
    INTO v_enr
    FROM public.enrollments e
    JOIN public.school_years sy ON sy.id = e.school_year_id
    LEFT JOIN public.sections s ON s.id = e.section_id
    LEFT JOIN public.menciones m ON m.id = e.mencion_id
   WHERE e.student_user_id = v_student.id
     AND e.deleted_at IS NULL
   ORDER BY sy.is_current DESC, e.created_at DESC
   LIMIT 1;

  v_verification_code :=
    'SIGA-' ||
    to_char(now() AT TIME ZONE 'America/Caracas', 'YYYY') ||
    '-' ||
    upper(encode(extensions.gen_random_bytes(4), 'hex'));

  v_payload_snapshot := jsonb_strip_nulls(
    jsonb_build_object(
      'estudiante', trim(v_student.first_name || ' ' || v_student.last_name),
      'institucion', 'E.T.C. "Andrés Bello"',
      'codigo_dea', 'OD01340701',
      'periodo_escolar', COALESCE(v_enr.school_year_name, 'Período vigente'),
      'anio_escolar', CASE WHEN v_enr.grade_year IS NOT NULL THEN v_enr.grade_year::text || '.º Año' ELSE NULL END,
      'mencion', v_enr.mencion_name,
      'seccion', v_enr.section_letter,
      'origen_emision', 'Emisión directa por Control de Estudios',
      'observacion_oficial', v_clean_note
    )
  );

  v_doc_hash := encode(
    extensions.digest(
      convert_to(
        v_verification_code || '|' ||
        p_document_type || '|' ||
        v_student.id::text || '|' ||
        v_payload_snapshot::text || '|' ||
        extract(epoch FROM now())::text,
        'UTF8'
      ),
      'sha256'
    ),
    'hex'
  );

  INSERT INTO public.official_documents (
    verification_code,
    document_hash,
    document_type,
    student_user_id,
    issued_by,
    payload_snapshot,
    status
  )
  VALUES (
    v_verification_code,
    v_doc_hash,
    p_document_type,
    v_student.id,
    v_actor_id,
    v_payload_snapshot,
    'valid'
  )
  RETURNING id, verification_code, document_hash, document_type, status, issued_at, payload_snapshot
    INTO v_issued_doc;

  v_doc_label := CASE p_document_type
    WHEN 'constancia_estudio' THEN 'Constancia de Estudio'
    WHEN 'constancia_inscripcion' THEN 'Constancia de Inscripción'
    WHEN 'solvencia_institucional' THEN 'Solvencia Institucional'
    WHEN 'certificacion_notas' THEN 'Certificación de Calificaciones'
    WHEN 'boletin_momento' THEN 'Boletín de Momento Pedagógico'
    ELSE 'Documento Oficial'
  END;

  INSERT INTO public.notifications (
    recipient_user_id,
    category,
    title,
    body,
    action_url
  )
  VALUES (
    v_student.id,
    'request_status',
    'Documento oficial emitido: ' || v_doc_label,
    'Control de Estudios emitió tu documento (' || v_issued_doc.verification_code || '). Ya puedes descargarlo en PDF.',
    CASE WHEN v_student.access_tier = 'provisional_cedula' THEN '/estudiante' ELSE '/estudiante/tramites' END
  );

  RETURN jsonb_build_object(
    'success', true,
    'official_document', row_to_json(v_issued_doc)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_emitir_documento_oficial(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_emitir_documento_oficial(UUID, TEXT, TEXT) TO authenticated, service_role;

-- 6. RPC ADMINISTRATIVO: REVOCACIÓN AUDITADA DE DOCUMENTO OFICIAL
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.siga_revocar_documento_oficial(
  p_document_id UUID,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_clean_reason TEXT := NULLIF(trim(COALESCE(p_reason, '')), '');
  v_doc public.official_documents%ROWTYPE;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Sesión institucional verificada requerida' USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['control_estudios', 'direccion']) THEN
    RAISE EXCEPTION 'Solo Control de Estudios o Dirección puede revocar documentos oficiales'
      USING ERRCODE = '42501';
  END IF;

  IF p_document_id IS NULL THEN
    RAISE EXCEPTION 'Identificador de documento inválido' USING ERRCODE = '22023';
  END IF;

  IF v_clean_reason IS NULL OR length(v_clean_reason) < 6 OR length(v_clean_reason) > 500 THEN
    RAISE EXCEPTION 'Indica un motivo de revocación entre 6 y 500 caracteres'
      USING ERRCODE = '22023';
  END IF;

  SELECT *
    INTO v_doc
    FROM public.official_documents od
   WHERE od.id = p_document_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El documento oficial indicado no existe' USING ERRCODE = 'P0002';
  END IF;

  IF v_doc.status = 'revoked' THEN
    RAISE EXCEPTION 'Este documento oficial ya se encuentra revocado' USING ERRCODE = '22023';
  END IF;

  UPDATE public.official_documents
     SET status = 'revoked',
         revoked_at = now(),
         revoked_by = v_actor_id,
         revocation_reason = v_clean_reason
   WHERE id = v_doc.id
  RETURNING * INTO v_doc;

  INSERT INTO public.notifications (
    recipient_user_id,
    category,
    title,
    body,
    action_url
  )
  VALUES (
    v_doc.student_user_id,
    'request_status',
    'Documento oficial revocado (' || v_doc.verification_code || ')',
    'Control de Estudios anuló la vigencia de este documento: ' || left(v_clean_reason, 220),
    '/estudiante/tramites'
  );

  RETURN jsonb_build_object(
    'success', true,
    'document_id', v_doc.id,
    'verification_code', v_doc.verification_code,
    'status', v_doc.status,
    'revoked_at', v_doc.revoked_at,
    'revocation_reason', v_doc.revocation_reason
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_revocar_documento_oficial(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_revocar_documento_oficial(UUID, TEXT) TO authenticated, service_role;

-- 7. VERIFICADOR PÚBLICO QR: INCLUIR MOTIVO DE REVOCACIÓN (SIN PII)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.siga_public_verificar_documento(p_verification_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_doc RECORD;
BEGIN
  IF p_verification_code IS NULL OR length(trim(p_verification_code)) < 6 THEN
    RETURN jsonb_build_object('valid', false, 'status', 'invalid_format');
  END IF;

  SELECT od.verification_code,
         od.document_type,
         od.status,
         od.issued_at,
         od.revoked_at,
         od.revocation_reason,
         od.payload_snapshot - 'cedula' - 'phone' - 'address' AS safe_metadata
    INTO v_doc
    FROM public.official_documents od
   WHERE od.verification_code = upper(trim(p_verification_code))
   LIMIT 1;

  IF v_doc IS NULL THEN
    RETURN jsonb_build_object('valid', false, 'status', 'not_found');
  END IF;

  RETURN jsonb_build_object(
    'valid', (v_doc.status = 'valid'),
    'verification_code', v_doc.verification_code,
    'document_type', v_doc.document_type,
    'status', v_doc.status,
    'issued_at', v_doc.issued_at,
    'revoked_at', v_doc.revoked_at,
    'revocation_reason', CASE WHEN v_doc.status = 'revoked' THEN v_doc.revocation_reason ELSE NULL END,
    'metadata', COALESCE(v_doc.safe_metadata, '{}'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_public_verificar_documento(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.siga_public_verificar_documento(TEXT) TO anon, authenticated, service_role;

-- 8. AJUSTE EN ANALÍTICA BI: INCLUIR SOLICITUDES `activacion_workspace` SIN MATRÍCULA EN SLA
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.siga_get_analytics_bi_overview(
  p_school_year_id UUID DEFAULT NULL,
  p_momento_number SMALLINT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_is_full_admin BOOLEAN := false;
  v_coord_mencion_id UUID := NULL;
  v_school_year public.school_years%ROWTYPE;
  v_momento public.momentos%ROWTYPE;
  v_summary JSONB;
  v_teacher_sla JSONB;
  v_secretariat_sla JSONB;
  v_section_saturation JSONB;
  v_filter_subjects JSONB;
  v_risk_alerts JSONB;
  v_cdce_matrix JSONB;
  v_school_years JSONB;
  v_menciones JSONB;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso denegado: requiere sesión institucional verificada'
      USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['direccion', 'control_estudios', 'coordinador_mencion']) THEN
    RAISE EXCEPTION 'Acceso denegado: rol sin privilegios de analítica institucional'
      USING ERRCODE = '42501';
  END IF;

  v_is_full_admin := siga_internal.has_any_role(ARRAY['direccion', 'control_estudios']);

  IF NOT v_is_full_admin THEN
    SELECT ur.mencion_id
      INTO v_coord_mencion_id
      FROM public.user_roles ur
      JOIN public.roles r ON r.id = ur.role_id
     WHERE ur.user_id = v_actor_id
       AND ur.is_active = true
       AND r.code = 'coordinador_mencion'
       AND ur.valid_from <= CURRENT_DATE
       AND (ur.valid_until IS NULL OR ur.valid_until >= CURRENT_DATE)
     ORDER BY ur.created_at DESC
     LIMIT 1;

    IF v_coord_mencion_id IS NULL THEN
      RAISE EXCEPTION 'Acceso denegado: coordinación sin mención asignada'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF p_school_year_id IS NOT NULL THEN
    SELECT *
      INTO v_school_year
      FROM public.school_years
     WHERE id = p_school_year_id
     LIMIT 1;
  END IF;

  IF v_school_year.id IS NULL THEN
    SELECT *
      INTO v_school_year
      FROM public.school_years
     ORDER BY is_current DESC, (status = 'active') DESC, start_date DESC
     LIMIT 1;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', sy.id,
        'code', sy.code,
        'name', sy.name,
        'status', sy.status,
        'isCurrent', sy.is_current
      )
      ORDER BY sy.is_current DESC, sy.start_date DESC
    ),
    '[]'::jsonb
  )
  INTO v_school_years
  FROM public.school_years sy;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'code', m.code,
        'name', m.name
      )
      ORDER BY m.name ASC
    ),
    '[]'::jsonb
  )
  INTO v_menciones
  FROM public.menciones m
  WHERE m.is_active = true
    AND (v_coord_mencion_id IS NULL OR m.id = v_coord_mencion_id);

  IF v_school_year.id IS NULL THEN
    RETURN jsonb_build_object(
      'source', 'supabase_oltp',
      'scopedMencionId', v_coord_mencion_id,
      'schoolYears', v_school_years,
      'menciones', v_menciones,
      'activeSchoolYear', NULL,
      'activeMomento', NULL,
      'summary', jsonb_build_object(
        'activeStudents', 0,
        'totalSections', 0,
        'totalAssignments', 0,
        'attendanceRatePct', NULL,
        'passingRatePct', NULL,
        'pendingRequests', 0
      ),
      'teacherSla', '[]'::jsonb,
      'secretariatSla', jsonb_build_object(
        'totalRequests', 0,
        'pendingCount', 0,
        'inReviewCount', 0,
        'approvedCount', 0,
        'deliveredCount', 0,
        'rejectedCount', 0,
        'avgResolutionHours', NULL,
        'oldestPendingHours', NULL,
        'officialDocumentsIssued', 0
      ),
      'sectionSaturation', '[]'::jsonb,
      'filterSubjects', '[]'::jsonb,
      'riskAlerts', '[]'::jsonb,
      'cdceMatrix', '[]'::jsonb,
      'generatedAt', now()
    );
  END IF;

  IF p_momento_number IS NOT NULL THEN
    SELECT *
      INTO v_momento
      FROM public.momentos
     WHERE school_year_id = v_school_year.id
       AND moment_number = p_momento_number
     LIMIT 1;
  END IF;

  IF v_momento.id IS NULL THEN
    SELECT *
      INTO v_momento
      FROM public.momentos
     WHERE school_year_id = v_school_year.id
     ORDER BY (status = 'open') DESC, moment_number DESC
     LIMIT 1;
  END IF;

  WITH scoped_enrollments AS (
    SELECT e.id, e.student_user_id, e.section_id, e.mencion_id, e.grade_year, e.enrollment_status
      FROM public.enrollments e
     WHERE e.school_year_id = v_school_year.id
       AND e.deleted_at IS NULL
       AND (v_coord_mencion_id IS NULL OR e.mencion_id = v_coord_mencion_id)
  ),
  scoped_sections AS (
    SELECT s.id
      FROM public.sections s
     WHERE s.school_year_id = v_school_year.id
       AND s.deleted_at IS NULL
       AND (v_coord_mencion_id IS NULL OR s.mencion_id = v_coord_mencion_id)
  ),
  scoped_assignments AS (
    SELECT ta.id
      FROM public.teacher_assignments ta
      JOIN public.sections s ON s.id = ta.section_id
     WHERE ta.school_year_id = v_school_year.id
       AND ta.is_active = true
       AND s.deleted_at IS NULL
       AND (v_coord_mencion_id IS NULL OR s.mencion_id = v_coord_mencion_id)
  ),
  att_stats AS (
    SELECT
      COUNT(*) AS total_marks,
      COUNT(*) FILTER (WHERE ar.status IN ('present', 'late', 'justified')) AS attended_marks
    FROM public.attendance_records ar
    JOIN scoped_enrollments se ON se.id = ar.enrollment_id
  ),
  grade_stats AS (
    SELECT
      COUNT(*) AS total_grades,
      COUNT(*) FILTER (
        WHERE (mfg.final_numeric IS NOT NULL AND mfg.final_numeric >= sub.passing_threshold)
           OR (mfg.final_literal IS NOT NULL AND mfg.final_literal IN ('A', 'B', 'C'))
      ) AS passed_grades
    FROM public.moment_final_grades mfg
    JOIN scoped_enrollments se ON se.id = mfg.enrollment_id
    JOIN public.curriculum_subjects cs ON cs.id = mfg.curriculum_subject_id
    JOIN public.subjects sub ON sub.id = cs.subject_id
    WHERE v_momento.id IS NULL OR mfg.momento_id = v_momento.id
  ),
  req_pending AS (
    SELECT COUNT(*) AS cnt
      FROM public.student_requests sr
      LEFT JOIN public.enrollments e ON e.id = sr.enrollment_id AND e.deleted_at IS NULL
     WHERE sr.status IN ('pending', 'in_review')
       AND (
         (e.id IS NOT NULL AND e.school_year_id = v_school_year.id AND (v_coord_mencion_id IS NULL OR e.mencion_id = v_coord_mencion_id))
         OR (sr.enrollment_id IS NULL AND v_coord_mencion_id IS NULL AND sr.created_at >= v_school_year.start_date::timestamptz)
       )
  )
  SELECT jsonb_build_object(
    'activeStudents', (SELECT COUNT(*) FROM scoped_enrollments WHERE enrollment_status = 'active'),
    'totalSections', (SELECT COUNT(*) FROM scoped_sections),
    'totalAssignments', (SELECT COUNT(*) FROM scoped_assignments),
    'attendanceRatePct', (
      SELECT CASE WHEN total_marks > 0 THEN ROUND((attended_marks::numeric / total_marks) * 100, 1) ELSE NULL END
        FROM att_stats
    ),
    'passingRatePct', (
      SELECT CASE WHEN total_grades > 0 THEN ROUND((passed_grades::numeric / total_grades) * 100, 1) ELSE NULL END
        FROM grade_stats
    ),
    'pendingRequests', (SELECT cnt FROM req_pending)
  )
  INTO v_summary;

  WITH section_counts AS (
    SELECT e.section_id, COUNT(*) AS enrolled_count
      FROM public.enrollments e
     WHERE e.school_year_id = v_school_year.id
       AND e.deleted_at IS NULL
       AND e.enrollment_status = 'active'
     GROUP BY e.section_id
  ),
  assignment_rows AS (
    SELECT
      ta.id AS assignment_id,
      u.first_name || ' ' || u.last_name AS teacher_name,
      sub.name AS subject_name,
      sub.code AS subject_code,
      m.id AS mencion_id,
      m.name AS mencion_name,
      s.grade_year,
      s.section_letter,
      COALESCE(sc.enrolled_count, 0) AS enrolled_count,
      COALESCE(ep.status, 'missing') AS plan_status,
      (
        SELECT COUNT(*)
          FROM public.moment_final_grades mfg
          JOIN public.enrollments e2 ON e2.id = mfg.enrollment_id
         WHERE e2.section_id = ta.section_id
           AND e2.deleted_at IS NULL
           AND e2.enrollment_status = 'active'
           AND mfg.curriculum_subject_id = ta.curriculum_subject_id
           AND (v_momento.id IS NULL OR mfg.momento_id = v_momento.id)
           AND (mfg.final_numeric IS NOT NULL OR mfg.final_literal IS NOT NULL)
      ) AS graded_count
    FROM public.teacher_assignments ta
    JOIN public.users u ON u.id = ta.teacher_user_id
    JOIN public.sections s ON s.id = ta.section_id
    JOIN public.menciones m ON m.id = s.mencion_id
    JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
    JOIN public.subjects sub ON sub.id = cs.subject_id
    LEFT JOIN section_counts sc ON sc.section_id = ta.section_id
    LEFT JOIN public.evaluation_plans ep
      ON ep.teacher_assignment_id = ta.id
     AND (v_momento.id IS NULL OR ep.momento_id = v_momento.id)
    WHERE ta.school_year_id = v_school_year.id
      AND ta.is_active = true
      AND s.deleted_at IS NULL
      AND (v_coord_mencion_id IS NULL OR s.mencion_id = v_coord_mencion_id)
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'assignmentId', ar.assignment_id,
        'teacherName', ar.teacher_name,
        'subjectName', ar.subject_name,
        'subjectCode', ar.subject_code,
        'mencionId', ar.mencion_id,
        'mencionName', ar.mencion_name,
        'gradeYear', ar.grade_year,
        'sectionLetter', ar.section_letter,
        'enrolledCount', ar.enrolled_count,
        'gradedCount', ar.graded_count,
        'planStatus', ar.plan_status,
        'completionPct', CASE
          WHEN ar.enrolled_count > 0 THEN LEAST(100, ROUND((ar.graded_count::numeric / ar.enrolled_count) * 100, 1))
          ELSE 0
        END,
        'slaStatus', CASE
          WHEN ar.enrolled_count = 0 THEN 'on_track'
          WHEN (ar.graded_count::numeric / ar.enrolled_count) >= 0.8 AND ar.plan_status IN ('published', 'locked') THEN 'on_track'
          WHEN (ar.graded_count::numeric / ar.enrolled_count) >= 0.4 THEN 'warning'
          ELSE 'critical'
        END
      )
      ORDER BY (
        CASE WHEN ar.enrolled_count > 0 THEN (ar.graded_count::numeric / ar.enrolled_count) ELSE 1 END
      ) ASC, ar.grade_year ASC, ar.section_letter ASC
    ),
    '[]'::jsonb
  )
  INTO v_teacher_sla
  FROM assignment_rows ar;

  WITH scoped_reqs AS (
    SELECT sr.id, sr.status, sr.sla_entered_at, sr.resolved_at
      FROM public.student_requests sr
      LEFT JOIN public.enrollments e ON e.id = sr.enrollment_id AND e.deleted_at IS NULL
     WHERE (
       (e.id IS NOT NULL AND e.school_year_id = v_school_year.id AND (v_coord_mencion_id IS NULL OR e.mencion_id = v_coord_mencion_id))
       OR (sr.enrollment_id IS NULL AND v_coord_mencion_id IS NULL AND sr.created_at >= v_school_year.start_date::timestamptz)
     )
  ),
  scoped_docs AS (
    SELECT COUNT(*) AS cnt
      FROM public.official_documents od
     WHERE od.status = 'valid'
       AND od.issued_at >= v_school_year.start_date::timestamptz
  )
  SELECT jsonb_build_object(
    'totalRequests', (SELECT COUNT(*) FROM scoped_reqs),
    'pendingCount', (SELECT COUNT(*) FROM scoped_reqs WHERE status = 'pending'),
    'inReviewCount', (SELECT COUNT(*) FROM scoped_reqs WHERE status = 'in_review'),
    'approvedCount', (SELECT COUNT(*) FROM scoped_reqs WHERE status = 'approved'),
    'deliveredCount', (SELECT COUNT(*) FROM scoped_reqs WHERE status = 'delivered'),
    'rejectedCount', (SELECT COUNT(*) FROM scoped_reqs WHERE status = 'rejected'),
    'avgResolutionHours', (
      SELECT ROUND(AVG(EXTRACT(EPOCH FROM (resolved_at - sla_entered_at)) / 3600.0)::numeric, 1)
        FROM scoped_reqs
       WHERE resolved_at IS NOT NULL
    ),
    'oldestPendingHours', (
      SELECT ROUND(MAX(EXTRACT(EPOCH FROM (now() - sla_entered_at)) / 3600.0)::numeric, 1)
        FROM scoped_reqs
       WHERE status IN ('pending', 'in_review')
    ),
    'officialDocumentsIssued', (SELECT cnt FROM scoped_docs)
  )
  INTO v_secretariat_sla;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'sectionId', sec.id,
        'mencionId', m.id,
        'mencionName', m.name,
        'gradeYear', sec.grade_year,
        'sectionLetter', sec.section_letter,
        'capacity', sec.capacity,
        'enrolledCount', sec.active_cnt,
        'preEnrolledCount', sec.pre_cnt,
        'occupancyPct', ROUND((sec.active_cnt::numeric / GREATEST(sec.capacity, 1)) * 100, 1),
        'saturationStatus', CASE
          WHEN (sec.active_cnt::numeric / GREATEST(sec.capacity, 1)) >= 0.95 THEN 'saturated'
          WHEN (sec.active_cnt::numeric / GREATEST(sec.capacity, 1)) >= 0.80 THEN 'high'
          ELSE 'normal'
        END
      )
      ORDER BY (sec.active_cnt::numeric / GREATEST(sec.capacity, 1)) DESC, sec.grade_year ASC, sec.section_letter ASC
    ),
    '[]'::jsonb
  )
  INTO v_section_saturation
  FROM (
    SELECT
      s.id,
      s.mencion_id,
      s.grade_year,
      s.section_letter,
      s.capacity,
      COUNT(e.id) FILTER (WHERE e.enrollment_status = 'active') AS active_cnt,
      COUNT(e.id) FILTER (WHERE e.enrollment_status = 'pre_enrolled') AS pre_cnt
    FROM public.sections s
    LEFT JOIN public.enrollments e
      ON e.section_id = s.id
     AND e.deleted_at IS NULL
    WHERE s.school_year_id = v_school_year.id
      AND s.deleted_at IS NULL
      AND (v_coord_mencion_id IS NULL OR s.mencion_id = v_coord_mencion_id)
    GROUP BY s.id, s.mencion_id, s.grade_year, s.section_letter, s.capacity
  ) sec
  JOIN public.menciones m ON m.id = sec.mencion_id;

  WITH subject_agg AS (
    SELECT
      cs.id AS curriculum_subject_id,
      sub.code AS subject_code,
      sub.name AS subject_name,
      sub.grading_scale,
      sub.passing_threshold,
      m.id AS mencion_id,
      m.name AS mencion_name,
      cs.grade_year,
      COUNT(mfg.id) AS total_graded,
      COUNT(mfg.id) FILTER (
        WHERE (mfg.final_numeric IS NOT NULL AND mfg.final_numeric < sub.passing_threshold)
           OR (mfg.final_literal IS NOT NULL AND mfg.final_literal IN ('D', 'E'))
      ) AS failed_count,
      ROUND(AVG(mfg.final_numeric)::numeric, 2) AS avg_numeric
    FROM public.curriculum_subjects cs
    JOIN public.subjects sub ON sub.id = cs.subject_id
    JOIN public.menciones m ON m.id = cs.mencion_id
    JOIN public.enrollments e
      ON e.mencion_id = cs.mencion_id
     AND e.grade_year = cs.grade_year
     AND e.school_year_id = v_school_year.id
     AND e.deleted_at IS NULL
     AND e.enrollment_status = 'active'
    JOIN public.moment_final_grades mfg
      ON mfg.enrollment_id = e.id
     AND mfg.curriculum_subject_id = cs.id
     AND (v_momento.id IS NULL OR mfg.momento_id = v_momento.id)
    WHERE cs.is_active = true
      AND (v_coord_mencion_id IS NULL OR cs.mencion_id = v_coord_mencion_id)
    GROUP BY cs.id, sub.code, sub.name, sub.grading_scale, sub.passing_threshold, m.id, m.name, cs.grade_year
  ),
  pending_agg AS (
    SELECT
      psa.curriculum_subject_id,
      COUNT(DISTINCT psa.student_user_id) FILTER (WHERE psa.passed = false) AS pending_students
    FROM public.pending_subject_attempts psa
    WHERE psa.school_year_id = v_school_year.id
    GROUP BY psa.curriculum_subject_id
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'curriculumSubjectId', sa.curriculum_subject_id,
        'subjectCode', sa.subject_code,
        'subjectName', sa.subject_name,
        'mencionId', sa.mencion_id,
        'mencionName', sa.mencion_name,
        'gradeYear', sa.grade_year,
        'totalGraded', sa.total_graded,
        'failedCount', sa.failed_count,
        'failureRatePct', CASE
          WHEN sa.total_graded > 0 THEN ROUND((sa.failed_count::numeric / sa.total_graded) * 100, 1)
          ELSE 0
        END,
        'avgNumeric', sa.avg_numeric,
        'pendingStudents', COALESCE(pa.pending_students, 0)
      )
      ORDER BY (
        CASE WHEN sa.total_graded > 0 THEN (sa.failed_count::numeric / sa.total_graded) ELSE 0 END
      ) DESC, sa.failed_count DESC
    ),
    '[]'::jsonb
  )
  INTO v_filter_subjects
  FROM subject_agg sa
  LEFT JOIN pending_agg pa ON pa.curriculum_subject_id = sa.curriculum_subject_id;

  WITH student_metrics AS (
    SELECT
      e.id AS enrollment_id,
      u.id AS student_user_id,
      u.first_name || ' ' || u.last_name AS full_name,
      RIGHT(u.cedula, 4) AS cedula_last4,
      m.id AS mencion_id,
      m.name AS mencion_name,
      s.grade_year,
      s.section_letter,
      COALESCE(att.total_sessions, 0) AS total_sessions,
      COALESCE(att.absent_sessions, 0) AS absent_sessions,
      CASE
        WHEN COALESCE(att.total_sessions, 0) > 0
          THEN ROUND((att.absent_sessions::numeric / att.total_sessions) * 100, 1)
        ELSE 0
      END AS absence_rate_pct,
      COALESCE(grd.failed_subjects, 0) AS failed_subjects,
      grd.avg_grade,
      COALESCE(pend.pending_count, 0) AS pending_count
    FROM public.enrollments e
    JOIN public.users u ON u.id = e.student_user_id
    JOIN public.sections s ON s.id = e.section_id
    JOIN public.menciones m ON m.id = e.mencion_id
    LEFT JOIN LATERAL (
      SELECT
        COUNT(*) AS total_sessions,
        COUNT(*) FILTER (WHERE ar.status = 'absent') AS absent_sessions
      FROM public.attendance_records ar
      WHERE ar.enrollment_id = e.id
    ) att ON true
    LEFT JOIN LATERAL (
      SELECT
        COUNT(*) FILTER (
          WHERE (mfg.final_numeric IS NOT NULL AND mfg.final_numeric < sub.passing_threshold)
             OR (mfg.final_literal IS NOT NULL AND mfg.final_literal IN ('D', 'E'))
        ) AS failed_subjects,
        ROUND(AVG(mfg.final_numeric)::numeric, 1) AS avg_grade
      FROM public.moment_final_grades mfg
      JOIN public.curriculum_subjects cs ON cs.id = mfg.curriculum_subject_id
      JOIN public.subjects sub ON sub.id = cs.subject_id
      WHERE mfg.enrollment_id = e.id
        AND (v_momento.id IS NULL OR mfg.momento_id = v_momento.id)
    ) grd ON true
    LEFT JOIN LATERAL (
      SELECT COUNT(DISTINCT psa.curriculum_subject_id) AS pending_count
      FROM public.pending_subject_attempts psa
      WHERE psa.student_user_id = e.student_user_id
        AND psa.school_year_id = v_school_year.id
        AND psa.passed = false
    ) pend ON true
    WHERE e.school_year_id = v_school_year.id
      AND e.deleted_at IS NULL
      AND e.enrollment_status = 'active'
      AND u.deleted_at IS NULL
      AND (v_coord_mencion_id IS NULL OR e.mencion_id = v_coord_mencion_id)
  ),
  scored_students AS (
    SELECT
      sm.*,
      LEAST(
        100,
        ROUND(
          (CASE WHEN sm.absence_rate_pct >= 10 THEN LEAST(50, sm.absence_rate_pct * 1.4) ELSE 0 END) +
          (sm.failed_subjects * 16) +
          (sm.pending_count * 10) +
          (CASE WHEN sm.avg_grade IS NOT NULL AND sm.avg_grade < 10 THEN 15 ELSE 0 END)
        )
      )::int AS risk_score
    FROM student_metrics sm
    WHERE sm.absence_rate_pct >= 15
       OR sm.failed_subjects >= 2
       OR sm.pending_count >= 1
       OR (sm.avg_grade IS NOT NULL AND sm.avg_grade < 10)
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'studentUserId', ss.student_user_id,
        'fullName', ss.full_name,
        'cedulaLast4', ss.cedula_last4,
        'mencionId', ss.mencion_id,
        'mencionName', ss.mencion_name,
        'gradeYear', ss.grade_year,
        'sectionLetter', ss.section_letter,
        'absenceRatePct', ss.absence_rate_pct,
        'failedSubjects', ss.failed_subjects,
        'pendingCount', ss.pending_count,
        'avgGrade', ss.avg_grade,
        'riskScore', ss.risk_score,
        'riskLevel', CASE
          WHEN ss.risk_score >= 60 OR ss.absence_rate_pct >= 25 OR ss.failed_subjects >= 3 THEN 'high'
          ELSE 'medium'
        END
      )
      ORDER BY ss.risk_score DESC, ss.absence_rate_pct DESC, ss.failed_subjects DESC
    ),
    '[]'::jsonb
  )
  INTO v_risk_alerts
  FROM (SELECT * FROM scored_students LIMIT 50) ss;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'mencionId', cdce.mencion_id,
        'mencionCode', cdce.mencion_code,
        'mencionName', cdce.mencion_name,
        'gradeYear', cdce.grade_year,
        'totalSections', cdce.total_sections,
        'activeStudents', cdce.active_students,
        'preEnrolledStudents', cdce.pre_enrolled_students,
        'withdrawnStudents', cdce.withdrawn_students,
        'promotedStudents', cdce.promoted_students,
        'avgGrade', cdce.avg_grade,
        'attendancePct', cdce.attendance_pct
      )
      ORDER BY cdce.mencion_name ASC, cdce.grade_year ASC
    ),
    '[]'::jsonb
  )
  INTO v_cdce_matrix
  FROM (
    SELECT
      m.id AS mencion_id,
      m.code AS mencion_code,
      m.name AS mencion_name,
      s.grade_year,
      COUNT(DISTINCT s.id) AS total_sections,
      COUNT(DISTINCT e.id) FILTER (WHERE e.enrollment_status = 'active') AS active_students,
      COUNT(DISTINCT e.id) FILTER (WHERE e.enrollment_status = 'pre_enrolled') AS pre_enrolled_students,
      COUNT(DISTINCT e.id) FILTER (WHERE e.enrollment_status = 'withdrawn') AS withdrawn_students,
      COUNT(DISTINCT e.id) FILTER (WHERE e.enrollment_status IN ('promoted', 'graduated')) AS promoted_students,
      ROUND(AVG(mfg.final_numeric)::numeric, 2) AS avg_grade,
      CASE
        WHEN COUNT(ar.id) > 0
          THEN ROUND((COUNT(ar.id) FILTER (WHERE ar.status IN ('present', 'late', 'justified'))::numeric / COUNT(ar.id)) * 100, 1)
        ELSE NULL
      END AS attendance_pct
    FROM public.sections s
    JOIN public.menciones m ON m.id = s.mencion_id
    LEFT JOIN public.enrollments e
      ON e.section_id = s.id
     AND e.deleted_at IS NULL
    LEFT JOIN public.moment_final_grades mfg
      ON mfg.enrollment_id = e.id
     AND (v_momento.id IS NULL OR mfg.momento_id = v_momento.id)
    LEFT JOIN public.attendance_records ar
      ON ar.enrollment_id = e.id
    WHERE s.school_year_id = v_school_year.id
      AND s.deleted_at IS NULL
      AND (v_coord_mencion_id IS NULL OR s.mencion_id = v_coord_mencion_id)
    GROUP BY m.id, m.code, m.name, s.grade_year
  ) cdce;

  RETURN jsonb_build_object(
    'source', 'supabase_oltp',
    'scopedMencionId', v_coord_mencion_id,
    'schoolYears', v_school_years,
    'menciones', v_menciones,
    'activeSchoolYear', jsonb_build_object(
      'id', v_school_year.id,
      'code', v_school_year.code,
      'name', v_school_year.name,
      'status', v_school_year.status,
      'isCurrent', v_school_year.is_current
    ),
    'activeMomento', CASE
      WHEN v_momento.id IS NOT NULL THEN jsonb_build_object(
        'id', v_momento.id,
        'momentNumber', v_momento.moment_number,
        'name', v_momento.name,
        'status', v_momento.status,
        'startDate', v_momento.start_date,
        'endDate', v_momento.end_date,
        'gradeEntryCloseAt', v_momento.grade_entry_close_at
      )
      ELSE NULL
    END,
    'summary', v_summary,
    'teacherSla', v_teacher_sla,
    'secretariatSla', v_secretariat_sla,
    'sectionSaturation', v_section_saturation,
    'filterSubjects', v_filter_subjects,
    'riskAlerts', v_risk_alerts,
    'cdceMatrix', v_cdce_matrix,
    'generatedAt', now()
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_get_analytics_bi_overview(UUID, SMALLINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_get_analytics_bi_overview(UUID, SMALLINT) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
