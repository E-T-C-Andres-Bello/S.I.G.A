import type { PoolClient, QueryResultRow } from "pg";
import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import { isNeonDatabaseConfigured, withUserDb } from "@/lib/db/neon";
import { EVALUATION_TYPE_LABELS } from "@/features/estudiante/curriculum-tracks";
import {
  STUDY_NOTEBOOK_ICONS,
  studySubtaskSchema,
  type StudyAmbientSound,
  type StudyArtifactItem,
  type StudyArtifactType,
  type StudyFlashcardDeckItem,
  type StudyFlashcardItem,
  type StudyHomePulseData,
  type StudyNotebookIcon,
  type StudyNotebookItem,
  type StudyNoteItem,
  type StudyNoteSourceKind,
  type StudyNoteSourceMeta,
  type StudySessionItem,
  type StudySessionMode,
  type StudySubjectOption,
  type StudySubtaskItem,
  type StudyTaskItem,
  type StudyTaskPriority,
  type StudyTaskStatus,
  type StudyUpcomingEvaluationOption,
  type StudyZoneWorkspaceData,
} from "@/lib/validators/study-zone";
import { computeStudyZoneMetrics, toCaracasDateIso } from "./metrics";

const AI_QUOTA_LIMIT_PER_DAY = 25;

async function queryRows<T extends QueryResultRow>(
  client: PoolClient,
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const res = await client.query<T>(sql, params);
  return res.rows;
}

function parseSubtasks(raw: unknown): StudySubtaskItem[] {
  if (!Array.isArray(raw)) return [];
  const out: StudySubtaskItem[] = [];
  for (const item of raw) {
    const parsed = studySubtaskSchema.safeParse(item);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}

function formatDateIso(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  const str = String(val);
  return /^\d{4}-\d{2}-\d{2}/.test(str) ? str.slice(0, 10) : null;
}

function formatTimestampIso(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === "string" && val.length > 0) return val;
  return new Date().toISOString();
}

const VALID_NOTEBOOK_ICON_SET = new Set<string>(STUDY_NOTEBOOK_ICONS);

function normalizeNotebookIcon(raw: unknown): StudyNotebookIcon {
  if (typeof raw === "string" && VALID_NOTEBOOK_ICON_SET.has(raw)) {
    return raw as StudyNotebookIcon;
  }
  return "notebook";
}

export async function getStudentStudyZoneData(
  profile: DashboardUserProfile
): Promise<StudyZoneWorkspaceData> {
  const todayIso = toCaracasDateIso(new Date());
  const empty: StudyZoneWorkspaceData = {
    studentName: `${profile.firstName} ${profile.lastName}`.trim(),
    mencionName: null,
    gradeYear: profile.currentGradeYear,
    schoolYearName: null,
    todayIso,
    aiQuotaRemainingToday: AI_QUOTA_LIMIT_PER_DAY,
    aiQuotaLimitPerDay: AI_QUOTA_LIMIT_PER_DAY,
    subjects: [],
    upcomingEvaluations: [],
    notebooks: [],
    tasks: [],
    decks: [],
    flashcards: [],
    sessions: [],
    notes: [],
    artifacts: [],
  };

  if (!isNeonDatabaseConfigured()) {
    return empty;
  }

  return withUserDb(
    { authUserId: profile.authUserId, email: profile.authEmail },
    async (client) => {
      const enrollmentRows = await queryRows<{
        id: string;
        section_id: string;
        school_year_id: string;
        mencion_id: string;
        grade_year: number;
        mencion_name: string | null;
        school_year_name: string | null;
      }>(
        client,
        `SELECT e.id, e.section_id, e.school_year_id, e.mencion_id, e.grade_year,
                m.name AS mencion_name, sy.name AS school_year_name
           FROM public.enrollments e
           LEFT JOIN public.menciones m ON m.id = e.mencion_id
           LEFT JOIN public.school_years sy ON sy.id = e.school_year_id
          WHERE e.student_user_id = $1::uuid
            AND e.enrollment_status = 'active'
            AND e.deleted_at IS NULL
          ORDER BY sy.is_current DESC NULLS LAST, sy.start_date DESC NULLS LAST, e.created_at DESC
          LIMIT 1`,
        [profile.internalUserId]
      );
      const enrollment = enrollmentRows[0] ?? null;

      const [
        subjectsRaw,
        evalsRaw,
        notebooksRaw,
        tasksRaw,
        decksRaw,
        cardsRaw,
        sessionsRaw,
        notesRaw,
        artifactsRaw,
        aiUsedRows,
      ] = await Promise.all([
        enrollment
          ? queryRows<{
              curriculum_subject_id: string;
              subject_code: string;
              subject_name: string;
            }>(
              client,
              `SELECT cs.id AS curriculum_subject_id,
                      s.code AS subject_code,
                      s.name AS subject_name
                 FROM public.curriculum_subjects cs
                 JOIN public.subjects s ON s.id = cs.subject_id
                WHERE cs.mencion_id = $1::uuid
                  AND cs.grade_year = $2::smallint
                ORDER BY cs.display_order ASC NULLS LAST, s.name ASC`,
              [enrollment.mencion_id, enrollment.grade_year]
            )
          : Promise.resolve([]),
        enrollment
          ? queryRows<{
              id: string;
              curriculum_subject_id: string | null;
              subject_code: string;
              subject_name: string;
              title: string;
              evaluation_type: string;
              scheduled_date: unknown;
              weight_percent: number;
            }>(
              client,
              `SELECT ei.id,
                      ta.curriculum_subject_id,
                      s.code AS subject_code,
                      s.name AS subject_name,
                      ei.title,
                      ei.evaluation_type,
                      ei.scheduled_date,
                      ei.weight_percent
                 FROM public.evaluation_items ei
                 JOIN public.evaluation_plans ep ON ep.id = ei.evaluation_plan_id
                 JOIN public.teacher_assignments ta ON ta.id = ep.teacher_assignment_id
                 JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
                 JOIN public.subjects s ON s.id = cs.subject_id
                WHERE ta.section_id = $1::uuid
                  AND ta.school_year_id = $2::uuid
                  AND ta.is_active = true
                  AND ep.status IN ('published', 'locked')
                  AND ei.scheduled_date >= $3::date
                ORDER BY ei.scheduled_date ASC
                LIMIT 20`,
              [enrollment.section_id, enrollment.school_year_id, todayIso]
            )
          : Promise.resolve([]),
        queryRows<{
          id: string;
          title: string;
          icon: string;
          curriculum_subject_id: string | null;
          created_at: unknown;
          updated_at: unknown;
        }>(
          client,
          `SELECT id, title, icon, curriculum_subject_id, created_at, updated_at
             FROM public.student_study_notebooks
            WHERE user_id = $1::uuid
              AND deleted_at IS NULL
            ORDER BY updated_at DESC
            LIMIT 80`,
          [profile.internalUserId]
        ),
        queryRows<{
          id: string;
          curriculum_subject_id: string | null;
          notebook_id: string | null;
          source_evaluation_item_id: string | null;
          title: string;
          notes: string;
          due_date: unknown;
          priority: StudyTaskPriority;
          status: StudyTaskStatus;
          subtasks_json: unknown;
          is_completed: boolean;
          completed_at: unknown;
          updated_at: unknown;
        }>(
          client,
          `SELECT id, curriculum_subject_id, notebook_id, source_evaluation_item_id,
                  title, notes, due_date, priority, status, subtasks_json,
                  is_completed, completed_at, updated_at
             FROM public.student_personal_tasks
            WHERE user_id = $1::uuid
              AND deleted_at IS NULL
            ORDER BY (status = 'done') ASC, due_date ASC NULLS LAST, updated_at DESC
            LIMIT 250`,
          [profile.internalUserId]
        ),
        queryRows<{
          id: string;
          curriculum_subject_id: string | null;
          notebook_id: string | null;
          title: string;
          description: string;
          created_at: unknown;
          updated_at: unknown;
        }>(
          client,
          `SELECT id, curriculum_subject_id, notebook_id, title, description, created_at, updated_at
             FROM public.student_flashcard_decks
            WHERE user_id = $1::uuid
              AND deleted_at IS NULL
            ORDER BY updated_at DESC
            LIMIT 100`,
          [profile.internalUserId]
        ),
        queryRows<{
          id: string;
          deck_id: string;
          front_text: string;
          back_text: string;
          hint_text: string;
          mastery_level: number;
          ease_factor: string | number;
          interval_days: number;
          repetitions: number;
          next_review_at: unknown;
          last_reviewed_at: unknown;
          updated_at: unknown;
        }>(
          client,
          `SELECT id, deck_id, front_text, back_text, hint_text,
                  mastery_level, ease_factor, interval_days, repetitions,
                  next_review_at, last_reviewed_at, updated_at
             FROM public.student_flashcards
            WHERE user_id = $1::uuid
              AND deleted_at IS NULL
            ORDER BY next_review_at ASC, created_at ASC
            LIMIT 1500`,
          [profile.internalUserId]
        ),
        queryRows<{
          id: string;
          curriculum_subject_id: string | null;
          mode: StudySessionMode;
          duration_minutes: number;
          focus_goal: string;
          ambient_sound: StudyAmbientSound;
          started_at: unknown;
          completed_at: unknown;
        }>(
          client,
          `SELECT id, curriculum_subject_id, mode, duration_minutes,
                  focus_goal, ambient_sound, started_at, completed_at
             FROM public.student_study_sessions
            WHERE user_id = $1::uuid
              AND completed_at >= now() - interval '180 days'
            ORDER BY completed_at DESC
            LIMIT 600`,
          [profile.internalUserId]
        ),
        queryRows<{
          id: string;
          curriculum_subject_id: string | null;
          notebook_id: string | null;
          title: string;
          cues_text: string;
          notes_body: string;
          summary_text: string;
          is_pinned: boolean;
          source_kind: StudyNoteSourceKind;
          source_meta_json: StudyNoteSourceMeta | null;
          created_at: unknown;
          updated_at: unknown;
        }>(
          client,
          `SELECT id, curriculum_subject_id, notebook_id, title, cues_text, notes_body,
                  summary_text, is_pinned, source_kind, source_meta_json,
                  created_at, updated_at
             FROM public.student_study_notes
            WHERE user_id = $1::uuid
              AND deleted_at IS NULL
            ORDER BY is_pinned DESC, updated_at DESC
            LIMIT 150`,
          [profile.internalUserId]
        ),
        queryRows<{
          id: string;
          curriculum_subject_id: string | null;
          notebook_id: string | null;
          artifact_type: StudyArtifactType;
          title: string;
          payload_json: Record<string, unknown> | null;
          source_ids_json: string[] | null;
          created_at: unknown;
          updated_at: unknown;
        }>(
          client,
          `SELECT id, curriculum_subject_id, notebook_id, artifact_type, title,
                  payload_json, source_ids_json, created_at, updated_at
             FROM public.student_study_artifacts
            WHERE user_id = $1::uuid
              AND deleted_at IS NULL
            ORDER BY updated_at DESC
            LIMIT 80`,
          [profile.internalUserId]
        ),
        queryRows<{ used_count: number }>(
          client,
          `SELECT count(*)::int AS used_count
             FROM public.study_ai_usage_logs
            WHERE user_id = $1::uuid
              AND created_at >= date_trunc('day', now() AT TIME ZONE 'America/Caracas') AT TIME ZONE 'America/Caracas'
              AND status IN ('pending', 'processing', 'completed')`,
          [profile.internalUserId]
        ),
      ]);

      const aiUsedToday = Number(aiUsedRows[0]?.used_count ?? 0);

      const subjects: StudySubjectOption[] = subjectsRaw.map((s) => ({
        curriculumSubjectId: s.curriculum_subject_id,
        subjectCode: s.subject_code,
        subjectName: s.subject_name,
      }));

      const upcomingEvaluations: StudyUpcomingEvaluationOption[] = evalsRaw.map(
        (ev) => ({
          id: ev.id,
          curriculumSubjectId: ev.curriculum_subject_id,
          subjectCode: ev.subject_code,
          subjectName: ev.subject_name,
          title: ev.title,
          typeLabel:
            EVALUATION_TYPE_LABELS[ev.evaluation_type] ?? "Evaluación",
          scheduledDate: formatDateIso(ev.scheduled_date) ?? todayIso,
          weightPercent: Number(ev.weight_percent ?? 0),
        })
      );

      const notebooks: StudyNotebookItem[] = notebooksRaw.map((nb) => ({
        id: nb.id,
        title: nb.title,
        icon: normalizeNotebookIcon(nb.icon),
        curriculumSubjectId: nb.curriculum_subject_id,
        createdAt: formatTimestampIso(nb.created_at),
        updatedAt: formatTimestampIso(nb.updated_at),
      }));

      const tasks: StudyTaskItem[] = tasksRaw.map((t) => ({
        id: t.id,
        curriculumSubjectId: t.curriculum_subject_id,
        notebookId: t.notebook_id,
        sourceEvaluationItemId: t.source_evaluation_item_id,
        title: t.title,
        notes: t.notes ?? "",
        dueDate: formatDateIso(t.due_date),
        priority: t.priority,
        status: t.status,
        subtasks: parseSubtasks(t.subtasks_json),
        isCompleted: t.is_completed,
        completedAt: t.completed_at ? formatTimestampIso(t.completed_at) : null,
        updatedAt: formatTimestampIso(t.updated_at),
      }));

      const decks: StudyFlashcardDeckItem[] = decksRaw.map((d) => ({
        id: d.id,
        curriculumSubjectId: d.curriculum_subject_id,
        notebookId: d.notebook_id,
        title: d.title,
        description: d.description ?? "",
        createdAt: formatTimestampIso(d.created_at),
        updatedAt: formatTimestampIso(d.updated_at),
      }));

      const flashcards: StudyFlashcardItem[] = cardsRaw.map((c) => ({
        id: c.id,
        deckId: c.deck_id,
        frontText: c.front_text,
        backText: c.back_text,
        hintText: c.hint_text ?? "",
        masteryLevel: Number(c.mastery_level ?? 0),
        easeFactor: Number(c.ease_factor ?? 2.5),
        intervalDays: Number(c.interval_days ?? 0),
        repetitions: Number(c.repetitions ?? 0),
        nextReviewAt: formatTimestampIso(c.next_review_at),
        lastReviewedAt: c.last_reviewed_at
          ? formatTimestampIso(c.last_reviewed_at)
          : null,
        updatedAt: formatTimestampIso(c.updated_at),
      }));

      const sessions: StudySessionItem[] = sessionsRaw.map((s) => ({
        id: s.id,
        curriculumSubjectId: s.curriculum_subject_id,
        mode: s.mode,
        durationMinutes: Number(s.duration_minutes ?? 25),
        focusGoal: s.focus_goal ?? "",
        ambientSound: s.ambient_sound ?? "none",
        startedAt: formatTimestampIso(s.started_at),
        completedAt: formatTimestampIso(s.completed_at),
      }));

      const notes: StudyNoteItem[] = notesRaw.map((n) => ({
        id: n.id,
        curriculumSubjectId: n.curriculum_subject_id,
        notebookId: n.notebook_id,
        title: n.title,
        cuesText: n.cues_text ?? "",
        notesBody: n.notes_body ?? "",
        summaryText: n.summary_text ?? "",
        isPinned: Boolean(n.is_pinned),
        sourceKind:
          n.source_kind === "pdf_guide" || n.source_kind === "pasted_text"
            ? n.source_kind
            : "cornell_note",
        sourceMeta:
          n.source_meta_json && typeof n.source_meta_json === "object"
            ? n.source_meta_json
            : {},
        createdAt: formatTimestampIso(n.created_at),
        updatedAt: formatTimestampIso(n.updated_at),
      }));

      const artifacts: StudyArtifactItem[] = artifactsRaw.map((a) => ({
        id: a.id,
        curriculumSubjectId: a.curriculum_subject_id,
        notebookId: a.notebook_id,
        artifactType: a.artifact_type === "study_guide" ? "study_guide" : "mind_map",
        title: a.title,
        payload:
          a.payload_json && typeof a.payload_json === "object"
            ? a.payload_json
            : {},
        sourceIds: Array.isArray(a.source_ids_json)
          ? a.source_ids_json.map((s) => String(s))
          : [],
        createdAt: formatTimestampIso(a.created_at),
        updatedAt: formatTimestampIso(a.updated_at),
      }));

      return {
        studentName: empty.studentName,
        mencionName: enrollment?.mencion_name ?? null,
        gradeYear: enrollment?.grade_year ?? profile.currentGradeYear,
        schoolYearName: enrollment?.school_year_name ?? null,
        todayIso,
        aiQuotaRemainingToday: Math.max(0, AI_QUOTA_LIMIT_PER_DAY - aiUsedToday),
        aiQuotaLimitPerDay: AI_QUOTA_LIMIT_PER_DAY,
        subjects,
        upcomingEvaluations,
        notebooks,
        tasks,
        decks,
        flashcards,
        sessions,
        notes,
        artifacts,
      };
    }
  );
}

/**
 * Consulta liviana para la tarjeta de racha y acceso rápido en `/estudiante`.
 */
export async function getStudentStudyHomePulse(
  profile: DashboardUserProfile
): Promise<StudyHomePulseData> {
  const empty: StudyHomePulseData = {
    currentStreakDays: 0,
    weeklyMinutes: 0,
    dueFlashcardsCount: 0,
    pendingTasksCount: 0,
    totalNotesCount: 0,
  };

  if (
    profile.accessTier !== "verified_workspace" ||
    !isNeonDatabaseConfigured()
  ) {
    return empty;
  }

  try {
    return await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const [sessionsRaw, countsRaw] = await Promise.all([
          queryRows<{
            id: string;
            duration_minutes: number;
            completed_at: unknown;
          }>(
            client,
            `SELECT id, duration_minutes, completed_at
               FROM public.student_study_sessions
              WHERE user_id = $1::uuid
                AND completed_at >= now() - interval '60 days'
              ORDER BY completed_at DESC
              LIMIT 200`,
            [profile.internalUserId]
          ),
          queryRows<{
            due_cards: number;
            pending_tasks: number;
            total_notes: number;
          }>(
            client,
            `SELECT
               (SELECT count(*)::int FROM public.student_flashcards
                 WHERE user_id = $1::uuid AND deleted_at IS NULL AND next_review_at <= now()) AS due_cards,
               (SELECT count(*)::int FROM public.student_personal_tasks
                 WHERE user_id = $1::uuid AND deleted_at IS NULL AND status <> 'done') AS pending_tasks,
               (SELECT count(*)::int FROM public.student_study_notes
                 WHERE user_id = $1::uuid AND deleted_at IS NULL) AS total_notes`,
            [profile.internalUserId]
          ),
        ]);

        const sessions: StudySessionItem[] = sessionsRaw.map((s) => ({
          id: s.id,
          curriculumSubjectId: null,
          mode: "pomodoro",
          durationMinutes: Number(s.duration_minutes ?? 25),
          focusGoal: "",
          ambientSound: "none",
          startedAt: formatTimestampIso(s.completed_at),
          completedAt: formatTimestampIso(s.completed_at),
        }));

        const todayIso = toCaracasDateIso(new Date());
        const metrics = computeStudyZoneMetrics({
          sessions,
          tasks: [],
          flashcards: [],
          subjects: [],
          todayIso,
          heatmapDaysCount: 14,
        });

        const c = countsRaw[0];
        return {
          currentStreakDays: metrics.currentStreakDays,
          weeklyMinutes: metrics.weeklyMinutes,
          dueFlashcardsCount: Number(c?.due_cards ?? 0),
          pendingTasksCount: Number(c?.pending_tasks ?? 0),
          totalNotesCount: Number(c?.total_notes ?? 0),
        };
      }
    );
  } catch {
    return empty;
  }
}
