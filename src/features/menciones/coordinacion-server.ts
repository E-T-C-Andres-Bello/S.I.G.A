import { unstable_cache } from "next/cache";
import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import {
  assertAuthorizedRole,
  PEDAGOGICAL_SUPERVISION_ROLES,
} from "@/lib/auth/rbac";
import { getCachedAcademicCatalog } from "@/lib/db/catalog-cache";
import {
  isNeonDatabaseConfigured,
  querySingleRow,
  withUserDb,
} from "@/lib/db/neon";
import type {
  LabToolType,
  MencionAssignmentOverview,
  MencionCoordinationData,
  MencionDiaryIncidentItem,
  MencionInfo,
  MencionLabScenarioItem,
  MencionSectionOverview,
  MencionTeacherAbsenceItem,
  SupervisionMode,
} from "./coordinacion-schemas";

/**
 * Resuelve la mención autorizada para el actor actual sobre Neon (RLS).
 */
export async function resolveAuthorizedMencionScope(
  profile: DashboardUserProfile,
  requestedMencionId?: string | null
): Promise<
  | {
      ok: true;
      isScopedToSingleMencion: boolean;
      allowedMenciones: MencionInfo[];
      selectedMencion: MencionInfo | null;
    }
  | { ok: false; message: string }
> {
  const authCheck = assertAuthorizedRole(
    profile,
    PEDAGOGICAL_SUPERVISION_ROLES,
    { requireVerifiedWorkspace: true }
  );

  if (!authCheck.ok) {
    return authCheck;
  }

  if (!isNeonDatabaseConfigured()) {
    return {
      ok: false,
      message: "El servicio de datos institucionales no está disponible.",
    };
  }

  const isFullScope =
    profile.primaryRole === "direccion" ||
    profile.primaryRole === "subdirector_academico" ||
    profile.primaryRole === "subdirector_tecnico" ||
    profile.primaryRole === "coordinador_formacion_cientifica" ||
    profile.primaryRole === "coordinador_formacion_general";

  try {
    const catalog = await getCachedAcademicCatalog();
    const allMenciones: MencionInfo[] = catalog.menciones.map((m) => ({
      id: m.id,
      code: m.code,
      name: m.name,
      description: m.description,
    }));

    if (!isFullScope) {
      const coordRole = await withUserDb(
        { authUserId: profile.authUserId, email: profile.authEmail },
        (client) =>
          querySingleRow<{ mencion_id: string | null }>(
            client,
            `SELECT ur.mencion_id
               FROM public.user_roles ur
               JOIN public.roles r ON r.id = ur.role_id
              WHERE ur.user_id = $1::uuid
                AND ur.is_active = true
                AND r.code = 'coordinador_mencion'
                AND ur.mencion_id IS NOT NULL
              LIMIT 1`,
            [profile.internalUserId]
          )
      );

      const assignedId = coordRole?.mencion_id ?? null;
      const assignedMencion =
        allMenciones.find((m) => m.id === assignedId) ?? null;

      if (!assignedMencion) {
        return {
          ok: false as const,
          message:
            "Tu perfil de coordinación no tiene una mención técnica asignada actualmente.",
        };
      }

      return {
        ok: true as const,
        isScopedToSingleMencion: true,
        allowedMenciones: [assignedMencion],
        selectedMencion: assignedMencion,
      };
    }

    const selectedMencion =
      (requestedMencionId
        ? allMenciones.find((m) => m.id === requestedMencionId)
        : null) ??
      allMenciones[0] ??
      null;

    return {
      ok: true as const,
      isScopedToSingleMencion: false,
      allowedMenciones: allMenciones,
      selectedMencion,
    };
  } catch {
    return {
      ok: false,
      message: "No fue posible consultar el catálogo de menciones técnicas.",
    };
  }
}

interface ConsolidatedCoordinationPayload {
  active_school_year_name: string | null;
  active_momento_name: string | null;
  sections_json: Array<{
    id: string;
    mencion_name?: string | null;
    grade_year: number;
    section_letter: string;
    capacity: number;
    enrolled_count: number;
  }> | null;
  assignments_json: Array<{
    id: string;
    section_id: string;
    mencion_name?: string | null;
    curriculum_subject_id: string;
    teacher_user_id: string;
    teacher_first_name: string | null;
    teacher_last_name: string | null;
    subject_name: string | null;
    plan_status: string | null;
    graded_count: number;
  }> | null;
  scenarios_json: Array<{
    id: string;
    mencion_id: string;
    grade_year: number;
    tool_type: LabToolType;
    title: string;
    instructions: string;
    is_base_catalog: boolean;
    created_at: string;
  }> | null;
  absences_json: Array<{
    id: string;
    teacher_user_id: string;
    absence_date: string;
    reason_category: "medical" | "personal" | "institutional";
    observation: string | null;
    status: "reported" | "acknowledged" | "reorganized";
    created_at: string;
    first_name: string | null;
    last_name: string | null;
  }> | null;
  diary_json: Array<{
    id: string;
    teacher_assignment_id: string;
    entry_date: string;
    topic_covered: string;
    classroom_incidents: string | null;
    derive_to_orientation: boolean;
    first_name: string | null;
    last_name: string | null;
  }> | null;
}

export async function getMencionCoordinationData(
  profile: DashboardUserProfile,
  requestedMencionId?: string | null,
  requestedMode?: SupervisionMode | null
): Promise<
  | { ok: true; data: MencionCoordinationData }
  | { ok: false; message: string }
> {
  const scope = await resolveAuthorizedMencionScope(
    profile,
    requestedMencionId
  );
  if (!scope.ok) {
    return scope;
  }

  // Anti-IDOR: el coordinador de mención siempre permanece anclado a su mención técnica,
  // y los coordinadores por componente curricular quedan anclados a su área.
  const effectiveMode: SupervisionMode = scope.isScopedToSingleMencion
    ? "mencion"
    : profile.primaryRole === "coordinador_formacion_general"
      ? "formacion_general"
      : profile.primaryRole === "coordinador_formacion_cientifica"
        ? "formacion_cientifica_tecnologica"
        : profile.primaryRole === "subdirector_tecnico"
          ? requestedMode === "formacion_cientifica_tecnologica"
            ? "formacion_cientifica_tecnologica"
            : "mencion"
          : requestedMode === "formacion_general" ||
              requestedMode === "formacion_cientifica_tecnologica"
            ? requestedMode
            : "mencion";

  if (!isNeonDatabaseConfigured()) {
    return {
      ok: false,
      message: "El servicio de datos institucionales no está disponible.",
    };
  }

  const selectedMencion = scope.selectedMencion;
  if (effectiveMode === "mencion" && !selectedMencion) {
    return {
      ok: true,
      data: {
        supervisionMode: effectiveMode,
        activeSchoolYearName: null,
        activeMomentoName: null,
        isScopedToSingleMencion: scope.isScopedToSingleMencion,
        allowedMenciones: scope.allowedMenciones,
        selectedMencion: null,
        summary: {
          totalSections: 0,
          enrolledStudents: 0,
          activeAssignments: 0,
          baseScenariosCount: 0,
          openAbsencesCount: 0,
          incidentsCount: 0,
        },
        sections: [],
        assignments: [],
        scenarios: [],
        teacherAbsences: [],
        diaryIncidents: [],
      },
    };
  }

  const fetchCachedCoordination = unstable_cache(
    async (
      authUserId: string,
      email: string | null,
      mencionId: string | null,
      mode: SupervisionMode
    ) =>
      withUserDb({ authUserId, email }, async (client) => {
        const componentFilter =
          mode === "mencion" ? null : mode;

        const payload = await querySingleRow<ConsolidatedCoordinationPayload>(
          client,
          `WITH active_sy AS (
           SELECT id, name
             FROM public.school_years
            ORDER BY is_current DESC, start_date DESC
            LIMIT 1
         ),
         active_mom AS (
           SELECT m.id, m.name
             FROM public.momentos m
             JOIN active_sy sy ON sy.id = m.school_year_id
            ORDER BY (m.status = 'open') DESC, m.moment_number DESC
            LIMIT 1
         ),
         mencion_sections AS (
           SELECT s.id, m.name AS mencion_name, s.grade_year, s.section_letter, s.capacity
             FROM public.sections s
             JOIN active_sy sy ON sy.id = s.school_year_id
             JOIN public.menciones m ON m.id = s.mencion_id
            WHERE s.deleted_at IS NULL
              AND (
                ($2::text IS NULL AND s.mencion_id = $1::uuid)
                OR ($2::text IS NOT NULL AND EXISTS (
                  SELECT 1
                    FROM public.teacher_assignments ta_chk
                    JOIN public.curriculum_subjects cs_chk ON cs_chk.id = ta_chk.curriculum_subject_id
                   WHERE ta_chk.section_id = s.id
                     AND ta_chk.school_year_id = sy.id
                     AND ta_chk.is_active = true
                     AND cs_chk.curriculum_component = $2::text
                ))
              )
         ),
         sec_enroll_counts AS (
           SELECT e.section_id, COUNT(*)::int AS enrolled_count
             FROM public.enrollments e
             JOIN active_sy sy ON sy.id = e.school_year_id
             JOIN mencion_sections ms ON ms.id = e.section_id
            WHERE e.enrollment_status = 'active'
              AND e.deleted_at IS NULL
            GROUP BY e.section_id
         ),
         mencion_assignments AS (
           SELECT ta.id,
                  ta.section_id,
                  ms.mencion_name,
                  ta.curriculum_subject_id,
                  ta.teacher_user_id,
                  u.first_name AS teacher_first_name,
                  u.last_name AS teacher_last_name,
                  subj.name AS subject_name
             FROM public.teacher_assignments ta
             JOIN active_sy sy ON sy.id = ta.school_year_id
             JOIN mencion_sections ms ON ms.id = ta.section_id
             LEFT JOIN public.users u ON u.id = ta.teacher_user_id
             LEFT JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
             LEFT JOIN public.subjects subj ON subj.id = cs.subject_id
            WHERE ta.is_active = true
              AND ($2::text IS NULL OR cs.curriculum_component = $2::text)
         ),
         graded_counts AS (
           SELECT e.section_id,
                  mfg.curriculum_subject_id,
                  COUNT(*)::int AS graded_count
             FROM public.moment_final_grades mfg
             JOIN active_mom am ON am.id = mfg.momento_id
             JOIN public.enrollments e ON e.id = mfg.enrollment_id
             JOIN active_sy sy ON sy.id = e.school_year_id
             JOIN mencion_sections ms ON ms.id = e.section_id
            WHERE e.enrollment_status = 'active'
              AND e.deleted_at IS NULL
            GROUP BY e.section_id, mfg.curriculum_subject_id
         )
         SELECT
           (SELECT name FROM active_sy) AS active_school_year_name,
           (SELECT name FROM active_mom) AS active_momento_name,
           COALESCE(
             (
               SELECT json_agg(sec_row ORDER BY sec_row.grade_year ASC, sec_row.section_letter ASC)
                 FROM (
                   SELECT ms.id,
                          ms.mencion_name,
                          ms.grade_year,
                          ms.section_letter,
                          ms.capacity,
                          COALESCE(ec.enrolled_count, 0) AS enrolled_count
                     FROM mencion_sections ms
                     LEFT JOIN sec_enroll_counts ec ON ec.section_id = ms.id
                 ) sec_row
             ),
             '[]'::json
           ) AS sections_json,
           COALESCE(
             (
               SELECT json_agg(asg_row)
                 FROM (
                   SELECT ma.id,
                          ma.section_id,
                          ma.mencion_name,
                          ma.curriculum_subject_id,
                          ma.teacher_user_id,
                          ma.teacher_first_name,
                          ma.teacher_last_name,
                          ma.subject_name,
                          ep.status AS plan_status,
                          COALESCE(gc.graded_count, 0) AS graded_count
                     FROM mencion_assignments ma
                     LEFT JOIN active_mom am ON true
                     LEFT JOIN public.evaluation_plans ep
                       ON ep.teacher_assignment_id = ma.id
                      AND ep.momento_id = am.id
                     LEFT JOIN graded_counts gc
                       ON gc.section_id = ma.section_id
                      AND gc.curriculum_subject_id = ma.curriculum_subject_id
                 ) asg_row
             ),
             '[]'::json
           ) AS assignments_json,
           COALESCE(
             (
               SELECT json_agg(sc_row)
                 FROM (
                   SELECT id, mencion_id, grade_year, tool_type, title, instructions, is_base_catalog, created_at
                     FROM public.mention_lab_scenarios
                    WHERE $2::text IS NULL AND mencion_id = $1::uuid
                    ORDER BY grade_year ASC, created_at DESC
                    LIMIT 100
                 ) sc_row
             ),
             '[]'::json
           ) AS scenarios_json,
           COALESCE(
             (
               SELECT json_agg(ab_row)
                 FROM (
                   SELECT ab.id,
                          ab.teacher_user_id,
                          ab.absence_date,
                          ab.reason_category,
                          ab.observation,
                          ab.status,
                          ab.created_at,
                          u.first_name,
                          u.last_name
                     FROM public.teacher_absences ab
                     LEFT JOIN public.users u ON u.id = ab.teacher_user_id
                    WHERE ab.teacher_user_id IN (SELECT DISTINCT teacher_user_id FROM mencion_assignments)
                    ORDER BY ab.absence_date DESC
                    LIMIT 30
                 ) ab_row
             ),
             '[]'::json
           ) AS absences_json,
           COALESCE(
             (
               SELECT json_agg(d_row)
                 FROM (
                   SELECT d.id,
                          d.teacher_assignment_id,
                          d.entry_date,
                          d.topic_covered,
                          d.classroom_incidents,
                          d.derive_to_orientation,
                          u.first_name,
                          u.last_name
                     FROM public.class_diary_entries d
                     LEFT JOIN public.users u ON u.id = d.author_user_id
                    WHERE d.teacher_assignment_id IN (SELECT id FROM mencion_assignments)
                      AND (
                        d.derive_to_orientation = true
                        OR (d.classroom_incidents IS NOT NULL AND length(trim(d.classroom_incidents)) > 0)
                      )
                    ORDER BY d.entry_date DESC
                    LIMIT 30
                 ) d_row
             ),
             '[]'::json
           ) AS diary_json`,
        [mencionId, componentFilter]
      );

      const rawSections = payload?.sections_json ?? [];
      const sectionMap = new Map(rawSections.map((s) => [s.id, s]));

      const sections: MencionSectionOverview[] = rawSections.map((s) => ({
        sectionId: s.id,
        mencionName: s.mencion_name ?? undefined,
        gradeYear: s.grade_year,
        sectionLetter: s.section_letter,
        capacity: s.capacity,
        enrolledCount: Number(s.enrolled_count ?? 0),
      }));

      const totalEnrolledStudents = sections.reduce(
        (acc, s) => acc + s.enrolledCount,
        0
      );

      const assignmentsMap = new Map<string, MencionAssignmentOverview>();
      const assignments: MencionAssignmentOverview[] = (
        payload?.assignments_json ?? []
      ).map((ta) => {
        const sec = sectionMap.get(ta.section_id);
        const item: MencionAssignmentOverview = {
          assignmentId: ta.id,
          mencionName: ta.mencion_name ?? sec?.mencion_name ?? undefined,
          teacherName:
            ta.teacher_first_name && ta.teacher_last_name
              ? `${ta.teacher_first_name} ${ta.teacher_last_name}`
              : "Docente asignado",
          subjectName: ta.subject_name ?? "Asignatura",
          gradeYear: sec?.grade_year ?? 1,
          sectionLetter: sec?.section_letter ?? "A",
          planStatus: ta.plan_status ?? "missing",
          enrolledCount: Number(sec?.enrolled_count ?? 0),
          gradedCount: Number(ta.graded_count ?? 0),
        };
        assignmentsMap.set(ta.id, item);
        return item;
      });

      const scenarios: MencionLabScenarioItem[] = (
        payload?.scenarios_json ?? []
      ).map((sc) => ({
        id: sc.id,
        mencionId: sc.mencion_id,
        gradeYear: sc.grade_year,
        toolType: sc.tool_type,
        title: sc.title,
        instructions: sc.instructions,
        isBaseCatalog: sc.is_base_catalog,
        createdAt: sc.created_at,
      }));

      const teacherAbsences: MencionTeacherAbsenceItem[] = (
        payload?.absences_json ?? []
      ).map((ab) => ({
        id: ab.id,
        teacherUserId: ab.teacher_user_id,
        teacherName:
          ab.first_name && ab.last_name
            ? `${ab.first_name} ${ab.last_name}`
            : "Docente",
        absenceDate: ab.absence_date,
        reasonCategory: ab.reason_category,
        observation: ab.observation,
        status: ab.status,
        createdAt: ab.created_at,
      }));

      const diaryIncidents: MencionDiaryIncidentItem[] = (
        payload?.diary_json ?? []
      ).map((d) => {
        const assign = assignmentsMap.get(d.teacher_assignment_id);
        return {
          id: d.id,
          entryDate: d.entry_date,
          teacherName:
            d.first_name && d.last_name
              ? `${d.first_name} ${d.last_name}`
              : (assign?.teacherName ?? "Docente"),
          subjectName: assign?.subjectName ?? "Asignatura",
          gradeYear: assign?.gradeYear ?? 1,
          sectionLetter: assign?.sectionLetter ?? "A",
          topicCovered: d.topic_covered,
          classroomIncidents: d.classroom_incidents,
          deriveToOrientation: d.derive_to_orientation,
        };
      });

      return {
        ok: true as const,
        data: {
          supervisionMode: mode,
          activeSchoolYearName: payload?.active_school_year_name ?? null,
          activeMomentoName: payload?.active_momento_name ?? null,
          isScopedToSingleMencion: scope.isScopedToSingleMencion,
          allowedMenciones: scope.allowedMenciones,
          selectedMencion,
          summary: {
            totalSections: sections.length,
            enrolledStudents: totalEnrolledStudents,
            activeAssignments: assignments.length,
            baseScenariosCount: scenarios.filter((s) => s.isBaseCatalog).length,
            openAbsencesCount: teacherAbsences.filter(
              (a) => a.status === "reported"
            ).length,
            incidentsCount: diaryIncidents.length,
          },
          sections,
          assignments,
          scenarios,
          teacherAbsences,
          diaryIncidents,
        },
      };
    }),
    [
      "siga-mencion-coordinacion-v2",
      profile.authUserId,
      selectedMencion?.id ?? "none",
      effectiveMode,
    ],
    { revalidate: 45, tags: ["mencion-coordinacion"] }
  );

  return fetchCachedCoordination(
    profile.authUserId,
    profile.authEmail,
    selectedMencion?.id ?? null,
    effectiveMode
  );
}
