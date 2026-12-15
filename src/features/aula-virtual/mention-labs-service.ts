import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import { getCachedAcademicCatalog } from "@/lib/db/catalog-cache";
import { isNeonDatabaseConfigured, withUserDb } from "@/lib/db/neon";
import type { LabToolType } from "@/features/menciones/coordinacion-schemas";

export type MentionSlug = "telematica" | "aduanas" | "turismo";

export const MENTION_SLUG_CONFIG: Record<
  MentionSlug,
  {
    slug: MentionSlug;
    codeKeyword: string;
    title: string;
    subtitle: string;
    tools: LabToolType[];
  }
> = {
  telematica: {
    slug: "telematica",
    codeKeyword: "TELEM",
    title: "Laboratorio Práctico de Telemática",
    subtitle:
      "Consola de consultas SQL, direccionamiento IPv4 / subredes y bitácora de soporte e infraestructura TI.",
    tools: ["telematica_sql", "telematica_network", "telematica_support_log"],
  },
  aduanas: {
    slug: "aduanas",
    codeKeyword: "ADUAN",
    title: "Simulador Técnico de Aduana y Comercio Exterior",
    subtitle:
      "Clasificación arancelaria Nandina, liquidación CIF / FOB e inspección documental DUA y B/L.",
    tools: ["aduanas_tariff", "aduanas_cif_fob", "aduanas_documentary"],
  },
  turismo: {
    slug: "turismo",
    codeKeyword: "TURIS",
    title: "Laboratorio de Turismo y Hospitalidad Guayana",
    subtitle:
      "Diseño de rutas e itinerarios turísticos, gestión de eventos protocolares y recepción hotelera.",
    tools: ["turismo_routes", "turismo_events", "turismo_reception"],
  },
};

export interface MentionLabScenarioDto {
  id: string;
  mencionId: string;
  gradeYear: number;
  toolType: LabToolType;
  title: string;
  instructions: string;
  isBaseCatalog: boolean;
  evaluationItemId: string | null;
  evaluationItemLabel: string | null;
  createdAt: string;
}

export interface MentionLabSubmissionDto {
  id: string;
  scenarioId: string;
  scenarioTitle: string;
  toolType: LabToolType;
  enrollmentId: string;
  studentName: string;
  studentCedula: string | null;
  sectionLabel: string;
  summaryText: string;
  teacherScore: number | null;
  feedback: string | null;
  submittedAt: string;
  evaluationItemId: string | null;
}

export interface MentionLabEvalOptionDto {
  id: string;
  label: string;
  momentoName: string;
}

export interface MentionLabWorkspaceData {
  slug: MentionSlug;
  mencionId: string | null;
  mencionName: string;
  title: string;
  subtitle: string;
  allowedTools: LabToolType[];
  roleMode: "teacher" | "student";
  canManage: boolean;
  studentEnrollmentId: string | null;
  studentGradeYear: number | null;
  scenarios: MentionLabScenarioDto[];
  submissions: MentionLabSubmissionDto[];
  evaluationItems: MentionLabEvalOptionDto[];
}

export async function getMentionLabWorkspaceData(
  profile: DashboardUserProfile,
  slug: MentionSlug
): Promise<MentionLabWorkspaceData> {
  const cfg = MENTION_SLUG_CONFIG[slug];
  const isStudent = profile.primaryRole === "estudiante";
  const canManage =
    profile.primaryRole === "docente" ||
    profile.primaryRole === "coordinador_mencion" ||
    profile.primaryRole === "subdirector_tecnico" ||
    profile.primaryRole === "subdirector_academico" ||
    profile.primaryRole === "direccion";

  const catalog = await getCachedAcademicCatalog();
  const mencion =
    catalog.menciones.find((m) =>
      m.code.toUpperCase().includes(cfg.codeKeyword)
    ) ?? null;

  if (!mencion || !isNeonDatabaseConfigured()) {
    return {
      slug,
      mencionId: mencion?.id ?? null,
      mencionName: mencion?.name ?? cfg.slug,
      title: cfg.title,
      subtitle: cfg.subtitle,
      allowedTools: cfg.tools,
      roleMode: isStudent ? "student" : "teacher",
      canManage,
      studentEnrollmentId: null,
      studentGradeYear: null,
      scenarios: [],
      submissions: [],
      evaluationItems: [],
    };
  }

  return withUserDb(
    { authUserId: profile.authUserId, email: profile.authEmail },
    async (client) => {
      let studentEnrollmentId: string | null = null;
      let studentGradeYear: number | null = null;

      if (isStudent) {
        const enrRes = await client.query<{
          id: string;
          grade_year: number;
          mencion_id: string | null;
        }>(
          `SELECT e.id, e.grade_year, e.mencion_id
             FROM public.enrollments e
             JOIN public.school_years sy ON sy.id = e.school_year_id AND sy.is_current = true
            WHERE e.student_user_id = $1::uuid
              AND e.deleted_at IS NULL
            ORDER BY e.created_at DESC
            LIMIT 1`,
          [profile.internalUserId]
        );
        const enr = enrRes.rows[0];
        if (enr && enr.mencion_id === mencion.id) {
          studentEnrollmentId = enr.id;
          studentGradeYear = enr.grade_year;
        }
      }

      const [scRes, subRes, evalRes] = await Promise.all([
        client.query<{
          id: string;
          mencion_id: string;
          grade_year: number;
          tool_type: LabToolType;
          title: string;
          instructions: string;
          is_base_catalog: boolean;
          evaluation_item_id: string | null;
          eval_title: string | null;
          created_at: string;
        }>(
          `SELECT s.id,
                  s.mencion_id,
                  s.grade_year,
                  s.tool_type,
                  s.title,
                  s.instructions,
                  s.is_base_catalog,
                  s.evaluation_item_id,
                  ei.title AS eval_title,
                  s.created_at
             FROM public.mention_lab_scenarios s
             LEFT JOIN public.evaluation_items ei ON ei.id = s.evaluation_item_id
            WHERE s.mencion_id = $1::uuid
              AND ($2::smallint IS NULL OR s.grade_year = $2::smallint)
            ORDER BY s.grade_year ASC, s.created_at DESC
            LIMIT 100`,
          [mencion.id, studentGradeYear]
        ),
        client.query<{
          id: string;
          scenario_id: string;
          scenario_title: string;
          tool_type: LabToolType;
          evaluation_item_id: string | null;
          enrollment_id: string;
          student_name: string;
          student_cedula: string | null;
          grade_year: number;
          section_letter: string;
          submission_payload: unknown;
          teacher_score: string | number | null;
          feedback: string | null;
          submitted_at: string;
        }>(
          `SELECT sub.id,
                  sub.scenario_id,
                  sc.title AS scenario_title,
                  sc.tool_type,
                  sc.evaluation_item_id,
                  sub.enrollment_id,
                  TRIM(u.first_name || ' ' || u.last_name) AS student_name,
                  u.cedula AS student_cedula,
                  sec.grade_year,
                  sec.section_letter,
                  sub.submission_payload,
                  sub.teacher_score,
                  sub.feedback,
                  sub.submitted_at
             FROM public.mention_lab_submissions sub
             JOIN public.mention_lab_scenarios sc ON sc.id = sub.scenario_id
             JOIN public.enrollments e ON e.id = sub.enrollment_id
             JOIN public.sections sec ON sec.id = e.section_id
             JOIN public.users u ON u.id = e.student_user_id
            WHERE sc.mencion_id = $1::uuid
              AND ($2::uuid IS NULL OR sub.enrollment_id = $2::uuid)
            ORDER BY sub.submitted_at DESC
            LIMIT 120`,
          [mencion.id, isStudent ? studentEnrollmentId : null]
        ),
        canManage
          ? client.query<{
              id: string;
              title: string;
              subject_name: string;
              grade_year: number;
              section_letter: string;
              momento_name: string;
            }>(
              `SELECT ei.id,
                      ei.title,
                      subj.name AS subject_name,
                      sec.grade_year,
                      sec.section_letter,
                      mom.name AS momento_name
                 FROM public.teacher_assignments ta
                 JOIN public.school_years sy ON sy.id = ta.school_year_id AND sy.is_current = true
                 JOIN public.sections sec ON sec.id = ta.section_id
                 JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
                 JOIN public.subjects subj ON subj.id = cs.subject_id
                 JOIN public.evaluation_plans ep ON ep.teacher_assignment_id = ta.id
                 JOIN public.momentos mom ON mom.id = ep.momento_id
                 JOIN public.evaluation_items ei ON ei.evaluation_plan_id = ep.id
                WHERE sec.mencion_id = $1::uuid
                  AND ta.is_active = true
                  AND ($2::boolean = false OR ta.teacher_user_id = $3::uuid)
                ORDER BY mom.moment_number ASC, sec.grade_year ASC, ei.created_at ASC
                LIMIT 100`,
              [
                mencion.id,
                profile.primaryRole === "docente",
                profile.internalUserId,
              ]
            )
          : Promise.resolve({ rows: [] }),
      ]);

      return {
        slug,
        mencionId: mencion.id,
        mencionName: mencion.name,
        title: cfg.title,
        subtitle: cfg.subtitle,
        allowedTools: cfg.tools,
        roleMode: isStudent ? "student" : "teacher",
        canManage,
        studentEnrollmentId,
        studentGradeYear,
        scenarios: scRes.rows.map((r) => ({
          id: r.id,
          mencionId: r.mencion_id,
          gradeYear: r.grade_year,
          toolType: r.tool_type,
          title: r.title,
          instructions: r.instructions,
          isBaseCatalog: r.is_base_catalog,
          evaluationItemId: r.evaluation_item_id,
          evaluationItemLabel: r.eval_title,
          createdAt: r.created_at,
        })),
        submissions: subRes.rows.map((r) => {
          const payload =
            r.submission_payload && typeof r.submission_payload === "object"
              ? (r.submission_payload as Record<string, unknown>)
              : {};
          const summaryText =
            typeof payload.answer === "string"
              ? payload.answer
              : JSON.stringify(payload);
          return {
            id: r.id,
            scenarioId: r.scenario_id,
            scenarioTitle: r.scenario_title,
            toolType: r.tool_type,
            enrollmentId: r.enrollment_id,
            studentName: r.student_name,
            studentCedula: r.student_cedula,
            sectionLabel: `${r.grade_year}.º Año "${r.section_letter}"`,
            summaryText,
            teacherScore:
              r.teacher_score !== null ? Number(r.teacher_score) : null,
            feedback: r.feedback,
            submittedAt: r.submitted_at,
            evaluationItemId: r.evaluation_item_id,
          };
        }),
        evaluationItems: evalRes.rows.map((ev) => ({
          id: ev.id,
          label: `${ev.title} · ${ev.subject_name} (${ev.grade_year}.º "${ev.section_letter}" · ${ev.momento_name})`,
          momentoName: ev.momento_name,
        })),
      };
    }
  );
}
