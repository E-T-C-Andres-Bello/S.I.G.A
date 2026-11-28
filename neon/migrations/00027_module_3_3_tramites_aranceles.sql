-- ============================================================================
-- S.I.G.A. — Migración 00027: Módulo 3.3 Aranceles de Trámites, Reporte de
-- Pago Estudiantil y Conciliación Atómica en Control de Estudios
-- (100 % DDL pura — cero INSERTs de datos, catálogos ni credenciales)
-- Motor: Neon PostgreSQL 18+ | Código DEA: OD01340701
-- ============================================================================

-- 1. TABLA DE ARANCELES POR TIPO DE TRÁMITE (`public.tramite_fee_configs`)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tramite_fee_configs (
  request_type TEXT PRIMARY KEY
    CHECK (
      request_type IN (
        'constancia_estudio',
        'constancia_inscripcion',
        'solvencia',
        'revision_notas',
        'activacion_workspace'
      )
    ),
  amount_bs NUMERIC(12, 2) NOT NULL DEFAULT 0
    CHECK (amount_bs >= 0 AND amount_bs <= 100000000),
  is_active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT CHECK (notes IS NULL OR length(notes) <= 300),
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.tramite_fee_configs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pol_tramite_fee_configs_select ON public.tramite_fee_configs;
CREATE POLICY pol_tramite_fee_configs_select ON public.tramite_fee_configs
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS pol_tramite_fee_configs_insert ON public.tramite_fee_configs;
CREATE POLICY pol_tramite_fee_configs_insert ON public.tramite_fee_configs
  FOR INSERT TO authenticated
  WITH CHECK (
    (select siga_internal.is_verified_workspace())
    AND (select siga_internal.has_any_role(ARRAY['control_estudios', 'direccion']))
  );

DROP POLICY IF EXISTS pol_tramite_fee_configs_update ON public.tramite_fee_configs;
CREATE POLICY pol_tramite_fee_configs_update ON public.tramite_fee_configs
  FOR UPDATE TO authenticated
  USING (
    (select siga_internal.is_verified_workspace())
    AND (select siga_internal.has_any_role(ARRAY['control_estudios', 'direccion']))
  )
  WITH CHECK (
    (select siga_internal.is_verified_workspace())
    AND (select siga_internal.has_any_role(ARRAY['control_estudios', 'direccion']))
  );

GRANT SELECT, INSERT, UPDATE ON public.tramite_fee_configs TO authenticated, service_role;

-- 2. TABLA SINGLETON DE DATOS DE PAGO INSTITUCIONALES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.institution_payment_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  pago_movil_bank TEXT CHECK (pago_movil_bank IS NULL OR length(pago_movil_bank) <= 120),
  pago_movil_phone TEXT CHECK (pago_movil_phone IS NULL OR length(pago_movil_phone) <= 30),
  pago_movil_rif_or_ci TEXT CHECK (pago_movil_rif_or_ci IS NULL OR length(pago_movil_rif_or_ci) <= 30),
  account_holder_name TEXT CHECK (account_holder_name IS NULL OR length(account_holder_name) <= 160),
  transfer_account_number TEXT CHECK (transfer_account_number IS NULL OR length(transfer_account_number) <= 40),
  cashier_instructions TEXT CHECK (cashier_instructions IS NULL OR length(cashier_instructions) <= 600),
  allow_exoneration_request BOOLEAN NOT NULL DEFAULT true,
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.institution_payment_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pol_institution_payment_settings_select ON public.institution_payment_settings;
CREATE POLICY pol_institution_payment_settings_select ON public.institution_payment_settings
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS pol_institution_payment_settings_insert ON public.institution_payment_settings;
CREATE POLICY pol_institution_payment_settings_insert ON public.institution_payment_settings
  FOR INSERT TO authenticated
  WITH CHECK (
    (select siga_internal.is_verified_workspace())
    AND (select siga_internal.has_any_role(ARRAY['control_estudios', 'direccion']))
  );

DROP POLICY IF EXISTS pol_institution_payment_settings_update ON public.institution_payment_settings;
CREATE POLICY pol_institution_payment_settings_update ON public.institution_payment_settings
  FOR UPDATE TO authenticated
  USING (
    (select siga_internal.is_verified_workspace())
    AND (select siga_internal.has_any_role(ARRAY['control_estudios', 'direccion']))
  )
  WITH CHECK (
    (select siga_internal.is_verified_workspace())
    AND (select siga_internal.has_any_role(ARRAY['control_estudios', 'direccion']))
  );

GRANT SELECT, INSERT, UPDATE ON public.institution_payment_settings TO authenticated, service_role;

-- 3. EVOLUCIÓN DE `public.student_requests` CON CAMPOS DE ARANCEL Y PAGO
-- ----------------------------------------------------------------------------
ALTER TABLE public.student_requests
  ADD COLUMN IF NOT EXISTS fee_amount_bs NUMERIC(12, 2) NOT NULL DEFAULT 0
    CHECK (fee_amount_bs >= 0);

ALTER TABLE public.student_requests
  ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'exempt'
    CHECK (
      payment_method IN (
        'exempt',
        'pago_movil',
        'transferencia',
        'taquilla',
        'exoneracion'
      )
    );

ALTER TABLE public.student_requests
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'not_required'
    CHECK (
      payment_status IN (
        'not_required',
        'pending_verification',
        'pending_cashier',
        'verified',
        'exonerated',
        'rejected'
      )
    );

ALTER TABLE public.student_requests
  ADD COLUMN IF NOT EXISTS payment_bank TEXT;

ALTER TABLE public.student_requests
  ADD COLUMN IF NOT EXISTS payment_reference TEXT;

ALTER TABLE public.student_requests
  ADD COLUMN IF NOT EXISTS payment_date DATE;

ALTER TABLE public.student_requests
  ADD COLUMN IF NOT EXISTS payment_receipt_key TEXT;

ALTER TABLE public.student_requests
  ADD COLUMN IF NOT EXISTS payment_note TEXT;

ALTER TABLE public.student_requests
  ADD COLUMN IF NOT EXISTS payment_verified_by UUID REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.student_requests
  ADD COLUMN IF NOT EXISTS payment_verified_at TIMESTAMPTZ;

-- Bloqueo anti-reutilización de referencia bancaria entre solicitudes activas/aprobadas
CREATE UNIQUE INDEX IF NOT EXISTS uq_student_requests_payment_ref
  ON public.student_requests (
    lower(trim(payment_bank)),
    upper(trim(payment_reference)),
    payment_date
  )
  WHERE payment_reference IS NOT NULL
    AND payment_bank IS NOT NULL
    AND payment_date IS NOT NULL
    AND status <> 'rejected'
    AND payment_status NOT IN ('rejected', 'not_required');

CREATE INDEX IF NOT EXISTS idx_student_requests_payment_status
  ON public.student_requests (payment_status, created_at DESC)
  WHERE fee_amount_bs > 0;

CREATE INDEX IF NOT EXISTS idx_student_requests_payment_verified_by
  ON public.student_requests (payment_verified_by)
  WHERE payment_verified_by IS NOT NULL;

-- 4. ACTUALIZAR RPC `siga_crear_solicitud_estudiante` CON ARANCELES Y PAGO
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.siga_crear_solicitud_estudiante(TEXT, TEXT, UUID);

CREATE OR REPLACE FUNCTION public.siga_crear_solicitud_estudiante(
  p_request_type TEXT,
  p_reason TEXT DEFAULT NULL,
  p_client_request_id UUID DEFAULT NULL,
  p_payment_method TEXT DEFAULT NULL,
  p_payment_bank TEXT DEFAULT NULL,
  p_payment_reference TEXT DEFAULT NULL,
  p_payment_date DATE DEFAULT NULL,
  p_payment_receipt_key TEXT DEFAULT NULL,
  p_payment_note TEXT DEFAULT NULL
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
  v_matching_doc_type TEXT;
  v_last_doc_at TIMESTAMPTZ;
  v_last_req_at TIMESTAMPTZ;
  v_last_effective_at TIMESTAMPTZ;
  v_next_available_at TIMESTAMPTZ;
  v_remaining_days INTEGER;
  v_fee_amount_bs NUMERIC(12, 2) := 0;
  v_fee_active BOOLEAN := true;
  v_allow_exoneration BOOLEAN := true;
  v_payment_method TEXT := 'exempt';
  v_payment_status TEXT := 'not_required';
  v_clean_bank TEXT := NULLIF(trim(COALESCE(p_payment_bank, '')), '');
  v_clean_ref TEXT := NULLIF(upper(regexp_replace(trim(COALESCE(p_payment_reference, '')), '\s+', '', 'g')), '');
  v_clean_receipt_key TEXT := NULLIF(trim(COALESCE(p_payment_receipt_key, '')), '');
  v_clean_payment_note TEXT := NULLIF(trim(COALESCE(p_payment_note, '')), '');
  v_today_ve DATE := (now() AT TIME ZONE 'America/Caracas')::date;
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

  -- Regla 1: Una cuenta ya verificada (@etcandresbello.org) no puede pedir activación Workspace
  IF p_request_type = 'activacion_workspace' AND siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Tu cuenta institucional @etcandresbello.org ya se encuentra activa y verificada'
      USING ERRCODE = '22023';
  END IF;

  IF p_request_type <> 'activacion_workspace' AND NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Activa primero tu cuenta @etcandresbello.org para solicitar constancias o revisiones académicas'
      USING ERRCODE = '42501';
  END IF;

  -- Idempotencia por clave de cliente
  IF p_client_request_id IS NOT NULL THEN
    SELECT sr.id, sr.request_type, sr.status, sr.reason, sr.fee_amount_bs,
           sr.payment_method, sr.payment_status, sr.created_at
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

  -- Bloqueo anti-concurrencia por estudiante y tipo
  PERFORM pg_advisory_xact_lock(hashtext('student_req:' || v_actor_id::text || ':' || p_request_type));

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

  v_request_label := CASE p_request_type
    WHEN 'constancia_estudio' THEN 'Constancia de Estudio'
    WHEN 'constancia_inscripcion' THEN 'Constancia de Inscripción'
    WHEN 'solvencia' THEN 'Solvencia Institucional'
    WHEN 'revision_notas' THEN 'Revisión Formal de Calificación'
    WHEN 'activacion_workspace' THEN 'Activación de Cuenta Institucional'
    ELSE 'Solicitud Estudiantil'
  END;

  -- Regla 2: Límite anti-abuso de 1 solicitud cada 30 días por estudiante y tipo documental
  -- (No penaliza solicitudes rechazadas ni documentos revocados por Secretaría)
  IF p_request_type IN ('constancia_estudio', 'constancia_inscripcion', 'solvencia') THEN
    v_matching_doc_type := CASE p_request_type
      WHEN 'constancia_estudio' THEN 'constancia_estudio'
      WHEN 'constancia_inscripcion' THEN 'constancia_inscripcion'
      WHEN 'solvencia' THEN 'solvencia_institucional'
      ELSE NULL
    END;

    SELECT MAX(od.issued_at)
      INTO v_last_doc_at
      FROM public.official_documents od
     WHERE od.student_user_id = v_actor_id
       AND od.document_type = v_matching_doc_type
       AND od.status = 'valid'
       AND od.issued_at > now() - interval '30 days';

    SELECT MAX(COALESCE(sr.resolved_at, sr.created_at))
      INTO v_last_req_at
      FROM public.student_requests sr
      LEFT JOIN public.official_documents od ON od.id = sr.official_document_id
     WHERE sr.student_user_id = v_actor_id
       AND sr.request_type = p_request_type
       AND sr.status IN ('approved', 'delivered')
       AND (od.id IS NULL OR od.status = 'valid')
       AND COALESCE(sr.resolved_at, sr.created_at) > now() - interval '30 days';

    v_last_effective_at := GREATEST(
      COALESCE(v_last_doc_at, '-infinity'::timestamptz),
      COALESCE(v_last_req_at, '-infinity'::timestamptz)
    );

    IF v_last_effective_at > now() - interval '30 days' THEN
      v_next_available_at := v_last_effective_at + interval '30 days';
      v_remaining_days := GREATEST(
        1,
        CEIL(EXTRACT(EPOCH FROM (v_next_available_at - now())) / 86400.0)::INTEGER
      );

      RAISE EXCEPTION 'Solo puedes solicitar una % cada 30 días. Podrás solicitarla nuevamente en % día(s) (a partir del %). Mientras tanto, puedes volver a descargar tu documento vigente.',
        v_request_label,
        v_remaining_days,
        to_char(v_next_available_at AT TIME ZONE 'America/Caracas', 'DD/MM/YYYY')
        USING ERRCODE = '22023';
    END IF;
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

  -- Regla 3: Consultar arancel vigente y congelarlo en la solicitud
  SELECT COALESCE(tfc.amount_bs, 0), COALESCE(tfc.is_active, true)
    INTO v_fee_amount_bs, v_fee_active
    FROM public.tramite_fee_configs tfc
   WHERE tfc.request_type = p_request_type;

  IF NOT FOUND OR NOT v_fee_active THEN
    v_fee_amount_bs := 0;
  END IF;

  SELECT COALESCE(ips.allow_exoneration_request, true)
    INTO v_allow_exoneration
    FROM public.institution_payment_settings ips
   WHERE ips.id = 1;

  IF NOT FOUND THEN
    v_allow_exoneration := true;
  END IF;

  IF v_fee_amount_bs <= 0 THEN
    v_fee_amount_bs := 0;
    v_payment_method := 'exempt';
    v_payment_status := 'not_required';
    v_clean_bank := NULL;
    v_clean_ref := NULL;
    p_payment_date := NULL;
    v_clean_receipt_key := NULL;
    v_clean_payment_note := NULL;
  ELSE
    IF p_payment_method IS NULL OR p_payment_method NOT IN (
      'pago_movil',
      'transferencia',
      'taquilla',
      'exoneracion'
    ) THEN
      RAISE EXCEPTION 'Selecciona una modalidad de pago para cubrir el arancel de este trámite'
        USING ERRCODE = '22023';
    END IF;

    v_payment_method := p_payment_method;

    IF v_clean_payment_note IS NOT NULL AND length(v_clean_payment_note) > 600 THEN
      RAISE EXCEPTION 'La nota de pago o exoneración no puede superar los 600 caracteres'
        USING ERRCODE = '22023';
    END IF;

    IF v_payment_method = 'exoneracion' THEN
      IF NOT v_allow_exoneration THEN
        RAISE EXCEPTION 'Las solicitudes de exoneración en línea no están habilitadas en este momento. Consulta en Control de Estudios.'
          USING ERRCODE = '22023';
      END IF;

      IF v_clean_payment_note IS NULL OR length(v_clean_payment_note) < 10 THEN
        RAISE EXCEPTION 'Explica brevemente el motivo de tu solicitud de exoneración (mínimo 10 caracteres)'
          USING ERRCODE = '22023';
      END IF;

      v_payment_status := 'pending_verification';
      v_clean_bank := NULL;
      v_clean_ref := NULL;
      p_payment_date := NULL;
      v_clean_receipt_key := NULL;
    ELSIF v_payment_method = 'taquilla' THEN
      v_payment_status := 'pending_cashier';
      v_clean_bank := NULL;
      v_clean_ref := NULL;
      p_payment_date := NULL;
      v_clean_receipt_key := NULL;
    ELSE
      -- Pago Móvil o Transferencia bancaria
      IF v_clean_bank IS NULL OR length(v_clean_bank) < 2 OR length(v_clean_bank) > 120 THEN
        RAISE EXCEPTION 'Selecciona o indica el banco emisor del pago'
          USING ERRCODE = '22023';
      END IF;

      IF v_clean_ref IS NULL OR v_clean_ref !~ '^[A-Z0-9-]{6,16}$' THEN
        RAISE EXCEPTION 'Ingresa un número de referencia válido (entre 6 y 16 dígitos o caracteres)'
          USING ERRCODE = '22023';
      END IF;

      IF p_payment_date IS NULL THEN
        RAISE EXCEPTION 'Indica la fecha en la que realizaste el pago'
          USING ERRCODE = '22023';
      END IF;

      IF p_payment_date > v_today_ve THEN
        RAISE EXCEPTION 'La fecha de pago no puede ser posterior al día de hoy'
          USING ERRCODE = '22023';
      END IF;

      IF p_payment_date < (v_today_ve - 90) THEN
        RAISE EXCEPTION 'La fecha de pago no puede tener más de 90 días de antigüedad'
          USING ERRCODE = '22023';
      END IF;

      IF v_clean_receipt_key IS NOT NULL THEN
        IF v_clean_receipt_key !~ ('^tramites-receipts/' || v_actor_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$') THEN
          RAISE EXCEPTION 'El comprobante adjunto no corresponde a tu sesión institucional'
            USING ERRCODE = '42501';
        END IF;
      END IF;

      IF EXISTS (
        SELECT 1
          FROM public.student_requests sr
         WHERE lower(trim(sr.payment_bank)) = lower(trim(v_clean_bank))
           AND upper(trim(sr.payment_reference)) = upper(trim(v_clean_ref))
           AND sr.payment_date = p_payment_date
           AND sr.status <> 'rejected'
           AND sr.payment_status NOT IN ('rejected', 'not_required')
      ) THEN
        RAISE EXCEPTION 'Esta referencia bancaria ya fue reportada en otra solicitud. Verifica los datos de tu comprobante.'
          USING ERRCODE = '23505';
      END IF;

      v_payment_status := 'pending_verification';
    END IF;
  END IF;

  INSERT INTO public.student_requests (
    student_user_id,
    enrollment_id,
    request_type,
    reason,
    client_request_id,
    fee_amount_bs,
    payment_method,
    payment_status,
    payment_bank,
    payment_reference,
    payment_date,
    payment_receipt_key,
    payment_note
  )
  VALUES (
    v_actor_id,
    v_enrollment_id,
    p_request_type,
    v_clean_reason,
    p_client_request_id,
    v_fee_amount_bs,
    v_payment_method,
    v_payment_status,
    v_clean_bank,
    v_clean_ref,
    p_payment_date,
    v_clean_receipt_key,
    v_clean_payment_note
  )
  RETURNING id, request_type, status, reason, fee_amount_bs, payment_method,
            payment_status, sla_entered_at, created_at
    INTO v_created;

  -- Notificación in-app inmediata al personal de Control de Estudios
  SELECT trim(u.first_name || ' ' || u.last_name)
    INTO v_student_name
    FROM public.users u
   WHERE u.id = v_actor_id;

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
         COALESCE(v_student_name, 'Un estudiante') || ' registró la solicitud ' || v_ref_code ||
           CASE
             WHEN v_fee_amount_bs > 0 AND v_payment_method = 'exoneracion'
               THEN ' (solicita exoneración de arancel).'
             WHEN v_fee_amount_bs > 0 AND v_payment_method = 'taquilla'
               THEN ' (pago pendiente en taquilla).'
             WHEN v_fee_amount_bs > 0
               THEN ' (con comprobante de pago por verificar).'
             ELSE '.'
           END,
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

REVOKE ALL ON FUNCTION public.siga_crear_solicitud_estudiante(
  TEXT, TEXT, UUID, TEXT, TEXT, TEXT, DATE, TEXT, TEXT
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.siga_crear_solicitud_estudiante(
  TEXT, TEXT, UUID, TEXT, TEXT, TEXT, DATE, TEXT, TEXT
) TO authenticated, service_role;

-- 5. ACTUALIZAR RPC `siga_gestionar_solicitud_estudiante` CON CONCILIACIÓN
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.siga_gestionar_solicitud_estudiante(UUID, TEXT, TEXT, TEXT, BOOLEAN);

CREATE OR REPLACE FUNCTION public.siga_gestionar_solicitud_estudiante(
  p_request_id UUID,
  p_next_status TEXT,
  p_resolution_note TEXT DEFAULT NULL,
  p_institutional_email TEXT DEFAULT NULL,
  p_issue_document BOOLEAN DEFAULT true,
  p_payment_decision TEXT DEFAULT NULL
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
  v_clean_payment_decision TEXT := NULLIF(lower(trim(COALESCE(p_payment_decision, ''))), '');
  v_next_payment_status TEXT;
  v_next_payment_verified_by UUID;
  v_next_payment_verified_at TIMESTAMPTZ;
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

  IF v_clean_payment_decision IS NOT NULL
     AND v_clean_payment_decision NOT IN ('verified', 'exonerated', 'rejected') THEN
    RAISE EXCEPTION 'Decisión de conciliación de arancel no permitida' USING ERRCODE = '22023';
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

  -- Conciliación de arancel en 1 paso para solicitudes con monto > 0
  v_next_payment_status := v_req.payment_status;
  v_next_payment_verified_by := v_req.payment_verified_by;
  v_next_payment_verified_at := v_req.payment_verified_at;

  IF COALESCE(v_req.fee_amount_bs, 0) > 0 THEN
    IF p_next_status = 'approved' THEN
      IF v_req.payment_status NOT IN ('verified', 'exonerated') THEN
        IF v_clean_payment_decision IS NULL
           OR v_clean_payment_decision NOT IN ('verified', 'exonerated') THEN
          RAISE EXCEPTION 'Confirma primero si el arancel fue verificado o exonerado antes de aprobar el trámite'
            USING ERRCODE = '22023';
        END IF;

        v_next_payment_status := v_clean_payment_decision;
        v_next_payment_verified_by := v_actor_id;
        v_next_payment_verified_at := now();
      ELSIF v_clean_payment_decision IN ('verified', 'exonerated') THEN
        v_next_payment_status := v_clean_payment_decision;
        v_next_payment_verified_by := v_actor_id;
        v_next_payment_verified_at := now();
      END IF;
    ELSIF p_next_status = 'rejected' THEN
      v_next_payment_status := 'rejected';
      v_next_payment_verified_by := v_actor_id;
      v_next_payment_verified_at := now();
    ELSIF p_next_status = 'in_review'
          AND v_clean_payment_decision IN ('verified', 'exonerated') THEN
      v_next_payment_status := v_clean_payment_decision;
      v_next_payment_verified_by := v_actor_id;
      v_next_payment_verified_at := now();
    END IF;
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
         official_document_id = COALESCE(v_doc_id, official_document_id),
         payment_status = v_next_payment_status,
         payment_verified_by = v_next_payment_verified_by,
         payment_verified_at = v_next_payment_verified_at
   WHERE id = v_req.id
  RETURNING id, request_type, status, reason, resolution_note, official_document_id,
            fee_amount_bs, payment_method, payment_status, payment_verified_at,
            resolved_at, updated_at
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

REVOKE ALL ON FUNCTION public.siga_gestionar_solicitud_estudiante(
  UUID, TEXT, TEXT, TEXT, BOOLEAN, TEXT
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.siga_gestionar_solicitud_estudiante(
  UUID, TEXT, TEXT, TEXT, BOOLEAN, TEXT
) TO authenticated, service_role;

-- 6. RPC ADMINISTRATIVO: GUARDAR TARIFAS EN BS. Y DATOS DE PAGO INSTITUCIONALES
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.siga_guardar_config_aranceles_tramites(
  p_fees JSONB,
  p_payment_settings JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_item JSONB;
  v_req_type TEXT;
  v_amount NUMERIC(12, 2);
  v_is_active BOOLEAN;
  v_notes TEXT;
  v_pm_bank TEXT;
  v_pm_phone TEXT;
  v_pm_rif TEXT;
  v_holder TEXT;
  v_account TEXT;
  v_cashier TEXT;
  v_allow_exon BOOLEAN;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Sesión institucional verificada requerida' USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['control_estudios', 'direccion']) THEN
    RAISE EXCEPTION 'Solo Control de Estudios o Dirección puede modificar los aranceles y datos de pago'
      USING ERRCODE = '42501';
  END IF;

  IF p_fees IS NULL OR jsonb_typeof(p_fees) <> 'array' OR jsonb_array_length(p_fees) = 0 THEN
    RAISE EXCEPTION 'Debes proporcionar al menos una tarifa de trámite válida'
      USING ERRCODE = '22023';
  END IF;

  IF p_payment_settings IS NULL OR jsonb_typeof(p_payment_settings) <> 'object' THEN
    RAISE EXCEPTION 'Los datos de pago institucionales son inválidos'
      USING ERRCODE = '22023';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_fees)
  LOOP
    v_req_type := NULLIF(trim(COALESCE(v_item->>'request_type', '')), '');
    IF v_req_type IS NULL OR v_req_type NOT IN (
      'constancia_estudio',
      'constancia_inscripcion',
      'solvencia',
      'revision_notas',
      'activacion_workspace'
    ) THEN
      RAISE EXCEPTION 'Tipo de trámite inválido en la configuración de aranceles'
        USING ERRCODE = '22023';
    END IF;

    BEGIN
      v_amount := ROUND((v_item->>'amount_bs')::numeric, 2);
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'El monto en Bolívares para % debe ser un número válido', v_req_type
        USING ERRCODE = '22023';
    END;

    IF v_amount IS NULL OR v_amount < 0 OR v_amount > 100000000 THEN
      RAISE EXCEPTION 'El monto en Bolívares debe estar entre 0 y 100.000.000'
        USING ERRCODE = '22023';
    END IF;

    v_is_active := COALESCE((v_item->>'is_active')::boolean, true);
    v_notes := NULLIF(trim(COALESCE(v_item->>'notes', '')), '');
    IF v_notes IS NOT NULL AND length(v_notes) > 300 THEN
      RAISE EXCEPTION 'La nota de arancel no puede superar los 300 caracteres'
        USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.tramite_fee_configs (
      request_type,
      amount_bs,
      is_active,
      notes,
      updated_by,
      updated_at
    )
    VALUES (
      v_req_type,
      v_amount,
      v_is_active,
      v_notes,
      v_actor_id,
      now()
    )
    ON CONFLICT (request_type) DO UPDATE
      SET amount_bs = EXCLUDED.amount_bs,
          is_active = EXCLUDED.is_active,
          notes = EXCLUDED.notes,
          updated_by = v_actor_id,
          updated_at = now();
  END LOOP;

  v_pm_bank := NULLIF(trim(COALESCE(p_payment_settings->>'pago_movil_bank', '')), '');
  v_pm_phone := NULLIF(trim(COALESCE(p_payment_settings->>'pago_movil_phone', '')), '');
  v_pm_rif := NULLIF(upper(trim(COALESCE(p_payment_settings->>'pago_movil_rif_or_ci', ''))), '');
  v_holder := NULLIF(trim(COALESCE(p_payment_settings->>'account_holder_name', '')), '');
  v_account := NULLIF(trim(COALESCE(p_payment_settings->>'transfer_account_number', '')), '');
  v_cashier := NULLIF(trim(COALESCE(p_payment_settings->>'cashier_instructions', '')), '');
  v_allow_exon := COALESCE((p_payment_settings->>'allow_exoneration_request')::boolean, true);

  IF (v_pm_bank IS NOT NULL AND length(v_pm_bank) > 120)
     OR (v_pm_phone IS NOT NULL AND length(v_pm_phone) > 30)
     OR (v_pm_rif IS NOT NULL AND length(v_pm_rif) > 30)
     OR (v_holder IS NOT NULL AND length(v_holder) > 160)
     OR (v_account IS NOT NULL AND length(v_account) > 40)
     OR (v_cashier IS NOT NULL AND length(v_cashier) > 600) THEN
    RAISE EXCEPTION 'Uno o más campos de los datos de pago exceden la longitud permitida'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.institution_payment_settings (
    id,
    pago_movil_bank,
    pago_movil_phone,
    pago_movil_rif_or_ci,
    account_holder_name,
    transfer_account_number,
    cashier_instructions,
    allow_exoneration_request,
    updated_by,
    updated_at
  )
  VALUES (
    1,
    v_pm_bank,
    v_pm_phone,
    v_pm_rif,
    v_holder,
    v_account,
    v_cashier,
    v_allow_exon,
    v_actor_id,
    now()
  )
  ON CONFLICT (id) DO UPDATE
    SET pago_movil_bank = EXCLUDED.pago_movil_bank,
        pago_movil_phone = EXCLUDED.pago_movil_phone,
        pago_movil_rif_or_ci = EXCLUDED.pago_movil_rif_or_ci,
        account_holder_name = EXCLUDED.account_holder_name,
        transfer_account_number = EXCLUDED.transfer_account_number,
        cashier_instructions = EXCLUDED.cashier_instructions,
        allow_exoneration_request = EXCLUDED.allow_exoneration_request,
        updated_by = v_actor_id,
        updated_at = now();

  RETURN jsonb_build_object(
    'success', true,
    'updated_at', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_guardar_config_aranceles_tramites(JSONB, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_guardar_config_aranceles_tramites(JSONB, JSONB) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
