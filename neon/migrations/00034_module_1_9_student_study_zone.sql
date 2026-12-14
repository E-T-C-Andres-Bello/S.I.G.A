-- ============================================================================
-- S.I.G.A. — Módulo 1.9: Zona de Estudio Offline Pro + IA (via Neon Function -> n8n)
-- Migración puramente DDL (cero INSERT/UPDATE/DELETE de datos)
-- Motor: Neon Serverless PostgreSQL 17+ | Código DEA: OD01340701
-- Seguridad: RLS estricto por dueño + idempotencia offline + cuota diaria IA
-- ============================================================================

-- 1. AGENDA PERSONAL INTELIGENTE (LISTA / KANBAN + SUBTAREAS + EVALUACIONES)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.student_personal_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  curriculum_subject_id UUID REFERENCES public.curriculum_subjects(id) ON DELETE SET NULL,
  source_evaluation_item_id UUID REFERENCES public.evaluation_items(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 180),
  notes TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 1200),
  due_date DATE,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done')),
  subtasks_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_completed BOOLEAN NOT NULL DEFAULT false,
  completed_at TIMESTAMPTZ,
  client_mutation_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_student_personal_tasks_user_active
  ON public.student_personal_tasks (user_id, status, due_date NULLS LAST)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_student_personal_tasks_user_subject
  ON public.student_personal_tasks (user_id, curriculum_subject_id)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_student_personal_tasks_user_mutation
  ON public.student_personal_tasks (user_id, client_mutation_id)
  WHERE client_mutation_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_student_personal_tasks_user_eval_once
  ON public.student_personal_tasks (user_id, source_evaluation_item_id)
  WHERE source_evaluation_item_id IS NOT NULL AND deleted_at IS NULL;

-- 2. MAZOS DE FLASHCARDS POR ASIGNATURA
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.student_flashcard_decks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  curriculum_subject_id UUID REFERENCES public.curriculum_subjects(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 120),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 400),
  client_mutation_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_student_flashcard_decks_user_active
  ON public.student_flashcard_decks (user_id, updated_at DESC)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_student_flashcard_decks_user_mutation
  ON public.student_flashcard_decks (user_id, client_mutation_id)
  WHERE client_mutation_id IS NOT NULL;

-- 3. FLASHCARDS CON REPETICIÓN ESPACIADA SUPERMEMO-2
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.student_flashcards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deck_id UUID NOT NULL REFERENCES public.student_flashcard_decks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  front_text TEXT NOT NULL CHECK (char_length(trim(front_text)) BETWEEN 1 AND 600),
  back_text TEXT NOT NULL CHECK (char_length(trim(back_text)) BETWEEN 1 AND 1200),
  hint_text TEXT NOT NULL DEFAULT '' CHECK (char_length(hint_text) <= 240),
  mastery_level SMALLINT NOT NULL DEFAULT 0 CHECK (mastery_level BETWEEN 0 AND 5),
  ease_factor NUMERIC(4,2) NOT NULL DEFAULT 2.50 CHECK (ease_factor BETWEEN 1.30 AND 3.50),
  interval_days INTEGER NOT NULL DEFAULT 0 CHECK (interval_days >= 0 AND interval_days <= 3650),
  repetitions INTEGER NOT NULL DEFAULT 0 CHECK (repetitions >= 0 AND repetitions <= 5000),
  next_review_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_reviewed_at TIMESTAMPTZ,
  client_mutation_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_student_flashcards_user_due
  ON public.student_flashcards (user_id, next_review_at ASC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_student_flashcards_deck_active
  ON public.student_flashcards (deck_id, created_at ASC)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_student_flashcards_user_mutation
  ON public.student_flashcards (user_id, client_mutation_id)
  WHERE client_mutation_id IS NOT NULL;

-- 4. SESIONES DE ENFOQUE POMODORO (RACHA + HEATMAP)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.student_study_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  curriculum_subject_id UUID REFERENCES public.curriculum_subjects(id) ON DELETE SET NULL,
  mode TEXT NOT NULL DEFAULT 'pomodoro' CHECK (mode IN ('pomodoro', 'deep_focus')),
  duration_minutes SMALLINT NOT NULL CHECK (duration_minutes BETWEEN 1 AND 180),
  focus_goal TEXT NOT NULL DEFAULT '' CHECK (char_length(focus_goal) <= 180),
  ambient_sound TEXT NOT NULL DEFAULT 'none' CHECK (ambient_sound IN ('none', 'rain', 'brown', 'library')),
  started_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  client_mutation_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_student_study_sessions_user_completed
  ON public.student_study_sessions (user_id, completed_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_student_study_sessions_user_mutation
  ON public.student_study_sessions (user_id, client_mutation_id)
  WHERE client_mutation_id IS NOT NULL;

-- 5. CUADERNO DE APUNTES CORNELL POR ASIGNATURA
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.student_study_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  curriculum_subject_id UUID REFERENCES public.curriculum_subjects(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 140),
  cues_text TEXT NOT NULL DEFAULT '' CHECK (char_length(cues_text) <= 3000),
  notes_body TEXT NOT NULL DEFAULT '' CHECK (char_length(notes_body) <= 16000),
  summary_text TEXT NOT NULL DEFAULT '' CHECK (char_length(summary_text) <= 2000),
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  client_mutation_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_student_study_notes_user_active
  ON public.student_study_notes (user_id, is_pinned DESC, updated_at DESC)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_student_study_notes_user_mutation
  ON public.student_study_notes (user_id, client_mutation_id)
  WHERE client_mutation_id IS NOT NULL;

-- 6. CONTROL DE CUOTA DIARIA DE IA DE ESTUDIO (SIN PROMPTS NI PII - OWASP LLM10)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.study_ai_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  request_mode TEXT NOT NULL CHECK (
    request_mode IN ('generate_flashcards', 'summarize_cornell')
  ),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'processing', 'completed', 'failed', 'timeout')
  ),
  latency_ms INTEGER CHECK (latency_ms IS NULL OR (latency_ms >= 0 AND latency_ms <= 120000)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_study_ai_usage_user_created
  ON public.study_ai_usage_logs (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_study_ai_usage_pending_lookup
  ON public.study_ai_usage_logs (id)
  WHERE status = 'pending';

-- 7. ROW LEVEL SECURITY ESTRICTA POR DUEÑO Y PRIVILEGIOS MÍNIMOS
-- ----------------------------------------------------------------------------
ALTER TABLE public.student_personal_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_flashcard_decks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_flashcards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_study_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_study_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_ai_usage_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.student_personal_tasks FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_personal_tasks TO authenticated;
GRANT ALL ON public.student_personal_tasks TO service_role;

REVOKE ALL ON public.student_flashcard_decks FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_flashcard_decks TO authenticated;
GRANT ALL ON public.student_flashcard_decks TO service_role;

REVOKE ALL ON public.student_flashcards FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_flashcards TO authenticated;
GRANT ALL ON public.student_flashcards TO service_role;

REVOKE ALL ON public.student_study_sessions FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_study_sessions TO authenticated;
GRANT ALL ON public.student_study_sessions TO service_role;

REVOKE ALL ON public.student_study_notes FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_study_notes TO authenticated;
GRANT ALL ON public.student_study_notes TO service_role;

REVOKE ALL ON public.study_ai_usage_logs FROM PUBLIC, anon;
GRANT SELECT ON public.study_ai_usage_logs TO authenticated;
GRANT ALL ON public.study_ai_usage_logs TO service_role;

DROP POLICY IF EXISTS pol_study_tasks_owner ON public.student_personal_tasks;
CREATE POLICY pol_study_tasks_owner
  ON public.student_personal_tasks
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT siga_internal.current_user_id()))
  WITH CHECK (user_id = (SELECT siga_internal.current_user_id()));

DROP POLICY IF EXISTS pol_study_decks_owner ON public.student_flashcard_decks;
CREATE POLICY pol_study_decks_owner
  ON public.student_flashcard_decks
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT siga_internal.current_user_id()))
  WITH CHECK (user_id = (SELECT siga_internal.current_user_id()));

DROP POLICY IF EXISTS pol_study_cards_owner ON public.student_flashcards;
CREATE POLICY pol_study_cards_owner
  ON public.student_flashcards
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT siga_internal.current_user_id()))
  WITH CHECK (user_id = (SELECT siga_internal.current_user_id()));

DROP POLICY IF EXISTS pol_study_sessions_owner ON public.student_study_sessions;
CREATE POLICY pol_study_sessions_owner
  ON public.student_study_sessions
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT siga_internal.current_user_id()))
  WITH CHECK (user_id = (SELECT siga_internal.current_user_id()));

DROP POLICY IF EXISTS pol_study_notes_owner ON public.student_study_notes;
CREATE POLICY pol_study_notes_owner
  ON public.student_study_notes
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT siga_internal.current_user_id()))
  WITH CHECK (user_id = (SELECT siga_internal.current_user_id()));

DROP POLICY IF EXISTS pol_study_ai_usage_select ON public.study_ai_usage_logs;
CREATE POLICY pol_study_ai_usage_select
  ON public.study_ai_usage_logs
  FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT siga_internal.current_user_id())
    OR (SELECT siga_internal.has_any_role(ARRAY['direccion']))
  );

-- 8. RPC 1: MOTOR UNIFICADO E IDEMPOTENTE DE SINCRONIZACIÓN OFFLINE/ONLINE
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.siga_sync_study_mutation(
  p_operation TEXT,
  p_client_mutation_id UUID,
  p_payload JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_user_id UUID := siga_internal.current_user_id();
  v_access_tier TEXT;
  v_id UUID;
  v_deck_id UUID;
  v_subject_id UUID;
  v_eval_id UUID;
  v_status TEXT;
  v_priority TEXT;
  v_is_completed BOOLEAN;
  v_subtasks JSONB;
  v_cards JSONB;
  v_card JSONB;
  v_inserted_count INTEGER := 0;
  v_mastery SMALLINT;
  v_ease NUMERIC(4,2);
  v_interval INTEGER;
  v_reps INTEGER;
  v_next_review TIMESTAMPTZ;
  v_duration SMALLINT;
  v_mode TEXT;
  v_ambient TEXT;
  v_started_at TIMESTAMPTZ;
  v_completed_at TIMESTAMPTZ;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Sesión institucional requerida' USING ERRCODE = '42501';
  END IF;

  SELECT u.access_tier::text
    INTO v_access_tier
    FROM public.users u
   WHERE u.id = v_user_id
     AND u.is_active = true
     AND u.deleted_at IS NULL
   LIMIT 1;

  IF v_access_tier IS DISTINCT FROM 'verified_workspace' THEN
    RAISE EXCEPTION 'Requiere cuenta institucional activa para sincronizar la Zona de Estudio'
      USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['estudiante', 'direccion']) THEN
    RAISE EXCEPTION 'Solo estudiantes pueden usar la Zona de Estudio'
      USING ERRCODE = '42501';
  END IF;

  IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'Carga útil de sincronización inválida' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('study_zone_sync:' || v_user_id::text));

  -- A. TAREAS PERSONALES (UPSERT / DELETE)
  IF p_operation = 'upsert_task' THEN
    v_id := COALESCE(NULLIF(p_payload->>'id', '')::uuid, gen_random_uuid());
    v_subject_id := NULLIF(p_payload->>'curriculumSubjectId', '')::uuid;
    v_eval_id := NULLIF(p_payload->>'sourceEvaluationItemId', '')::uuid;
    v_priority := CASE
      WHEN p_payload->>'priority' IN ('low', 'medium', 'high') THEN p_payload->>'priority'
      ELSE 'medium'
    END;
    v_status := CASE
      WHEN p_payload->>'status' IN ('todo', 'in_progress', 'done') THEN p_payload->>'status'
      ELSE 'todo'
    END;
    v_is_completed := (v_status = 'done');
    v_subtasks := CASE
      WHEN jsonb_typeof(p_payload->'subtasks') = 'array' THEN p_payload->'subtasks'
      ELSE '[]'::jsonb
    END;

    -- Idempotencia por evaluación importada
    IF v_eval_id IS NOT NULL THEN
      SELECT id INTO v_id
        FROM public.student_personal_tasks
       WHERE user_id = v_user_id
         AND source_evaluation_item_id = v_eval_id
         AND deleted_at IS NULL
       LIMIT 1;
      v_id := COALESCE(v_id, COALESCE(NULLIF(p_payload->>'id', '')::uuid, gen_random_uuid()));
    END IF;

    INSERT INTO public.student_personal_tasks (
      id, user_id, curriculum_subject_id, source_evaluation_item_id,
      title, notes, due_date, priority, status, subtasks_json,
      is_completed, completed_at, client_mutation_id, updated_at, deleted_at
    )
    VALUES (
      v_id,
      v_user_id,
      v_subject_id,
      v_eval_id,
      left(trim(COALESCE(p_payload->>'title', 'Tarea de estudio')), 180),
      left(COALESCE(p_payload->>'notes', ''), 1200),
      NULLIF(p_payload->>'dueDate', '')::date,
      v_priority,
      v_status,
      v_subtasks,
      v_is_completed,
      CASE WHEN v_is_completed THEN now() ELSE NULL END,
      p_client_mutation_id,
      now(),
      NULL
    )
    ON CONFLICT (id) DO UPDATE
      SET curriculum_subject_id = EXCLUDED.curriculum_subject_id,
          title = EXCLUDED.title,
          notes = EXCLUDED.notes,
          due_date = EXCLUDED.due_date,
          priority = EXCLUDED.priority,
          status = EXCLUDED.status,
          subtasks_json = EXCLUDED.subtasks_json,
          is_completed = EXCLUDED.is_completed,
          completed_at = CASE
            WHEN EXCLUDED.is_completed THEN COALESCE(public.student_personal_tasks.completed_at, now())
            ELSE NULL
          END,
          client_mutation_id = EXCLUDED.client_mutation_id,
          updated_at = now(),
          deleted_at = NULL
    WHERE public.student_personal_tasks.user_id = v_user_id;

    RETURN jsonb_build_object('ok', true, 'id', v_id);

  ELSIF p_operation = 'delete_task' THEN
    v_id := (p_payload->>'id')::uuid;
    UPDATE public.student_personal_tasks
       SET deleted_at = now(),
           updated_at = now(),
           client_mutation_id = p_client_mutation_id
     WHERE id = v_id
       AND user_id = v_user_id;
    RETURN jsonb_build_object('ok', true, 'id', v_id);

  -- B. MAZOS DE FLASHCARDS (UPSERT / DELETE)
  ELSIF p_operation = 'upsert_deck' THEN
    v_id := COALESCE(NULLIF(p_payload->>'id', '')::uuid, gen_random_uuid());
    v_subject_id := NULLIF(p_payload->>'curriculumSubjectId', '')::uuid;

    INSERT INTO public.student_flashcard_decks (
      id, user_id, curriculum_subject_id, title, description,
      client_mutation_id, updated_at, deleted_at
    )
    VALUES (
      v_id,
      v_user_id,
      v_subject_id,
      left(trim(COALESCE(p_payload->>'title', 'Mazo de repaso')), 120),
      left(COALESCE(p_payload->>'description', ''), 400),
      p_client_mutation_id,
      now(),
      NULL
    )
    ON CONFLICT (id) DO UPDATE
      SET curriculum_subject_id = EXCLUDED.curriculum_subject_id,
          title = EXCLUDED.title,
          description = EXCLUDED.description,
          client_mutation_id = EXCLUDED.client_mutation_id,
          updated_at = now(),
          deleted_at = NULL
    WHERE public.student_flashcard_decks.user_id = v_user_id;

    RETURN jsonb_build_object('ok', true, 'id', v_id);

  ELSIF p_operation = 'delete_deck' THEN
    v_id := (p_payload->>'id')::uuid;
    UPDATE public.student_flashcard_decks
       SET deleted_at = now(),
           updated_at = now(),
           client_mutation_id = p_client_mutation_id
     WHERE id = v_id
       AND user_id = v_user_id;
    UPDATE public.student_flashcards
       SET deleted_at = now(),
           updated_at = now()
     WHERE deck_id = v_id
       AND user_id = v_user_id;
    RETURN jsonb_build_object('ok', true, 'id', v_id);

  -- C. FLASHCARDS (UPSERT / BATCH CREATE / REVIEW SM-2 / DELETE)
  ELSIF p_operation = 'upsert_flashcard' THEN
    v_id := COALESCE(NULLIF(p_payload->>'id', '')::uuid, gen_random_uuid());
    v_deck_id := (p_payload->>'deckId')::uuid;

    IF NOT EXISTS (
      SELECT 1 FROM public.student_flashcard_decks
       WHERE id = v_deck_id AND user_id = v_user_id AND deleted_at IS NULL
    ) THEN
      RAISE EXCEPTION 'Mazo no encontrado' USING ERRCODE = 'P0002';
    END IF;

    INSERT INTO public.student_flashcards (
      id, deck_id, user_id, front_text, back_text, hint_text,
      client_mutation_id, updated_at, deleted_at
    )
    VALUES (
      v_id,
      v_deck_id,
      v_user_id,
      left(trim(COALESCE(p_payload->>'frontText', '')), 600),
      left(trim(COALESCE(p_payload->>'backText', '')), 1200),
      left(COALESCE(p_payload->>'hintText', ''), 240),
      p_client_mutation_id,
      now(),
      NULL
    )
    ON CONFLICT (id) DO UPDATE
      SET front_text = EXCLUDED.front_text,
          back_text = EXCLUDED.back_text,
          hint_text = EXCLUDED.hint_text,
          client_mutation_id = EXCLUDED.client_mutation_id,
          updated_at = now(),
          deleted_at = NULL
    WHERE public.student_flashcards.user_id = v_user_id;

    UPDATE public.student_flashcard_decks
       SET updated_at = now()
     WHERE id = v_deck_id AND user_id = v_user_id;

    RETURN jsonb_build_object('ok', true, 'id', v_id);

  ELSIF p_operation = 'batch_create_flashcards' THEN
    v_deck_id := (p_payload->>'deckId')::uuid;
    v_cards := p_payload->'cards';

    IF NOT EXISTS (
      SELECT 1 FROM public.student_flashcard_decks
       WHERE id = v_deck_id AND user_id = v_user_id AND deleted_at IS NULL
    ) THEN
      RAISE EXCEPTION 'Mazo no encontrado' USING ERRCODE = 'P0002';
    END IF;

    IF jsonb_typeof(v_cards) <> 'array' OR jsonb_array_length(v_cards) > 100 THEN
      RAISE EXCEPTION 'Lote de tarjetas inválido (máximo 100)' USING ERRCODE = '22023';
    END IF;

    FOR v_card IN SELECT * FROM jsonb_array_elements(v_cards)
    LOOP
      IF char_length(trim(COALESCE(v_card->>'frontText', ''))) >= 1
         AND char_length(trim(COALESCE(v_card->>'backText', ''))) >= 1 THEN
        INSERT INTO public.student_flashcards (
          id, deck_id, user_id, front_text, back_text, hint_text, updated_at, deleted_at
        )
        VALUES (
          COALESCE(NULLIF(v_card->>'id', '')::uuid, gen_random_uuid()),
          v_deck_id,
          v_user_id,
          left(trim(v_card->>'frontText'), 600),
          left(trim(v_card->>'backText'), 1200),
          left(COALESCE(v_card->>'hintText', ''), 240),
          now(),
          NULL
        )
        ON CONFLICT (id) DO NOTHING;
        v_inserted_count := v_inserted_count + 1;
      END IF;
    END LOOP;

    UPDATE public.student_flashcard_decks
       SET updated_at = now()
     WHERE id = v_deck_id AND user_id = v_user_id;

    RETURN jsonb_build_object('ok', true, 'inserted', v_inserted_count);

  ELSIF p_operation = 'review_flashcard' THEN
    v_id := (p_payload->>'id')::uuid;
    v_mastery := LEAST(5, GREATEST(0, COALESCE((p_payload->>'masteryLevel')::smallint, 0)));
    v_ease := LEAST(3.50, GREATEST(1.30, COALESCE((p_payload->>'easeFactor')::numeric, 2.50)));
    v_interval := LEAST(3650, GREATEST(0, COALESCE((p_payload->>'intervalDays')::integer, 0)));
    v_reps := LEAST(5000, GREATEST(0, COALESCE((p_payload->>'repetitions')::integer, 0)));
    v_next_review := COALESCE(NULLIF(p_payload->>'nextReviewAt', '')::timestamptz, now());

    UPDATE public.student_flashcards
       SET mastery_level = v_mastery,
           ease_factor = v_ease,
           interval_days = v_interval,
           repetitions = v_reps,
           next_review_at = v_next_review,
           last_reviewed_at = now(),
           client_mutation_id = p_client_mutation_id,
           updated_at = now()
     WHERE id = v_id
       AND user_id = v_user_id
       AND deleted_at IS NULL;

    RETURN jsonb_build_object('ok', true, 'id', v_id);

  ELSIF p_operation = 'delete_flashcard' THEN
    v_id := (p_payload->>'id')::uuid;
    UPDATE public.student_flashcards
       SET deleted_at = now(),
           updated_at = now(),
           client_mutation_id = p_client_mutation_id
     WHERE id = v_id
       AND user_id = v_user_id;
    RETURN jsonb_build_object('ok', true, 'id', v_id);

  -- D. SESIONES POMODORO / ENFOQUE
  ELSIF p_operation = 'log_study_session' THEN
    v_id := COALESCE(NULLIF(p_payload->>'id', '')::uuid, gen_random_uuid());
    v_subject_id := NULLIF(p_payload->>'curriculumSubjectId', '')::uuid;
    v_duration := LEAST(180, GREATEST(1, COALESCE((p_payload->>'durationMinutes')::smallint, 25)));
    v_mode := CASE
      WHEN p_payload->>'mode' = 'deep_focus' THEN 'deep_focus'
      ELSE 'pomodoro'
    END;
    v_ambient := CASE
      WHEN p_payload->>'ambientSound' IN ('rain', 'brown', 'library') THEN p_payload->>'ambientSound'
      ELSE 'none'
    END;
    v_started_at := COALESCE(NULLIF(p_payload->>'startedAt', '')::timestamptz, now() - make_interval(mins => v_duration));
    v_completed_at := COALESCE(NULLIF(p_payload->>'completedAt', '')::timestamptz, now());

    IF p_client_mutation_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.student_study_sessions
       WHERE user_id = v_user_id AND client_mutation_id = p_client_mutation_id
    ) THEN
      RETURN jsonb_build_object('ok', true, 'id', v_id, 'deduped', true);
    END IF;

    INSERT INTO public.student_study_sessions (
      id, user_id, curriculum_subject_id, mode, duration_minutes,
      focus_goal, ambient_sound, started_at, completed_at, client_mutation_id
    )
    VALUES (
      v_id,
      v_user_id,
      v_subject_id,
      v_mode,
      v_duration,
      left(COALESCE(p_payload->>'focusGoal', ''), 180),
      v_ambient,
      v_started_at,
      v_completed_at,
      p_client_mutation_id
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN jsonb_build_object('ok', true, 'id', v_id);

  -- E. CUADERNO DE APUNTES CORNELL (UPSERT / DELETE)
  ELSIF p_operation = 'upsert_note' THEN
    v_id := COALESCE(NULLIF(p_payload->>'id', '')::uuid, gen_random_uuid());
    v_subject_id := NULLIF(p_payload->>'curriculumSubjectId', '')::uuid;

    INSERT INTO public.student_study_notes (
      id, user_id, curriculum_subject_id, title,
      cues_text, notes_body, summary_text, is_pinned,
      client_mutation_id, updated_at, deleted_at
    )
    VALUES (
      v_id,
      v_user_id,
      v_subject_id,
      left(trim(COALESCE(p_payload->>'title', 'Apunte sin título')), 140),
      left(COALESCE(p_payload->>'cuesText', ''), 3000),
      left(COALESCE(p_payload->>'notesBody', ''), 16000),
      left(COALESCE(p_payload->>'summaryText', ''), 2000),
      COALESCE((p_payload->>'isPinned')::boolean, false),
      p_client_mutation_id,
      now(),
      NULL
    )
    ON CONFLICT (id) DO UPDATE
      SET curriculum_subject_id = EXCLUDED.curriculum_subject_id,
          title = EXCLUDED.title,
          cues_text = EXCLUDED.cues_text,
          notes_body = EXCLUDED.notes_body,
          summary_text = EXCLUDED.summary_text,
          is_pinned = EXCLUDED.is_pinned,
          client_mutation_id = EXCLUDED.client_mutation_id,
          updated_at = now(),
          deleted_at = NULL
    WHERE public.student_study_notes.user_id = v_user_id;

    RETURN jsonb_build_object('ok', true, 'id', v_id);

  ELSIF p_operation = 'delete_note' THEN
    v_id := (p_payload->>'id')::uuid;
    UPDATE public.student_study_notes
       SET deleted_at = now(),
           updated_at = now(),
           client_mutation_id = p_client_mutation_id
     WHERE id = v_id
       AND user_id = v_user_id;
    RETURN jsonb_build_object('ok', true, 'id', v_id);

  ELSE
    RAISE EXCEPTION 'Operación de estudio no reconocida' USING ERRCODE = '22023';
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_sync_study_mutation(TEXT, UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_sync_study_mutation(TEXT, UUID, JSONB) TO authenticated, service_role;

-- 9. RPC 2, 3 y 4: CUOTA DIARIA Y TICKETS DE IA (NEON FUNCTION -> N8N)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.siga_consume_study_ai_quota(
  p_request_mode TEXT DEFAULT 'generate_flashcards'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_access_tier TEXT;
  v_safe_mode TEXT := CASE
    WHEN p_request_mode IN ('generate_flashcards', 'summarize_cornell') THEN p_request_mode
    ELSE 'generate_flashcards'
  END;
  v_limit CONSTANT INTEGER := 8;
  v_used INTEGER := 0;
  v_day_start TIMESTAMPTZ := date_trunc('day', now() AT TIME ZONE 'America/Caracas') AT TIME ZONE 'America/Caracas';
  v_usage_id UUID;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Sesión institucional requerida' USING ERRCODE = '42501';
  END IF;

  SELECT u.access_tier::text
    INTO v_access_tier
    FROM public.users u
   WHERE u.id = v_actor_id
     AND u.is_active = true
     AND u.deleted_at IS NULL
   LIMIT 1;

  IF v_access_tier IS DISTINCT FROM 'verified_workspace' THEN
    RAISE EXCEPTION 'Necesitas tu cuenta institucional activa para usar la IA de estudio'
      USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['estudiante', 'direccion']) THEN
    RAISE EXCEPTION 'Solo estudiantes pueden usar la IA de la Zona de Estudio'
      USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('study_ai_quota:' || v_actor_id::text));

  SELECT count(*)::INTEGER
    INTO v_used
    FROM public.study_ai_usage_logs l
   WHERE l.user_id = v_actor_id
     AND l.created_at >= v_day_start
     AND l.status IN ('pending', 'processing', 'completed');

  IF v_used >= v_limit THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'used_today', v_used,
      'limit_per_day', v_limit,
      'remaining', 0
    );
  END IF;

  INSERT INTO public.study_ai_usage_logs (user_id, request_mode, status)
  VALUES (v_actor_id, v_safe_mode, 'pending')
  RETURNING id INTO v_usage_id;

  RETURN jsonb_build_object(
    'allowed', true,
    'usage_log_id', v_usage_id,
    'used_today', v_used + 1,
    'limit_per_day', v_limit,
    'remaining', GREATEST(0, v_limit - (v_used + 1))
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_consume_study_ai_quota(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_consume_study_ai_quota(TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.siga_service_verify_study_ai_ticket(
  p_usage_log_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_row RECORD;
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Operación exclusiva del servicio interno' USING ERRCODE = '42501';
  END IF;

  IF p_usage_log_id IS NULL THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'missing_ticket');
  END IF;

  UPDATE public.study_ai_usage_logs
     SET status = 'processing'
   WHERE id = p_usage_log_id
     AND status = 'pending'
     AND created_at >= now() - interval '3 minutes'
  RETURNING id, request_mode
    INTO v_row;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'invalid_or_expired_ticket');
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'usage_log_id', v_row.id,
    'request_mode', v_row.request_mode
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_service_verify_study_ai_ticket(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.siga_service_verify_study_ai_ticket(UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.siga_finish_study_ai_usage(
  p_usage_log_id UUID,
  p_status TEXT,
  p_latency_ms INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_safe_status TEXT := CASE
    WHEN p_status IN ('completed', 'failed', 'timeout') THEN p_status
    ELSE 'failed'
  END;
  v_safe_latency INTEGER := CASE
    WHEN p_latency_ms IS NULL THEN NULL
    ELSE LEAST(GREATEST(p_latency_ms, 0), 120000)
  END;
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Operación exclusiva del servicio interno' USING ERRCODE = '42501';
  END IF;

  UPDATE public.study_ai_usage_logs
     SET status = v_safe_status,
         latency_ms = v_safe_latency,
         completed_at = now()
   WHERE id = p_usage_log_id
     AND status IN ('pending', 'processing');

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_finish_study_ai_usage(UUID, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.siga_finish_study_ai_usage(UUID, TEXT, INTEGER) TO service_role;
