-- ============================================================================
-- S.I.G.A. · Migración 00043 — Aula Virtual Unificada (Experiencia LMS Moodle)
-- Migración 100 % DDL pura (sin INSERTs de datos ni credenciales)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. EXTENSIONES A TABLAS EXISTENTES DEL LMS
-- ----------------------------------------------------------------------------
ALTER TABLE public.virtual_courses
  ADD COLUMN IF NOT EXISTS banner_url TEXT,
  ADD COLUMN IF NOT EXISTS accent_color TEXT,
  ADD COLUMN IF NOT EXISTS course_purpose TEXT,
  ADD COLUMN IF NOT EXISTS curricular_competency TEXT,
  ADD COLUMN IF NOT EXISTS professional_competency TEXT,
  ADD COLUMN IF NOT EXISTS facilitator_bio TEXT,
  ADD COLUMN IF NOT EXISTS facilitator_email TEXT,
  ADD COLUMN IF NOT EXISTS facilitator_contact_url TEXT,
  ADD COLUMN IF NOT EXISTS schedule_notes TEXT,
  ADD COLUMN IF NOT EXISTS live_links_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS template_initialized BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.course_modules
  ADD COLUMN IF NOT EXISTS summary TEXT,
  ADD COLUMN IF NOT EXISTS is_home_tab BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

DROP TRIGGER IF EXISTS trg_course_modules_updated_at ON public.course_modules;
CREATE TRIGGER trg_course_modules_updated_at
  BEFORE UPDATE ON public.course_modules
  FOR EACH ROW
  WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION siga_internal.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_course_modules_home_tab
  ON public.course_modules(virtual_course_id, is_home_tab DESC, sort_order ASC);

DO $$
DECLARE
  v_conname TEXT;
BEGIN
  FOR v_conname IN
    SELECT c.conname
      FROM pg_catalog.pg_constraint c
     WHERE c.conrelid = 'public.course_materials'::regclass
       AND c.contype = 'c'
       AND pg_catalog.pg_get_constraintdef(c.oid) ILIKE '%material_type%'
  LOOP
    EXECUTE format('ALTER TABLE public.course_materials DROP CONSTRAINT %I', v_conname);
  END LOOP;
END
$$;

ALTER TABLE public.course_materials
  ALTER COLUMN storage_path_or_url DROP NOT NULL;

ALTER TABLE public.course_materials
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS content_markdown TEXT,
  ADD COLUMN IF NOT EXISTS section_group TEXT,
  ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_visible BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS file_storage_key TEXT,
  ADD COLUMN IF NOT EXISTS file_name TEXT,
  ADD COLUMN IF NOT EXISTS file_mime_type TEXT,
  ADD COLUMN IF NOT EXISTS file_size_bytes INTEGER,
  ADD COLUMN IF NOT EXISTS live_schedule_label TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.course_materials
  ADD CONSTRAINT chk_course_materials_material_type CHECK (
    material_type IN (
      'pdf',
      'slides',
      'video_link',
      'code_snippet',
      'guide',
      'live_class',
      'url',
      'page',
      'label',
      'file'
    )
  );

DROP TRIGGER IF EXISTS trg_course_materials_updated_at ON public.course_materials;
CREATE TRIGGER trg_course_materials_updated_at
  BEFORE UPDATE ON public.course_materials
  FOR EACH ROW
  WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION siga_internal.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_course_materials_module_order
  ON public.course_materials(course_module_id, sort_order ASC, created_at ASC);

ALTER TABLE public.assignments
  ADD COLUMN IF NOT EXISTS section_group TEXT,
  ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_visible BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_assignments_module_order
  ON public.assignments(course_module_id, sort_order ASC, created_at ASC);

DO $$
DECLARE
  v_conname TEXT;
BEGIN
  FOR v_conname IN
    SELECT c.conname
      FROM pg_catalog.pg_constraint c
     WHERE c.conrelid = 'public.assignment_submissions'::regclass
       AND c.contype = 'c'
       AND (
         pg_catalog.pg_get_constraintdef(c.oid) ILIKE '%file_path%'
         OR pg_catalog.pg_get_constraintdef(c.oid) ILIKE '%text_answer%'
       )
  LOOP
    EXECUTE format('ALTER TABLE public.assignment_submissions DROP CONSTRAINT %I', v_conname);
  END LOOP;
END
$$;

ALTER TABLE public.assignment_submissions
  ADD COLUMN IF NOT EXISTS file_storage_key TEXT,
  ADD COLUMN IF NOT EXISTS file_name TEXT,
  ADD COLUMN IF NOT EXISTS file_mime_type TEXT,
  ADD COLUMN IF NOT EXISTS file_size_bytes INTEGER;

ALTER TABLE public.assignment_submissions
  ADD CONSTRAINT chk_assignment_submissions_payload CHECK (
    file_path IS NOT NULL OR file_storage_key IS NOT NULL OR text_answer IS NOT NULL
  );

ALTER TABLE public.online_exams
  ADD COLUMN IF NOT EXISTS course_module_id UUID REFERENCES public.course_modules(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS section_group TEXT,
  ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_online_exams_module_id
  ON public.online_exams(course_module_id)
  WHERE course_module_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 2. NUEVAS TABLAS: FOROS DEL CURSO, COMPLETADOS Y ÚLTIMO ACCESO
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.course_forums (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  virtual_course_id UUID NOT NULL REFERENCES public.virtual_courses(id) ON DELETE CASCADE,
  course_module_id UUID REFERENCES public.course_modules(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  forum_type TEXT NOT NULL DEFAULT 'general' CHECK (
    forum_type IN ('announcements', 'qa', 'general')
  ),
  section_group TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_visible BOOLEAN NOT NULL DEFAULT true,
  is_locked BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_course_forums_course_order
  ON public.course_forums(virtual_course_id, sort_order ASC, created_at ASC);

DROP TRIGGER IF EXISTS trg_course_forums_updated_at ON public.course_forums;
CREATE TRIGGER trg_course_forums_updated_at
  BEFORE UPDATE ON public.course_forums
  FOR EACH ROW
  WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION siga_internal.set_updated_at();

CREATE TABLE IF NOT EXISTS public.course_forum_topics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  forum_id UUID NOT NULL REFERENCES public.course_forums(id) ON DELETE CASCADE,
  author_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  is_locked BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_course_forum_topics_forum
  ON public.course_forum_topics(forum_id, is_pinned DESC, updated_at DESC);

DROP TRIGGER IF EXISTS trg_course_forum_topics_updated_at ON public.course_forum_topics;
CREATE TRIGGER trg_course_forum_topics_updated_at
  BEFORE UPDATE ON public.course_forum_topics
  FOR EACH ROW
  WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION siga_internal.set_updated_at();

CREATE TABLE IF NOT EXISTS public.course_forum_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id UUID NOT NULL REFERENCES public.course_forum_topics(id) ON DELETE CASCADE,
  author_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  parent_post_id UUID REFERENCES public.course_forum_posts(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  is_teacher_endorsed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_course_forum_posts_topic
  ON public.course_forum_posts(topic_id, created_at ASC);

DROP TRIGGER IF EXISTS trg_course_forum_posts_updated_at ON public.course_forum_posts;
CREATE TRIGGER trg_course_forum_posts_updated_at
  BEFORE UPDATE ON public.course_forum_posts
  FOR EACH ROW
  WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION siga_internal.set_updated_at();

CREATE TABLE IF NOT EXISTS public.course_item_completions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  virtual_course_id UUID NOT NULL REFERENCES public.virtual_courses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  item_kind TEXT NOT NULL CHECK (item_kind IN ('material', 'assignment', 'exam', 'forum')),
  item_id UUID NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, item_kind, item_id)
);

CREATE INDEX IF NOT EXISTS idx_course_item_completions_course_user
  ON public.course_item_completions(virtual_course_id, user_id);

CREATE TABLE IF NOT EXISTS public.course_user_access (
  virtual_course_id UUID NOT NULL REFERENCES public.virtual_courses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  last_accessed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  visit_count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (virtual_course_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_course_user_access_user_recent
  ON public.course_user_access(user_id, last_accessed_at DESC);

ALTER TABLE public.course_forums ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_forum_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_forum_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_item_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_user_access ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 3. HELPERS RLS Y ENDURECIMIENTO DE TABLAS HIJAS DEL LMS
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION siga_internal.can_manage_virtual_course(p_virtual_course_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.virtual_courses vc
      JOIN public.teacher_assignments ta ON ta.id = vc.teacher_assignment_id
      LEFT JOIN public.sections s ON s.id = ta.section_id
     WHERE vc.id = p_virtual_course_id
       AND (
         siga_internal.teaches_assignment(vc.teacher_assignment_id)
         OR siga_internal.has_any_role(ARRAY['direccion', 'subdirector_academico', 'subdirector_tecnico'])
         OR (s.mencion_id IS NOT NULL AND siga_internal.is_coord_of_mencion(s.mencion_id))
       )
  );
$$;

REVOKE ALL ON FUNCTION siga_internal.can_manage_virtual_course(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION siga_internal.can_manage_virtual_course(UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION siga_internal.can_access_virtual_course(p_virtual_course_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT siga_internal.can_manage_virtual_course(p_virtual_course_id)
      OR siga_internal.has_any_role(ARRAY[
        'control_estudios',
        'coordinador_formacion_cientifica',
        'coordinador_formacion_general'
      ])
      OR (
        siga_internal.is_verified_workspace()
        AND EXISTS (
          SELECT 1
            FROM public.virtual_courses vc
            JOIN public.teacher_assignments ta ON ta.id = vc.teacher_assignment_id
            JOIN public.enrollments e
              ON e.section_id = ta.section_id
             AND e.school_year_id = ta.school_year_id
           WHERE vc.id = p_virtual_course_id
             AND vc.is_published = true
             AND e.student_user_id = siga_internal.current_user_id()
             AND e.deleted_at IS NULL
        )
      );
$$;

REVOKE ALL ON FUNCTION siga_internal.can_access_virtual_course(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION siga_internal.can_access_virtual_course(UUID) TO authenticated, service_role;

-- Actualizar políticas de escritura en virtual_courses para incluir subdirección y coord. mención
DROP POLICY IF EXISTS pol_virtual_courses_insert ON public.virtual_courses;
CREATE POLICY pol_virtual_courses_insert ON public.virtual_courses FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT siga_internal.teaches_assignment(teacher_assignment_id))
    OR (SELECT siga_internal.has_any_role(ARRAY['direccion', 'subdirector_academico', 'subdirector_tecnico']))
    OR EXISTS (
      SELECT 1 FROM public.teacher_assignments ta
      JOIN public.sections s ON s.id = ta.section_id
       WHERE ta.id = virtual_courses.teacher_assignment_id
         AND (SELECT siga_internal.is_coord_of_mencion(s.mencion_id))
    )
  );

DROP POLICY IF EXISTS pol_virtual_courses_update ON public.virtual_courses;
CREATE POLICY pol_virtual_courses_update ON public.virtual_courses FOR UPDATE TO authenticated
  USING ((SELECT siga_internal.can_manage_virtual_course(id)))
  WITH CHECK ((SELECT siga_internal.can_manage_virtual_course(id)));

DROP POLICY IF EXISTS pol_virtual_courses_delete ON public.virtual_courses;
CREATE POLICY pol_virtual_courses_delete ON public.virtual_courses FOR DELETE TO authenticated
  USING ((SELECT siga_internal.can_manage_virtual_course(id)));

-- Endurecer course_modules
DROP POLICY IF EXISTS pol_course_modules_select ON public.course_modules;
CREATE POLICY pol_course_modules_select ON public.course_modules FOR SELECT TO authenticated
  USING (
    (SELECT siga_internal.can_manage_virtual_course(virtual_course_id))
    OR (is_visible = true AND (SELECT siga_internal.can_access_virtual_course(virtual_course_id)))
  );

DROP POLICY IF EXISTS pol_course_modules_insert ON public.course_modules;
CREATE POLICY pol_course_modules_insert ON public.course_modules FOR INSERT TO authenticated
  WITH CHECK ((SELECT siga_internal.can_manage_virtual_course(virtual_course_id)));

DROP POLICY IF EXISTS pol_course_modules_update ON public.course_modules;
CREATE POLICY pol_course_modules_update ON public.course_modules FOR UPDATE TO authenticated
  USING ((SELECT siga_internal.can_manage_virtual_course(virtual_course_id)))
  WITH CHECK ((SELECT siga_internal.can_manage_virtual_course(virtual_course_id)));

DROP POLICY IF EXISTS pol_course_modules_delete ON public.course_modules;
CREATE POLICY pol_course_modules_delete ON public.course_modules FOR DELETE TO authenticated
  USING ((SELECT siga_internal.can_manage_virtual_course(virtual_course_id)));

-- Endurecer course_materials
DROP POLICY IF EXISTS pol_course_materials_select ON public.course_materials;
CREATE POLICY pol_course_materials_select ON public.course_materials FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.course_modules cm
       WHERE cm.id = course_materials.course_module_id
         AND (
           (SELECT siga_internal.can_manage_virtual_course(cm.virtual_course_id))
           OR (
             cm.is_visible = true
             AND course_materials.is_visible = true
             AND (SELECT siga_internal.can_access_virtual_course(cm.virtual_course_id))
           )
         )
    )
  );

DROP POLICY IF EXISTS pol_course_materials_insert ON public.course_materials;
CREATE POLICY pol_course_materials_insert ON public.course_materials FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.course_modules cm
       WHERE cm.id = course_materials.course_module_id
         AND (SELECT siga_internal.can_manage_virtual_course(cm.virtual_course_id))
    )
  );

DROP POLICY IF EXISTS pol_course_materials_update ON public.course_materials;
CREATE POLICY pol_course_materials_update ON public.course_materials FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.course_modules cm
       WHERE cm.id = course_materials.course_module_id
         AND (SELECT siga_internal.can_manage_virtual_course(cm.virtual_course_id))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.course_modules cm
       WHERE cm.id = course_materials.course_module_id
         AND (SELECT siga_internal.can_manage_virtual_course(cm.virtual_course_id))
    )
  );

DROP POLICY IF EXISTS pol_course_materials_delete ON public.course_materials;
CREATE POLICY pol_course_materials_delete ON public.course_materials FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.course_modules cm
       WHERE cm.id = course_materials.course_module_id
         AND (SELECT siga_internal.can_manage_virtual_course(cm.virtual_course_id))
    )
  );

-- Endurecer assignments
DROP POLICY IF EXISTS pol_assignments_select ON public.assignments;
CREATE POLICY pol_assignments_select ON public.assignments FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.course_modules cm
       WHERE cm.id = assignments.course_module_id
         AND (
           (SELECT siga_internal.can_manage_virtual_course(cm.virtual_course_id))
           OR (
             cm.is_visible = true
             AND assignments.is_visible = true
             AND (SELECT siga_internal.can_access_virtual_course(cm.virtual_course_id))
           )
         )
    )
  );

DROP POLICY IF EXISTS pol_assignments_insert ON public.assignments;
CREATE POLICY pol_assignments_insert ON public.assignments FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.course_modules cm
       WHERE cm.id = assignments.course_module_id
         AND (SELECT siga_internal.can_manage_virtual_course(cm.virtual_course_id))
    )
  );

DROP POLICY IF EXISTS pol_assignments_update ON public.assignments;
CREATE POLICY pol_assignments_update ON public.assignments FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.course_modules cm
       WHERE cm.id = assignments.course_module_id
         AND (SELECT siga_internal.can_manage_virtual_course(cm.virtual_course_id))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.course_modules cm
       WHERE cm.id = assignments.course_module_id
         AND (SELECT siga_internal.can_manage_virtual_course(cm.virtual_course_id))
    )
  );

DROP POLICY IF EXISTS pol_assignments_delete ON public.assignments;
CREATE POLICY pol_assignments_delete ON public.assignments FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.course_modules cm
       WHERE cm.id = assignments.course_module_id
         AND (SELECT siga_internal.can_manage_virtual_course(cm.virtual_course_id))
    )
  );

-- Endurecer assignment_submissions (soporte gestión por staff del curso)
DROP POLICY IF EXISTS pol_assignment_submissions_select ON public.assignment_submissions;
CREATE POLICY pol_assignment_submissions_select ON public.assignment_submissions FOR SELECT TO authenticated
  USING (
    (SELECT siga_internal.owns_enrollment(enrollment_id))
    OR EXISTS (
      SELECT 1 FROM public.assignments a
      JOIN public.course_modules cm ON cm.id = a.course_module_id
       WHERE a.id = assignment_submissions.assignment_id
         AND (SELECT siga_internal.can_access_virtual_course(cm.virtual_course_id))
         AND NOT (SELECT siga_internal.has_any_role(ARRAY['estudiante']))
    )
    OR (SELECT siga_internal.teaches_enrollment(enrollment_id))
    OR (SELECT siga_internal.has_any_role(ARRAY['direccion', 'subdirector_academico', 'subdirector_tecnico', 'control_estudios']))
  );

DROP POLICY IF EXISTS pol_assignment_submissions_update ON public.assignment_submissions;
CREATE POLICY pol_assignment_submissions_update ON public.assignment_submissions FOR UPDATE TO authenticated
  USING (
    (SELECT siga_internal.owns_enrollment(enrollment_id))
    OR EXISTS (
      SELECT 1 FROM public.assignments a
      JOIN public.course_modules cm ON cm.id = a.course_module_id
       WHERE a.id = assignment_submissions.assignment_id
         AND (SELECT siga_internal.can_manage_virtual_course(cm.virtual_course_id))
    )
  )
  WITH CHECK (
    (SELECT siga_internal.owns_enrollment(enrollment_id))
    OR EXISTS (
      SELECT 1 FROM public.assignments a
      JOIN public.course_modules cm ON cm.id = a.course_module_id
       WHERE a.id = assignment_submissions.assignment_id
         AND (SELECT siga_internal.can_manage_virtual_course(cm.virtual_course_id))
    )
  );

-- Endurecer online_exams y exam_questions
DROP POLICY IF EXISTS pol_online_exams_select ON public.online_exams;
CREATE POLICY pol_online_exams_select ON public.online_exams FOR SELECT TO authenticated
  USING ((SELECT siga_internal.can_access_virtual_course(virtual_course_id)));

DROP POLICY IF EXISTS pol_online_exams_insert ON public.online_exams;
CREATE POLICY pol_online_exams_insert ON public.online_exams FOR INSERT TO authenticated
  WITH CHECK ((SELECT siga_internal.can_manage_virtual_course(virtual_course_id)));

DROP POLICY IF EXISTS pol_online_exams_update ON public.online_exams;
CREATE POLICY pol_online_exams_update ON public.online_exams FOR UPDATE TO authenticated
  USING ((SELECT siga_internal.can_manage_virtual_course(virtual_course_id)))
  WITH CHECK ((SELECT siga_internal.can_manage_virtual_course(virtual_course_id)));

DROP POLICY IF EXISTS pol_online_exams_delete ON public.online_exams;
CREATE POLICY pol_online_exams_delete ON public.online_exams FOR DELETE TO authenticated
  USING ((SELECT siga_internal.can_manage_virtual_course(virtual_course_id)));

DROP POLICY IF EXISTS pol_exam_questions_teacher_select ON public.exam_questions;
CREATE POLICY pol_exam_questions_teacher_select ON public.exam_questions FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.online_exams oe
       WHERE oe.id = exam_questions.online_exam_id
         AND (SELECT siga_internal.can_manage_virtual_course(oe.virtual_course_id))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.online_exams oe
       WHERE oe.id = exam_questions.online_exam_id
         AND (SELECT siga_internal.can_manage_virtual_course(oe.virtual_course_id))
    )
  );

-- Políticas RLS para course_forums
DROP POLICY IF EXISTS pol_course_forums_select ON public.course_forums;
CREATE POLICY pol_course_forums_select ON public.course_forums FOR SELECT TO authenticated
  USING (
    (SELECT siga_internal.can_manage_virtual_course(virtual_course_id))
    OR (is_visible = true AND (SELECT siga_internal.can_access_virtual_course(virtual_course_id)))
  );

DROP POLICY IF EXISTS pol_course_forums_insert ON public.course_forums;
CREATE POLICY pol_course_forums_insert ON public.course_forums FOR INSERT TO authenticated
  WITH CHECK ((SELECT siga_internal.can_manage_virtual_course(virtual_course_id)));

DROP POLICY IF EXISTS pol_course_forums_update ON public.course_forums;
CREATE POLICY pol_course_forums_update ON public.course_forums FOR UPDATE TO authenticated
  USING ((SELECT siga_internal.can_manage_virtual_course(virtual_course_id)))
  WITH CHECK ((SELECT siga_internal.can_manage_virtual_course(virtual_course_id)));

DROP POLICY IF EXISTS pol_course_forums_delete ON public.course_forums;
CREATE POLICY pol_course_forums_delete ON public.course_forums FOR DELETE TO authenticated
  USING ((SELECT siga_internal.can_manage_virtual_course(virtual_course_id)));

-- Políticas RLS para course_forum_topics
DROP POLICY IF EXISTS pol_course_forum_topics_select ON public.course_forum_topics;
CREATE POLICY pol_course_forum_topics_select ON public.course_forum_topics FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.course_forums cf
       WHERE cf.id = course_forum_topics.forum_id
         AND (
           (SELECT siga_internal.can_manage_virtual_course(cf.virtual_course_id))
           OR (cf.is_visible = true AND (SELECT siga_internal.can_access_virtual_course(cf.virtual_course_id)))
         )
    )
  );

DROP POLICY IF EXISTS pol_course_forum_topics_insert ON public.course_forum_topics;
CREATE POLICY pol_course_forum_topics_insert ON public.course_forum_topics FOR INSERT TO authenticated
  WITH CHECK (
    author_user_id = (SELECT siga_internal.current_user_id())
    AND EXISTS (
      SELECT 1 FROM public.course_forums cf
       WHERE cf.id = course_forum_topics.forum_id
         AND (
           (SELECT siga_internal.can_manage_virtual_course(cf.virtual_course_id))
           OR (
             cf.forum_type <> 'announcements'
             AND cf.is_visible = true
             AND cf.is_locked = false
             AND (SELECT siga_internal.can_access_virtual_course(cf.virtual_course_id))
           )
         )
    )
  );

DROP POLICY IF EXISTS pol_course_forum_topics_update ON public.course_forum_topics;
CREATE POLICY pol_course_forum_topics_update ON public.course_forum_topics FOR UPDATE TO authenticated
  USING (
    author_user_id = (SELECT siga_internal.current_user_id())
    OR EXISTS (
      SELECT 1 FROM public.course_forums cf
       WHERE cf.id = course_forum_topics.forum_id
         AND (SELECT siga_internal.can_manage_virtual_course(cf.virtual_course_id))
    )
  )
  WITH CHECK (
    author_user_id = (SELECT siga_internal.current_user_id())
    OR EXISTS (
      SELECT 1 FROM public.course_forums cf
       WHERE cf.id = course_forum_topics.forum_id
         AND (SELECT siga_internal.can_manage_virtual_course(cf.virtual_course_id))
    )
  );

DROP POLICY IF EXISTS pol_course_forum_topics_delete ON public.course_forum_topics;
CREATE POLICY pol_course_forum_topics_delete ON public.course_forum_topics FOR DELETE TO authenticated
  USING (
    author_user_id = (SELECT siga_internal.current_user_id())
    OR EXISTS (
      SELECT 1 FROM public.course_forums cf
       WHERE cf.id = course_forum_topics.forum_id
         AND (SELECT siga_internal.can_manage_virtual_course(cf.virtual_course_id))
    )
  );

-- Políticas RLS para course_forum_posts
DROP POLICY IF EXISTS pol_course_forum_posts_select ON public.course_forum_posts;
CREATE POLICY pol_course_forum_posts_select ON public.course_forum_posts FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
        FROM public.course_forum_topics t
        JOIN public.course_forums cf ON cf.id = t.forum_id
       WHERE t.id = course_forum_posts.topic_id
         AND (
           (SELECT siga_internal.can_manage_virtual_course(cf.virtual_course_id))
           OR (cf.is_visible = true AND (SELECT siga_internal.can_access_virtual_course(cf.virtual_course_id)))
         )
    )
  );

DROP POLICY IF EXISTS pol_course_forum_posts_insert ON public.course_forum_posts;
CREATE POLICY pol_course_forum_posts_insert ON public.course_forum_posts FOR INSERT TO authenticated
  WITH CHECK (
    author_user_id = (SELECT siga_internal.current_user_id())
    AND EXISTS (
      SELECT 1
        FROM public.course_forum_topics t
        JOIN public.course_forums cf ON cf.id = t.forum_id
       WHERE t.id = course_forum_posts.topic_id
         AND (
           (SELECT siga_internal.can_manage_virtual_course(cf.virtual_course_id))
           OR (
             cf.is_visible = true
             AND cf.is_locked = false
             AND t.is_locked = false
             AND (SELECT siga_internal.can_access_virtual_course(cf.virtual_course_id))
           )
         )
    )
  );

DROP POLICY IF EXISTS pol_course_forum_posts_update ON public.course_forum_posts;
CREATE POLICY pol_course_forum_posts_update ON public.course_forum_posts FOR UPDATE TO authenticated
  USING (
    author_user_id = (SELECT siga_internal.current_user_id())
    OR EXISTS (
      SELECT 1
        FROM public.course_forum_topics t
        JOIN public.course_forums cf ON cf.id = t.forum_id
       WHERE t.id = course_forum_posts.topic_id
         AND (SELECT siga_internal.can_manage_virtual_course(cf.virtual_course_id))
    )
  )
  WITH CHECK (
    author_user_id = (SELECT siga_internal.current_user_id())
    OR EXISTS (
      SELECT 1
        FROM public.course_forum_topics t
        JOIN public.course_forums cf ON cf.id = t.forum_id
       WHERE t.id = course_forum_posts.topic_id
         AND (SELECT siga_internal.can_manage_virtual_course(cf.virtual_course_id))
    )
  );

DROP POLICY IF EXISTS pol_course_forum_posts_delete ON public.course_forum_posts;
CREATE POLICY pol_course_forum_posts_delete ON public.course_forum_posts FOR DELETE TO authenticated
  USING (
    author_user_id = (SELECT siga_internal.current_user_id())
    OR EXISTS (
      SELECT 1
        FROM public.course_forum_topics t
        JOIN public.course_forums cf ON cf.id = t.forum_id
       WHERE t.id = course_forum_posts.topic_id
         AND (SELECT siga_internal.can_manage_virtual_course(cf.virtual_course_id))
    )
  );

-- Políticas RLS para course_item_completions
DROP POLICY IF EXISTS pol_course_item_completions_select ON public.course_item_completions;
CREATE POLICY pol_course_item_completions_select ON public.course_item_completions FOR SELECT TO authenticated
  USING (
    user_id = (SELECT siga_internal.current_user_id())
    OR (SELECT siga_internal.can_manage_virtual_course(virtual_course_id))
  );

DROP POLICY IF EXISTS pol_course_item_completions_insert ON public.course_item_completions;
CREATE POLICY pol_course_item_completions_insert ON public.course_item_completions FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT siga_internal.current_user_id())
    AND (SELECT siga_internal.can_access_virtual_course(virtual_course_id))
  );

DROP POLICY IF EXISTS pol_course_item_completions_delete ON public.course_item_completions;
CREATE POLICY pol_course_item_completions_delete ON public.course_item_completions FOR DELETE TO authenticated
  USING (user_id = (SELECT siga_internal.current_user_id()));

-- Políticas RLS para course_user_access
DROP POLICY IF EXISTS pol_course_user_access_select ON public.course_user_access;
CREATE POLICY pol_course_user_access_select ON public.course_user_access FOR SELECT TO authenticated
  USING (
    user_id = (SELECT siga_internal.current_user_id())
    OR (SELECT siga_internal.can_access_virtual_course(virtual_course_id))
  );

DROP POLICY IF EXISTS pol_course_user_access_insert ON public.course_user_access;
CREATE POLICY pol_course_user_access_insert ON public.course_user_access FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT siga_internal.current_user_id())
    AND (SELECT siga_internal.can_access_virtual_course(virtual_course_id))
  );

DROP POLICY IF EXISTS pol_course_user_access_update ON public.course_user_access;
CREATE POLICY pol_course_user_access_update ON public.course_user_access FOR UPDATE TO authenticated
  USING (user_id = (SELECT siga_internal.current_user_id()))
  WITH CHECK (user_id = (SELECT siga_internal.current_user_id()));

-- ----------------------------------------------------------------------------
-- 4. RPCS SECURITY DEFINER PARA ACCESO, PARTICIPANTES Y PLANTILLA INICIAL
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.siga_touch_course_access(
  p_virtual_course_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
BEGIN
  IF v_actor_id IS NULL THEN
    RETURN;
  END IF;

  IF NOT siga_internal.can_access_virtual_course(p_virtual_course_id) THEN
    RETURN;
  END IF;

  INSERT INTO public.course_user_access (
    virtual_course_id, user_id, last_accessed_at, visit_count
  )
  VALUES (p_virtual_course_id, v_actor_id, now(), 1)
  ON CONFLICT (virtual_course_id, user_id)
  DO UPDATE SET
    last_accessed_at = now(),
    visit_count = public.course_user_access.visit_count + 1;
END;
$$;

REVOKE ALL ON FUNCTION public.siga_touch_course_access(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_touch_course_access(UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.siga_get_course_participants(
  p_virtual_course_id UUID
)
RETURNS TABLE (
  user_id UUID,
  full_name TEXT,
  avatar_url TEXT,
  course_role TEXT,
  last_accessed_at TIMESTAMPTZ,
  completed_items_count INTEGER,
  cedula TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_can_manage BOOLEAN := false;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Sesión institucional requerida' USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.can_access_virtual_course(p_virtual_course_id) THEN
    RAISE EXCEPTION 'No autorizado para consultar los participantes de este curso' USING ERRCODE = '42501';
  END IF;

  v_can_manage := siga_internal.can_manage_virtual_course(p_virtual_course_id);

  RETURN QUERY
  WITH course_ctx AS (
    SELECT vc.id AS virtual_course_id,
           ta.teacher_user_id,
           ta.section_id,
           ta.school_year_id
      FROM public.virtual_courses vc
      JOIN public.teacher_assignments ta ON ta.id = vc.teacher_assignment_id
     WHERE vc.id = p_virtual_course_id
     LIMIT 1
  ),
  teacher_row AS (
    SELECT u.id AS user_id,
           TRIM(u.first_name || ' ' || u.last_name) AS full_name,
           u.avatar_webp_url AS avatar_url,
           'teacher'::text AS course_role,
           cua.last_accessed_at,
           0::integer AS completed_items_count,
           NULL::text AS cedula
      FROM course_ctx cc
      JOIN public.users u ON u.id = cc.teacher_user_id
      LEFT JOIN public.course_user_access cua
        ON cua.virtual_course_id = cc.virtual_course_id
       AND cua.user_id = u.id
     WHERE u.deleted_at IS NULL
  ),
  student_rows AS (
    SELECT u.id AS user_id,
           TRIM(u.first_name || ' ' || u.last_name) AS full_name,
           u.avatar_webp_url AS avatar_url,
           'student'::text AS course_role,
           cua.last_accessed_at,
           CASE
             WHEN v_can_manage OR u.id = v_actor_id THEN COALESCE((
               SELECT count(*)::integer
                 FROM public.course_item_completions cic
                WHERE cic.virtual_course_id = cc.virtual_course_id
                  AND cic.user_id = u.id
             ), 0)
             ELSE 0
           END AS completed_items_count,
           CASE
             WHEN v_can_manage THEN u.cedula
             ELSE NULL::text
           END AS cedula
      FROM course_ctx cc
      JOIN public.enrollments e
        ON e.section_id = cc.section_id
       AND e.school_year_id = cc.school_year_id
       AND e.deleted_at IS NULL
      JOIN public.users u ON u.id = e.student_user_id
      LEFT JOIN public.course_user_access cua
        ON cua.virtual_course_id = cc.virtual_course_id
       AND cua.user_id = u.id
     WHERE u.deleted_at IS NULL
  )
  SELECT * FROM teacher_row
  UNION ALL
  SELECT * FROM student_rows
  ORDER BY course_role DESC, full_name ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.siga_get_course_participants(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_get_course_participants(UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.siga_initialize_course_starter_template(
  p_virtual_course_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_home_module_id UUID;
  v_has_materials BOOLEAN := false;
  v_has_forums BOOLEAN := false;
  v_has_topics BOOLEAN := false;
  v_teacher_name TEXT;
  v_teacher_email TEXT;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Sesión institucional requerida' USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.can_manage_virtual_course(p_virtual_course_id) THEN
    RAISE EXCEPTION 'Sin autorización para estructurar este curso' USING ERRCODE = '42501';
  END IF;

  SELECT TRIM(u.first_name || ' ' || u.last_name),
         u.institutional_email
    INTO v_teacher_name, v_teacher_email
    FROM public.virtual_courses vc
    JOIN public.teacher_assignments ta ON ta.id = vc.teacher_assignment_id
    JOIN public.users u ON u.id = ta.teacher_user_id
   WHERE vc.id = p_virtual_course_id
   LIMIT 1;

  SELECT id
    INTO v_home_module_id
    FROM public.course_modules
   WHERE virtual_course_id = p_virtual_course_id
     AND is_home_tab = true
   ORDER BY sort_order ASC, created_at ASC
   LIMIT 1;

  IF v_home_module_id IS NULL THEN
    INSERT INTO public.course_modules (
      virtual_course_id, title, summary, sort_order, is_visible, is_home_tab
    )
    VALUES (
      p_virtual_course_id,
      'Inicio',
      'Presentación de la asignatura, información curricular y espacios de interacción.',
      0,
      true,
      true
    )
    RETURNING id INTO v_home_module_id;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.course_materials WHERE course_module_id = v_home_module_id
  ) INTO v_has_materials;

  IF NOT v_has_materials THEN
    INSERT INTO public.course_materials (
      course_module_id, title, material_type, description, content_markdown, section_group, sort_order, is_visible, rag_status
    )
    VALUES
      (
        v_home_module_id,
        'Facilitador del Curso',
        'page',
        'Datos de contacto, horario de atención y orientaciones iniciales del docente.',
        'Docente titular: ' || COALESCE(v_teacher_name, 'Por asignar') || E'\n' ||
        'Correo institucional: ' || COALESCE(v_teacher_email, 'Disponible en el aula') || E'\n\n' ||
        'Utiliza este espacio para publicar tus criterios de acompañamiento, horarios de consulta y acuerdos de convivencia.',
        'Información Curricular',
        1,
        true,
        'not_applicable'
      ),
      (
        v_home_module_id,
        'Sinóptico de la Unidad Curricular',
        'page',
        'Propósito formativo, competencias clave y estructura de contenidos de la asignatura.',
        'Describe aquí los propósitos de aprendizaje, ejes temáticos del año escolar y bibliografía recomendada para la asignatura.',
        'Información Curricular',
        2,
        true,
        'not_applicable'
      ),
      (
        v_home_module_id,
        'Cronograma de Actividades',
        'page',
        'Calendario orientativo de encuentros, entregas y evaluaciones del Momento Pedagógico.',
        'Publica las semanas clave de trabajo, fechas estimadas de evaluaciones y pautas de entrega.',
        'Información Curricular',
        3,
        true,
        'not_applicable'
      );
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.course_forums WHERE virtual_course_id = p_virtual_course_id
  ) INTO v_has_forums;

  IF NOT v_has_forums THEN
    INSERT INTO public.course_forums (
      virtual_course_id, course_module_id, title, description, forum_type, section_group, sort_order, is_visible, is_locked, created_by
    )
    VALUES
      (
        p_virtual_course_id,
        v_home_module_id,
        'Cartelera Informativa',
        'Avisos oficiales, recordatorios de clases y cambios de horario publicados por el docente.',
        'announcements',
        'Espacio de Interacción',
        10,
        true,
        false,
        v_actor_id
      ),
      (
        p_virtual_course_id,
        v_home_module_id,
        'Foro de Bienvenida',
        'Preséntate ante el grupo, comparte tus expectativas y conoce a tus compañeros de sección.',
        'general',
        'Espacio de Interacción',
        11,
        true,
        false,
        v_actor_id
      ),
      (
        p_virtual_course_id,
        v_home_module_id,
        'Foro de Dudas',
        'Espacio colaborativo para consultas académicas sobre guías, prácticas y evaluaciones.',
        'qa',
        'Espacio de Interacción',
        12,
        true,
        false,
        v_actor_id
      ),
      (
        p_virtual_course_id,
        v_home_module_id,
        'Cafetín Virtual',
        'Conversación abierta para compartir recursos, noticias de la mención e ideas de clase.',
        'general',
        'Espacio de Interacción',
        13,
        true,
        false,
        v_actor_id
      );
  END IF;

  SELECT EXISTS (
    SELECT 1
      FROM public.course_modules
     WHERE virtual_course_id = p_virtual_course_id
       AND is_home_tab = false
  ) INTO v_has_topics;

  IF NOT v_has_topics THEN
    INSERT INTO public.course_modules (
      virtual_course_id, title, summary, sort_order, is_visible, is_home_tab
    )
    VALUES (
      p_virtual_course_id,
      'Tema 1',
      'Primera unidad temática del período escolar.',
      1,
      true,
      false
    );
  END IF;

  UPDATE public.virtual_courses
     SET template_initialized = true
   WHERE id = p_virtual_course_id;

  RETURN jsonb_build_object(
    'ok', true,
    'home_module_id', v_home_module_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_initialize_course_starter_template(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_initialize_course_starter_template(UUID) TO authenticated, service_role;
