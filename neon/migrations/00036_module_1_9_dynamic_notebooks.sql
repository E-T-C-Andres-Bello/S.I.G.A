-- ============================================================================
-- S.I.G.A. — Módulo 1.9 (Extensión): Cuadernos Dinámicos estilo NotebookLM
-- Migración puramente DDL (cero INSERT/UPDATE/DELETE de datos)
-- Motor: Neon Serverless PostgreSQL 17+ | Código DEA: OD01340701
-- ============================================================================

-- 1. TABLA DE CUADERNOS DINÁMICOS CREADOS POR EL ESTUDIANTE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.student_study_notebooks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 120),
  icon TEXT NOT NULL DEFAULT 'notebook' CHECK (char_length(trim(icon)) BETWEEN 1 AND 32),
  curriculum_subject_id UUID REFERENCES public.curriculum_subjects(id) ON DELETE SET NULL,
  client_mutation_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_student_study_notebooks_user_active
  ON public.student_study_notebooks (user_id, updated_at DESC)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_student_study_notebooks_user_mutation
  ON public.student_study_notebooks (user_id, client_mutation_id)
  WHERE client_mutation_id IS NOT NULL;

ALTER TABLE public.student_study_notebooks ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.student_study_notebooks FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_study_notebooks TO authenticated;
GRANT ALL ON public.student_study_notebooks TO service_role;

DROP POLICY IF EXISTS pol_study_notebooks_owner ON public.student_study_notebooks;
CREATE POLICY pol_study_notebooks_owner
  ON public.student_study_notebooks
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT siga_internal.current_user_id()))
  WITH CHECK (user_id = (SELECT siga_internal.current_user_id()));

-- 2. VINCULAR FUENTES, MAZOS, TAREAS Y ARTEFACTOS A UN CUADERNO OPCIONAL
-- (notebook_id IS NULL = Cuaderno General)
-- ----------------------------------------------------------------------------
ALTER TABLE public.student_study_notes
  ADD COLUMN IF NOT EXISTS notebook_id UUID REFERENCES public.student_study_notebooks(id) ON DELETE SET NULL;

ALTER TABLE public.student_flashcard_decks
  ADD COLUMN IF NOT EXISTS notebook_id UUID REFERENCES public.student_study_notebooks(id) ON DELETE SET NULL;

ALTER TABLE public.student_personal_tasks
  ADD COLUMN IF NOT EXISTS notebook_id UUID REFERENCES public.student_study_notebooks(id) ON DELETE SET NULL;

ALTER TABLE public.student_study_artifacts
  ADD COLUMN IF NOT EXISTS notebook_id UUID REFERENCES public.student_study_notebooks(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_student_study_notes_notebook
  ON public.student_study_notes (user_id, notebook_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_student_flashcard_decks_notebook
  ON public.student_flashcard_decks (user_id, notebook_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_student_personal_tasks_notebook
  ON public.student_personal_tasks (user_id, notebook_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_student_study_artifacts_notebook
  ON public.student_study_artifacts (user_id, notebook_id)
  WHERE deleted_at IS NULL;

-- 3. ACTUALIZAR RPC UNIFICADO DE SINCRONIZACIÓN (+ CUADERNOS DINÁMICOS)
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
  v_notebook_id UUID;
  v_eval_id UUID;
  v_status TEXT;
  v_priority TEXT;
  v_is_completed BOOLEAN;
  v_subtasks JSONB;
  v_cards JSONB;
  v_card JSONB;
  v_tasks JSONB;
  v_task JSONB;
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
  v_source_kind TEXT;
  v_source_meta JSONB;
  v_artifact_type TEXT;
  v_icon TEXT;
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

  -- Resolver notebook_id opcional verificando propiedad del alumno
  v_notebook_id := NULLIF(p_payload->>'notebookId', '')::uuid;
  IF v_notebook_id IS NOT NULL AND p_operation NOT IN ('upsert_notebook', 'delete_notebook') THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.student_study_notebooks
       WHERE id = v_notebook_id
         AND user_id = v_user_id
         AND deleted_at IS NULL
    ) THEN
      v_notebook_id := NULL;
    END IF;
  END IF;

  -- 0. CUADERNOS DINÁMICOS (UPSERT / DELETE)
  IF p_operation = 'upsert_notebook' THEN
    v_id := COALESCE(NULLIF(p_payload->>'id', '')::uuid, gen_random_uuid());
    v_subject_id := NULLIF(p_payload->>'curriculumSubjectId', '')::uuid;
    v_icon := left(trim(COALESCE(NULLIF(p_payload->>'icon', ''), 'notebook')), 32);

    INSERT INTO public.student_study_notebooks (
      id, user_id, title, icon, curriculum_subject_id,
      client_mutation_id, updated_at, deleted_at
    )
    VALUES (
      v_id,
      v_user_id,
      left(trim(COALESCE(NULLIF(p_payload->>'title', ''), 'Nuevo cuaderno')), 120),
      v_icon,
      v_subject_id,
      p_client_mutation_id,
      now(),
      NULL
    )
    ON CONFLICT (id) DO UPDATE
      SET title = EXCLUDED.title,
          icon = EXCLUDED.icon,
          curriculum_subject_id = EXCLUDED.curriculum_subject_id,
          client_mutation_id = EXCLUDED.client_mutation_id,
          updated_at = now(),
          deleted_at = NULL
    WHERE public.student_study_notebooks.user_id = v_user_id;

    RETURN jsonb_build_object('ok', true, 'id', v_id);

  ELSIF p_operation = 'delete_notebook' THEN
    v_id := (p_payload->>'id')::uuid;

    -- Preservar el contenido moviéndolo al Cuaderno General (notebook_id = NULL)
    UPDATE public.student_study_notes
       SET notebook_id = NULL, updated_at = now()
     WHERE notebook_id = v_id AND user_id = v_user_id;

    UPDATE public.student_flashcard_decks
       SET notebook_id = NULL, updated_at = now()
     WHERE notebook_id = v_id AND user_id = v_user_id;

    UPDATE public.student_personal_tasks
       SET notebook_id = NULL, updated_at = now()
     WHERE notebook_id = v_id AND user_id = v_user_id;

    UPDATE public.student_study_artifacts
       SET notebook_id = NULL, updated_at = now()
     WHERE notebook_id = v_id AND user_id = v_user_id;

    UPDATE public.student_study_notebooks
       SET deleted_at = now(),
           updated_at = now(),
           client_mutation_id = p_client_mutation_id
     WHERE id = v_id
       AND user_id = v_user_id;

    RETURN jsonb_build_object('ok', true, 'id', v_id);

  -- A. TAREAS PERSONALES (UPSERT / BATCH CREATE / DELETE)
  ELSIF p_operation = 'upsert_task' THEN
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
      id, user_id, curriculum_subject_id, notebook_id, source_evaluation_item_id,
      title, notes, due_date, priority, status, subtasks_json,
      is_completed, completed_at, client_mutation_id, updated_at, deleted_at
    )
    VALUES (
      v_id,
      v_user_id,
      v_subject_id,
      v_notebook_id,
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
          notebook_id = COALESCE(EXCLUDED.notebook_id, public.student_personal_tasks.notebook_id),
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

    IF v_notebook_id IS NOT NULL THEN
      UPDATE public.student_study_notebooks
         SET updated_at = now()
       WHERE id = v_notebook_id AND user_id = v_user_id;
    END IF;

    RETURN jsonb_build_object('ok', true, 'id', v_id);

  ELSIF p_operation = 'batch_create_tasks' THEN
    v_tasks := p_payload->'tasks';
    IF jsonb_typeof(v_tasks) <> 'array' OR jsonb_array_length(v_tasks) > 30 THEN
      RAISE EXCEPTION 'Lote de tareas inválido (máximo 30)' USING ERRCODE = '22023';
    END IF;

    FOR v_task IN SELECT * FROM jsonb_array_elements(v_tasks)
    LOOP
      IF char_length(trim(COALESCE(v_task->>'title', ''))) >= 1 THEN
        INSERT INTO public.student_personal_tasks (
          id, user_id, curriculum_subject_id, notebook_id, title, notes, due_date,
          priority, status, subtasks_json, is_completed, updated_at, deleted_at
        )
        VALUES (
          COALESCE(NULLIF(v_task->>'id', '')::uuid, gen_random_uuid()),
          v_user_id,
          NULLIF(v_task->>'curriculumSubjectId', '')::uuid,
          COALESCE(NULLIF(v_task->>'notebookId', '')::uuid, v_notebook_id),
          left(trim(v_task->>'title'), 180),
          left(COALESCE(v_task->>'notes', ''), 1200),
          NULLIF(v_task->>'dueDate', '')::date,
          CASE WHEN v_task->>'priority' IN ('low', 'medium', 'high') THEN v_task->>'priority' ELSE 'medium' END,
          'todo',
          CASE WHEN jsonb_typeof(v_task->'subtasks') = 'array' THEN v_task->'subtasks' ELSE '[]'::jsonb END,
          false,
          now(),
          NULL
        )
        ON CONFLICT (id) DO NOTHING;
        v_inserted_count := v_inserted_count + 1;
      END IF;
    END LOOP;

    IF v_notebook_id IS NOT NULL THEN
      UPDATE public.student_study_notebooks
         SET updated_at = now()
       WHERE id = v_notebook_id AND user_id = v_user_id;
    END IF;

    RETURN jsonb_build_object('ok', true, 'inserted', v_inserted_count);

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
      id, user_id, curriculum_subject_id, notebook_id, title, description,
      client_mutation_id, updated_at, deleted_at
    )
    VALUES (
      v_id,
      v_user_id,
      v_subject_id,
      v_notebook_id,
      left(trim(COALESCE(p_payload->>'title', 'Mazo de repaso')), 120),
      left(COALESCE(p_payload->>'description', ''), 400),
      p_client_mutation_id,
      now(),
      NULL
    )
    ON CONFLICT (id) DO UPDATE
      SET curriculum_subject_id = EXCLUDED.curriculum_subject_id,
          notebook_id = COALESCE(EXCLUDED.notebook_id, public.student_flashcard_decks.notebook_id),
          title = EXCLUDED.title,
          description = EXCLUDED.description,
          client_mutation_id = EXCLUDED.client_mutation_id,
          updated_at = now(),
          deleted_at = NULL
    WHERE public.student_flashcard_decks.user_id = v_user_id;

    IF v_notebook_id IS NOT NULL THEN
      UPDATE public.student_study_notebooks
         SET updated_at = now()
       WHERE id = v_notebook_id AND user_id = v_user_id;
    END IF;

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

  -- E. FUENTES Y APUNTES CORNELL (CORNELL / PDF / TEXTO PEGADO)
  ELSIF p_operation = 'upsert_note' THEN
    v_id := COALESCE(NULLIF(p_payload->>'id', '')::uuid, gen_random_uuid());
    v_subject_id := NULLIF(p_payload->>'curriculumSubjectId', '')::uuid;
    v_source_kind := CASE
      WHEN p_payload->>'sourceKind' IN ('cornell_note', 'pdf_guide', 'pasted_text') THEN p_payload->>'sourceKind'
      ELSE 'cornell_note'
    END;
    v_source_meta := CASE
      WHEN jsonb_typeof(p_payload->'sourceMeta') = 'object' THEN p_payload->'sourceMeta'
      ELSE '{}'::jsonb
    END;

    INSERT INTO public.student_study_notes (
      id, user_id, curriculum_subject_id, notebook_id, title,
      cues_text, notes_body, summary_text, is_pinned,
      source_kind, source_meta_json,
      client_mutation_id, updated_at, deleted_at
    )
    VALUES (
      v_id,
      v_user_id,
      v_subject_id,
      v_notebook_id,
      left(trim(COALESCE(p_payload->>'title', 'Fuente sin título')), 140),
      left(COALESCE(p_payload->>'cuesText', ''), 3000),
      left(COALESCE(p_payload->>'notesBody', ''), 16000),
      left(COALESCE(p_payload->>'summaryText', ''), 2000),
      COALESCE((p_payload->>'isPinned')::boolean, false),
      v_source_kind,
      v_source_meta,
      p_client_mutation_id,
      now(),
      NULL
    )
    ON CONFLICT (id) DO UPDATE
      SET curriculum_subject_id = EXCLUDED.curriculum_subject_id,
          notebook_id = COALESCE(EXCLUDED.notebook_id, public.student_study_notes.notebook_id),
          title = EXCLUDED.title,
          cues_text = EXCLUDED.cues_text,
          notes_body = EXCLUDED.notes_body,
          summary_text = EXCLUDED.summary_text,
          is_pinned = EXCLUDED.is_pinned,
          source_kind = EXCLUDED.source_kind,
          source_meta_json = EXCLUDED.source_meta_json,
          client_mutation_id = EXCLUDED.client_mutation_id,
          updated_at = now(),
          deleted_at = NULL
    WHERE public.student_study_notes.user_id = v_user_id;

    IF v_notebook_id IS NOT NULL THEN
      UPDATE public.student_study_notebooks
         SET updated_at = now()
       WHERE id = v_notebook_id AND user_id = v_user_id;
    END IF;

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

  -- F. ARTEFACTOS DEL STUDIO (MAPAS MENTALES / GUÍAS)
  ELSIF p_operation = 'upsert_artifact' THEN
    v_id := COALESCE(NULLIF(p_payload->>'id', '')::uuid, gen_random_uuid());
    v_subject_id := NULLIF(p_payload->>'curriculumSubjectId', '')::uuid;
    v_artifact_type := CASE
      WHEN p_payload->>'artifactType' IN ('mind_map', 'study_guide') THEN p_payload->>'artifactType'
      ELSE 'mind_map'
    END;

    INSERT INTO public.student_study_artifacts (
      id, user_id, curriculum_subject_id, notebook_id, artifact_type, title,
      payload_json, source_ids_json, client_mutation_id, updated_at, deleted_at
    )
    VALUES (
      v_id,
      v_user_id,
      v_subject_id,
      v_notebook_id,
      v_artifact_type,
      left(trim(COALESCE(p_payload->>'title', 'Mapa Mental')), 140),
      CASE WHEN jsonb_typeof(p_payload->'payload') = 'object' THEN p_payload->'payload' ELSE '{}'::jsonb END,
      CASE WHEN jsonb_typeof(p_payload->'sourceIds') = 'array' THEN p_payload->'sourceIds' ELSE '[]'::jsonb END,
      p_client_mutation_id,
      now(),
      NULL
    )
    ON CONFLICT (id) DO UPDATE
      SET curriculum_subject_id = EXCLUDED.curriculum_subject_id,
          notebook_id = COALESCE(EXCLUDED.notebook_id, public.student_study_artifacts.notebook_id),
          title = EXCLUDED.title,
          payload_json = EXCLUDED.payload_json,
          source_ids_json = EXCLUDED.source_ids_json,
          client_mutation_id = EXCLUDED.client_mutation_id,
          updated_at = now(),
          deleted_at = NULL
    WHERE public.student_study_artifacts.user_id = v_user_id;

    IF v_notebook_id IS NOT NULL THEN
      UPDATE public.student_study_notebooks
         SET updated_at = now()
       WHERE id = v_notebook_id AND user_id = v_user_id;
    END IF;

    RETURN jsonb_build_object('ok', true, 'id', v_id);

  ELSIF p_operation = 'delete_artifact' THEN
    v_id := (p_payload->>'id')::uuid;
    UPDATE public.student_study_artifacts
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
