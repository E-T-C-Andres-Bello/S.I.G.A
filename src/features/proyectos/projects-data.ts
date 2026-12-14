import type { PoolClient } from "pg";
import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import {
  assertAuthorizedRole,
  canWritePestCoordination,
  PEST_COORD_READ_ROLES,
} from "@/lib/auth/rbac";
import { getCachedAcademicCatalog } from "@/lib/db/catalog-cache";
import {
  callNeonRpcScalar,
  isNeonDatabaseConfigured,
  querySingleRow,
  withUserDb,
} from "@/lib/db/neon";
import { devError } from "@/lib/dev-logger";
import type { MencionInfo } from "@/features/menciones/coordinacion-schemas";
import {
  PEST_FERIA_LABELS,
  PEST_MEMBER_ROLE_LABELS,
  parsePestBudget,
  pestFodaSchema,
  pestMaterialItemSchema,
  type PestApprovalStatus,
  type PestBudgetData,
  type PestFeedbackVerdict,
  type PestFeriaStatus,
  type PestFodaMatrix,
  type PestMaterialItem,
  type PestMemberRole,
  type PestPhase,
  type PestReportKind,
  type PestReportStatus,
  type PestRubricScores,
  type PestTaskPriority,
  type PestTaskStatus,
} from "@/lib/validators/proyectos";
import {
  computePestBudgetSummary,
  computePestProjectMetrics,
  type PestBudgetSummary,
  type PestProjectMetrics,
} from "./projects-metrics";

export interface PestProjectMemberDto {
  id: string;
  userId: string;
  enrollmentId: string;
  fullName: string;
  avatarUrl: string | null;
  memberRole: PestMemberRole;
  joinedAt: string;
}

export interface PestProjectTaskDto {
  id: string;
  projectId: string;
  phase: PestPhase;
  title: string;
  description: string;
  assigneeUserId: string | null;
  assigneeName: string | null;
  dueDate: string | null;
  priority: PestTaskPriority;
  status: PestTaskStatus;
  verificationSource: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PestProjectLogDto {
  id: string;
  projectId: string;
  entryKind: "weekly_log" | "tutor_feedback" | "coord_review";
  phase: PestPhase;
  weekNumber: number | null;
  activityDate: string;
  title: string;
  summary: string;
  materials: PestMaterialItem[];
  evidenceStorageKey: string | null;
  feedbackVerdict: PestFeedbackVerdict | null;
  authorUserId: string;
  authorName: string;
  createdAt: string;
}

export interface PestProjectReportDto {
  id: string;
  projectId: string;
  documentKind: PestReportKind;
  versionNumber: number;
  fileName: string;
  fileSizeBytes: number;
  studentNotes: string;
  reviewStatus: PestReportStatus;
  tutorFeedback: string | null;
  uploadedByUserId: string;
  uploadedByName: string;
  reviewedByName: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface PestBrandColorDto {
  name: string;
  hex: string;
  usage: string;
}

export interface PestBrandAssetDto {
  id: string;
  slug: string;
  entityName: string;
  assetCategory: "institucion" | "ministerio" | "sistema";
  variantLabel: string;
  fileUrl: string;
  fileFormat: "PNG" | "WEBP" | "SVG";
  recommendedPlacement: string;
  usageDos: string[];
  usageDonts: string[];
  palette: PestBrandColorDto[];
  typographyNotes: string | null;
  displayOrder: number;
}

export interface PestReferenceGuideDto {
  slug: string;
  title: string;
  subtitle: string;
  summary: string;
  fileUrl: string;
}

export const PEST_OFFICIAL_REFERENCE_GUIDES: readonly PestReferenceGuideDto[] = [
  {
    slug: "normas-14-informe-exposicion",
    title: "14 Normas para Elaborar el Informe y Exposición",
    subtitle: "Presentación escrita y defensa oral · E.T.C. \"Andrés Bello\"",
    summary:
      "Lineamientos institucionales sobre portada oficial, márgenes, tipografía, interlineado, citas, estructura de capítulos y criterios de exposición oral.",
    fileUrl: encodeURI(
      "/guias/14 NORMAS PARA ELABORAR EL INFORME Y EXPOSICIÓN (13).pdf"
    ),
  },
  {
    slug: "guia-proyecto-trabajo-grado-anual",
    title: "Guía de Referencia para Proyecto y Trabajo de Grado Anual",
    subtitle: "Orientación metodológica · Educación Técnica Comercial",
    summary:
      "Referencia oficial con estructura de diagnóstico, objetivos, marco metodológico, factibilidad y anexos para proyectos técnicos.",
    fileUrl: encodeURI(
      "/guias/4-Guía-para-la-elaboración-y-entrega-del-Proyecto-y-Trabajo-de-Grado-Anual(REFERENCIA).pdf"
    ),
  },
];

export interface PestProjectDetailDto {
  id: string;
  schoolYearId: string;
  schoolYearCode: string;
  schoolYearName: string;
  isCurrentSchoolYear: boolean;
  sectionId: string;
  gradeYear: number;
  sectionLetter: string;
  sectionLabel: string;
  mencionId: string;
  mencionCode: string;
  mencionName: string;
  tutorUserId: string | null;
  tutorName: string | null;
  tutorEmail: string | null;
  title: string;
  productiveLine: string;
  communityBeneficiary: string;
  problemStatement: string;
  generalObjective: string;
  specificObjectives: string[];
  fodaMatrix: PestFodaMatrix;
  systematizationSummary: string;
  budget: PestBudgetData;
  budgetSummary: PestBudgetSummary;
  currentPhase: PestPhase;
  approvalStatus: PestApprovalStatus;
  feriaStatus: PestFeriaStatus;
  feriaStandLabel: string | null;
  feriaNotes: string | null;
  rubricScores: Partial<PestRubricScores>;
  rubricTotal: number | null;
  evaluatedAt: string | null;
  createdAt: string;
  updatedAt: string;
  members: PestProjectMemberDto[];
  tasks: PestProjectTaskDto[];
  logs: PestProjectLogDto[];
  reports: PestProjectReportDto[];
  metrics: PestProjectMetrics;
}

export interface PestSectionClassmateDto {
  userId: string;
  enrollmentId: string;
  fullName: string;
  hasActiveProject: boolean;
}

export interface StudentPestWorkspaceData {
  studentUserId: string;
  studentName: string;
  enrollment: {
    sectionId: string;
    gradeYear: number;
    sectionLetter: string;
    mencionId: string;
    mencionCode: string;
    mencionName: string;
    schoolYearId: string;
    schoolYearName: string;
  } | null;
  assignedSectionTutor: {
    userId: string;
    fullName: string;
    email: string | null;
  } | null;
  classmates: PestSectionClassmateDto[];
  activeProject: PestProjectDetailDto | null;
  historicalProjects: PestProjectDetailDto[];
  brandAssets: PestBrandAssetDto[];
  referenceGuides: readonly PestReferenceGuideDto[];
  isGraduatingSixthYear: boolean;
}

export interface TeacherPestSectionOption {
  sectionId: string;
  gradeYear: number;
  sectionLetter: string;
  mencionId: string;
  mencionCode: string;
  mencionName: string;
  schoolYearId: string;
  students: PestSectionClassmateDto[];
}

export interface TeacherPestWorkspaceData {
  teacherUserId: string;
  teacherName: string;
  assignedSections: TeacherPestSectionOption[];
  projects: PestProjectDetailDto[];
  summary: {
    totalProjects: number;
    proposedCount: number;
    activeCount: number;
    evaluatedCount: number;
    stalledCount: number;
    unassignedStudentsCount: number;
  };
}

export interface PestEligibleTutorDto {
  userId: string;
  fullName: string;
  institutionalEmail: string | null;
}

export interface CoordinationPestWorkspaceData {
  actorRole: DashboardUserProfile["primaryRole"];
  canManage: boolean;
  isScopedToSingleMencion: boolean;
  allowedMenciones: MencionInfo[];
  selectedMencionId: string | "ALL";
  currentSchoolYearName: string | null;
  projects: PestProjectDetailDto[];
  eligibleTutors: PestEligibleTutorDto[];
  summary: {
    totalProjects: number;
    stalledCount: number;
    evaluatedCount: number;
    avgRubric: number | null;
    feriaNominatedCount: number;
    feriaSelectedCount: number;
    byPhase: Record<PestPhase, number>;
  };
}

export interface VerifiedPortfolioPestProject {
  id: string;
  title: string;
  productiveLine: string;
  roleLabel: string;
  schoolYearName: string;
  summary: string;
  impact: string;
  feriaStatus: PestFeriaStatus;
  feriaLabel: string;
  rubricTotal: number | null;
}

interface RawProjectRow {
  id: string;
  school_year_id: string;
  school_year_code: string;
  school_year_name: string;
  is_current_school_year: boolean;
  section_id: string;
  grade_year: number;
  section_letter: string;
  mencion_id: string;
  mencion_code: string;
  mencion_name: string;
  tutor_user_id: string | null;
  tutor_name: string | null;
  tutor_email: string | null;
  title: string;
  productive_line: string;
  community_beneficiary: string;
  problem_statement: string;
  general_objective: string;
  specific_objectives: unknown;
  foda_matrix: unknown;
  systematization_summary: string;
  budget_json: unknown;
  current_phase: PestPhase;
  approval_status: PestApprovalStatus;
  feria_status: PestFeriaStatus;
  feria_stand_label: string | null;
  feria_notes: string | null;
  rubric_scores: unknown;
  rubric_total: number | string | null;
  evaluated_at: string | null;
  created_at: string;
  updated_at: string;
}

function parseSpecificObjectives(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter((item) => item.length > 0)
    .slice(0, 6);
}

function parseFodaMatrix(raw: unknown): PestFodaMatrix {
  const parsed = pestFodaSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  return {
    fortalezas: [],
    oportunidades: [],
    debilidades: [],
    amenazas: [],
  };
}

function parseMaterials(raw: unknown): PestMaterialItem[] {
  if (!Array.isArray(raw)) return [];
  const out: PestMaterialItem[] = [];
  for (const item of raw) {
    const res = pestMaterialItemSchema.safeParse(item);
    if (res.success) out.push(res.data);
  }
  return out;
}

function parseRubricScores(raw: unknown): Partial<PestRubricScores> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;
  const out: Partial<PestRubricScores> = {};
  for (const key of [
    "diagnostico_pertinencia",
    "viabilidad_tecnica",
    "proceso_sistematizacion",
    "socializacion_feria",
  ] as const) {
    const val = Number(obj[key]);
    if (Number.isFinite(val) && val >= 0 && val <= 5) {
      out[key] = val;
    }
  }
  return out;
}

const PROJECT_SELECT_SQL = `
  SELECT sp.id,
         sp.school_year_id,
         sy.code AS school_year_code,
         sy.name AS school_year_name,
         sy.is_current AS is_current_school_year,
         sp.section_id,
         sec.grade_year,
         sec.section_letter,
         sp.mencion_id,
         m.code AS mencion_code,
         m.name AS mencion_name,
         sp.tutor_user_id,
         public.siga_pest_nombre_usuario(sp.tutor_user_id) AS tutor_name,
         NULL::text AS tutor_email,
         sp.title,
         sp.productive_line,
         sp.community_beneficiary,
         sp.problem_statement,
         sp.general_objective,
         sp.specific_objectives,
         sp.foda_matrix,
         sp.systematization_summary,
         sp.budget_json,
         sp.current_phase,
         sp.approval_status,
         sp.feria_status,
         sp.feria_stand_label,
         sp.feria_notes,
         sp.rubric_scores,
         sp.rubric_total,
         sp.evaluated_at,
         sp.created_at,
         sp.updated_at
    FROM public.socioproductive_projects sp
    JOIN public.school_years sy ON sy.id = sp.school_year_id
    JOIN public.sections sec ON sec.id = sp.section_id
    JOIN public.menciones m ON m.id = sp.mencion_id
`;

async function hydrateProjects(
  client: PoolClient,
  projectRows: RawProjectRow[]
): Promise<PestProjectDetailDto[]> {
  if (projectRows.length === 0) return [];
  const projectIds = projectRows.map((p) => p.id);

  const [membersRes, tasksRes, logsRes, reportsRes] = await Promise.all([
    client.query<{
      id: string;
      project_id: string;
      enrollment_id: string;
      student_user_id: string;
      member_role: PestMemberRole;
      joined_at: string;
      full_name: string;
      avatar_webp_url: string | null;
    }>(
      `SELECT pm.id,
              pm.project_id,
              pm.enrollment_id,
              pm.student_user_id,
              pm.member_role,
              pm.joined_at,
              COALESCE(public.siga_pest_nombre_usuario(pm.student_user_id), 'Estudiante') AS full_name,
              NULL::text AS avatar_webp_url
         FROM public.socioproductive_project_members pm
        WHERE pm.project_id = ANY($1::uuid[])
        ORDER BY CASE WHEN pm.member_role = 'lider' THEN 0 ELSE 1 END, full_name ASC`,
      [projectIds]
    ),
    client.query<{
      id: string;
      project_id: string;
      phase: PestPhase;
      title: string;
      description: string;
      assignee_user_id: string | null;
      assignee_name: string | null;
      due_date: string | null;
      priority: PestTaskPriority;
      status: PestTaskStatus;
      verification_source: string;
      completed_at: string | null;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT pt.id,
              pt.project_id,
              pt.phase,
              pt.title,
              pt.description,
              pt.assignee_user_id,
              public.siga_pest_nombre_usuario(pt.assignee_user_id) AS assignee_name,
              pt.due_date,
              pt.priority,
              pt.status,
              pt.verification_source,
              pt.completed_at,
              pt.created_at,
              pt.updated_at
         FROM public.socioproductive_project_tasks pt
        WHERE pt.project_id = ANY($1::uuid[])
          AND pt.deleted_at IS NULL
        ORDER BY pt.created_at ASC`,
      [projectIds]
    ),
    client.query<{
      id: string;
      project_id: string;
      entry_kind: "weekly_log" | "tutor_feedback" | "coord_review";
      phase: PestPhase;
      week_number: number | null;
      activity_date: string;
      title: string;
      summary: string;
      materials_json: unknown;
      evidence_storage_key: string | null;
      feedback_verdict: PestFeedbackVerdict | null;
      author_user_id: string;
      author_name: string;
      created_at: string;
    }>(
      `SELECT pl.id,
              pl.project_id,
              pl.entry_kind,
              pl.phase,
              pl.week_number,
              pl.activity_date,
              pl.title,
              pl.summary,
              pl.materials_json,
              pl.evidence_storage_key,
              pl.feedback_verdict,
              pl.author_user_id,
              COALESCE(public.siga_pest_nombre_usuario(pl.author_user_id), 'Usuario S.I.G.A.') AS author_name,
              pl.created_at
         FROM public.socioproductive_project_logs pl
        WHERE pl.project_id = ANY($1::uuid[])
          AND pl.deleted_at IS NULL
        ORDER BY pl.created_at DESC`,
      [projectIds]
    ),
    client.query<{
      id: string;
      project_id: string;
      document_kind: PestReportKind;
      version_number: number;
      file_name: string;
      file_size_bytes: number;
      student_notes: string;
      review_status: PestReportStatus;
      tutor_feedback: string | null;
      uploaded_by: string;
      uploaded_by_name: string;
      reviewed_by_name: string | null;
      reviewed_at: string | null;
      created_at: string;
    }>(
      `SELECT pr.id,
              pr.project_id,
              pr.document_kind,
              pr.version_number,
              pr.file_name,
              pr.file_size_bytes,
              pr.student_notes,
              pr.review_status,
              pr.tutor_feedback,
              pr.uploaded_by,
              COALESCE(public.siga_pest_nombre_usuario(pr.uploaded_by), 'Estudiante') AS uploaded_by_name,
              public.siga_pest_nombre_usuario(pr.reviewed_by) AS reviewed_by_name,
              pr.reviewed_at,
              pr.created_at
         FROM public.socioproductive_project_reports pr
        WHERE pr.project_id = ANY($1::uuid[])
          AND pr.deleted_at IS NULL
        ORDER BY pr.document_kind ASC, pr.version_number DESC`,
      [projectIds]
    ),
  ]);

  const membersByProj = new Map<string, PestProjectMemberDto[]>();
  for (const row of membersRes.rows) {
    const list = membersByProj.get(row.project_id) ?? [];
    list.push({
      id: row.id,
      userId: row.student_user_id,
      enrollmentId: row.enrollment_id,
      fullName: row.full_name,
      avatarUrl: row.avatar_webp_url,
      memberRole: row.member_role,
      joinedAt: row.joined_at,
    });
    membersByProj.set(row.project_id, list);
  }

  const tasksByProj = new Map<string, PestProjectTaskDto[]>();
  for (const row of tasksRes.rows) {
    const list = tasksByProj.get(row.project_id) ?? [];
    list.push({
      id: row.id,
      projectId: row.project_id,
      phase: row.phase,
      title: row.title,
      description: row.description,
      assigneeUserId: row.assignee_user_id,
      assigneeName: row.assignee_name,
      dueDate: row.due_date,
      priority: row.priority,
      status: row.status,
      verificationSource: row.verification_source,
      completedAt: row.completed_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
    tasksByProj.set(row.project_id, list);
  }

  const logsByProj = new Map<string, PestProjectLogDto[]>();
  for (const row of logsRes.rows) {
    const list = logsByProj.get(row.project_id) ?? [];
    list.push({
      id: row.id,
      projectId: row.project_id,
      entryKind: row.entry_kind,
      phase: row.phase,
      weekNumber: row.week_number,
      activityDate: row.activity_date,
      title: row.title,
      summary: row.summary,
      materials: parseMaterials(row.materials_json),
      evidenceStorageKey: row.evidence_storage_key,
      feedbackVerdict: row.feedback_verdict,
      authorUserId: row.author_user_id,
      authorName: row.author_name,
      createdAt: row.created_at,
    });
    logsByProj.set(row.project_id, list);
  }

  const reportsByProj = new Map<string, PestProjectReportDto[]>();
  for (const row of reportsRes.rows) {
    const list = reportsByProj.get(row.project_id) ?? [];
    list.push({
      id: row.id,
      projectId: row.project_id,
      documentKind: row.document_kind,
      versionNumber: Number(row.version_number),
      fileName: row.file_name,
      fileSizeBytes: Number(row.file_size_bytes),
      studentNotes: row.student_notes ?? "",
      reviewStatus: row.review_status,
      tutorFeedback: row.tutor_feedback ?? null,
      uploadedByUserId: row.uploaded_by,
      uploadedByName: row.uploaded_by_name,
      reviewedByName: row.reviewed_by_name ?? null,
      reviewedAt: row.reviewed_at ?? null,
      createdAt: row.created_at,
    });
    reportsByProj.set(row.project_id, list);
  }

  const now = new Date();
  return projectRows.map((p) => {
    const specificObjectives = parseSpecificObjectives(p.specific_objectives);
    const fodaMatrix = parseFodaMatrix(p.foda_matrix);
    const budget = parsePestBudget(p.budget_json);
    const budgetSummary = computePestBudgetSummary(budget);
    const rubricScores = parseRubricScores(p.rubric_scores);
    const members = membersByProj.get(p.id) ?? [];
    const tasks = tasksByProj.get(p.id) ?? [];
    const logs = logsByProj.get(p.id) ?? [];
    const reports = reportsByProj.get(p.id) ?? [];
    const metrics = computePestProjectMetrics(
      {
        approvalStatus: p.approval_status,
        problemStatement: p.problem_statement,
        generalObjective: p.general_objective,
        specificObjectives,
        fodaMatrix,
        systematizationSummary: p.systematization_summary,
        updatedAt: p.updated_at,
        rubricScores,
      },
      tasks,
      logs,
      now
    );

    return {
      id: p.id,
      schoolYearId: p.school_year_id,
      schoolYearCode: p.school_year_code,
      schoolYearName: p.school_year_name,
      isCurrentSchoolYear: p.is_current_school_year,
      sectionId: p.section_id,
      gradeYear: p.grade_year,
      sectionLetter: p.section_letter,
      sectionLabel: `${p.grade_year}.º Año "${p.section_letter}"`,
      mencionId: p.mencion_id,
      mencionCode: p.mencion_code,
      mencionName: p.mencion_name,
      tutorUserId: p.tutor_user_id,
      tutorName: p.tutor_name,
      tutorEmail: p.tutor_email,
      title: p.title,
      productiveLine: p.productive_line,
      communityBeneficiary: p.community_beneficiary,
      problemStatement: p.problem_statement,
      generalObjective: p.general_objective,
      specificObjectives,
      fodaMatrix,
      systematizationSummary: p.systematization_summary,
      budget,
      budgetSummary,
      currentPhase: p.current_phase,
      approvalStatus: p.approval_status,
      feriaStatus: p.feria_status,
      feriaStandLabel: p.feria_stand_label,
      feriaNotes: p.feria_notes,
      rubricScores,
      rubricTotal:
        p.rubric_total !== null && p.rubric_total !== undefined
          ? Number(p.rubric_total)
          : metrics.rubricTotal,
      evaluatedAt: p.evaluated_at,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
      members,
      tasks,
      logs,
      reports,
      metrics,
    };
  });
}

function parseBrandStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
}

function parseBrandPalette(raw: unknown): PestBrandColorDto[] {
  if (!Array.isArray(raw)) return [];
  const out: PestBrandColorDto[] = [];
  for (const item of raw) {
    if (
      item &&
      typeof item === "object" &&
      typeof (item as Record<string, unknown>).name === "string" &&
      typeof (item as Record<string, unknown>).hex === "string"
    ) {
      const obj = item as Record<string, unknown>;
      out.push({
        name: String(obj.name),
        hex: String(obj.hex),
        usage: typeof obj.usage === "string" ? obj.usage : "",
      });
    }
  }
  return out;
}

export async function getStudentPestWorkspace(
  profile: DashboardUserProfile
): Promise<StudentPestWorkspaceData> {
  const fullName = `${profile.firstName} ${profile.lastName}`.trim();
  const fallback: StudentPestWorkspaceData = {
    studentUserId: profile.internalUserId,
    studentName: fullName,
    enrollment: null,
    assignedSectionTutor: null,
    classmates: [],
    activeProject: null,
    historicalProjects: [],
    brandAssets: [],
    referenceGuides: PEST_OFFICIAL_REFERENCE_GUIDES,
    isGraduatingSixthYear: (profile.currentGradeYear ?? 0) >= 6,
  };

  if (
    !isNeonDatabaseConfigured() ||
    profile.accessTier !== "verified_workspace"
  ) {
    return fallback;
  }

  try {
    return await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const [enrRow, brandAssetsRes] = await Promise.all([
          querySingleRow<{
            section_id: string;
            grade_year: number;
            section_letter: string;
            mencion_id: string;
            mencion_code: string;
            mencion_name: string;
            school_year_id: string;
            school_year_name: string;
          }>(
            client,
            `SELECT e.section_id,
                    e.grade_year,
                    sec.section_letter,
                    e.mencion_id,
                    m.code AS mencion_code,
                    m.name AS mencion_name,
                    e.school_year_id,
                    sy.name AS school_year_name
               FROM public.enrollments e
               JOIN public.school_years sy ON sy.id = e.school_year_id
               JOIN public.sections sec ON sec.id = e.section_id
               JOIN public.menciones m ON m.id = e.mencion_id
              WHERE e.student_user_id = $1::uuid
                AND e.deleted_at IS NULL
                AND e.enrollment_status = 'active'
                AND sy.is_current = true
              ORDER BY e.created_at DESC
              LIMIT 1`,
            [profile.internalUserId]
          ),
          client.query<{
            id: string;
            slug: string;
            entity_name: string;
            asset_category: "institucion" | "ministerio" | "sistema";
            variant_label: string;
            file_url: string;
            file_format: "PNG" | "WEBP" | "SVG";
            recommended_placement: string;
            usage_dos: unknown;
            usage_donts: unknown;
            palette_json: unknown;
            typography_notes: string | null;
            display_order: number;
          }>(
            `SELECT ba.id,
                    ba.slug,
                    ba.entity_name,
                    ba.asset_category,
                    ba.variant_label,
                    ba.file_url,
                    ba.file_format,
                    ba.recommended_placement,
                    ba.usage_dos,
                    ba.usage_donts,
                    ba.palette_json,
                    ba.typography_notes,
                    ba.display_order
               FROM public.internship_brand_assets ba
              WHERE ba.is_active = true
              ORDER BY ba.display_order ASC, ba.entity_name ASC`
          ),
        ]);

        const brandAssets: PestBrandAssetDto[] = brandAssetsRes.rows.map(
          (ba) => ({
            id: ba.id,
            slug: ba.slug,
            entityName: ba.entity_name,
            assetCategory: ba.asset_category,
            variantLabel: ba.variant_label,
            fileUrl: ba.file_url,
            fileFormat: ba.file_format,
            recommendedPlacement: ba.recommended_placement,
            usageDos: parseBrandStringArray(ba.usage_dos),
            usageDonts: parseBrandStringArray(ba.usage_donts),
            palette: parseBrandPalette(ba.palette_json),
            typographyNotes: ba.typography_notes,
            displayOrder: Number(ba.display_order ?? 10),
          })
        );

        const projectsRes = await client.query<RawProjectRow>(
          `${PROJECT_SELECT_SQL}
            WHERE sp.deleted_at IS NULL
              AND EXISTS (
                SELECT 1
                  FROM public.socioproductive_project_members pm
                 WHERE pm.project_id = sp.id
                   AND pm.student_user_id = $1::uuid
              )
            ORDER BY sy.is_current DESC, sp.updated_at DESC
            LIMIT 12`,
          [profile.internalUserId]
        );

        const hydrated = await hydrateProjects(client, projectsRes.rows);
        const activeProject =
          hydrated.find(
            (p) => p.isCurrentSchoolYear && p.approvalStatus !== "archived"
          ) ?? null;
        const historicalProjects = hydrated.filter(
          (p) => p.id !== activeProject?.id
        );

        let classmates: PestSectionClassmateDto[] = [];
        let assignedSectionTutor: StudentPestWorkspaceData["assignedSectionTutor"] =
          null;

        if (enrRow && enrRow.grade_year >= 1 && enrRow.grade_year <= 5) {
          const [classmatesRaw, tutorRow] = await Promise.all([
            callNeonRpcScalar<PestSectionClassmateDto[]>(
              client,
              "siga_pest_listar_companeros_seccion",
              {}
            ),
            callNeonRpcScalar<{
              userId: string;
              fullName: string;
              email: string | null;
            } | null>(client, "siga_pest_obtener_tutor_seccion", {
              p_section_id: enrRow.section_id,
              p_school_year_id: enrRow.school_year_id,
            }),
          ]);

          if (Array.isArray(classmatesRaw)) {
            classmates = classmatesRaw;
          }
          if (tutorRow) {
            assignedSectionTutor = tutorRow;
          }
        }

        return {
          studentUserId: profile.internalUserId,
          studentName: fullName,
          enrollment: enrRow
            ? {
                sectionId: enrRow.section_id,
                gradeYear: enrRow.grade_year,
                sectionLetter: enrRow.section_letter,
                mencionId: enrRow.mencion_id,
                mencionCode: enrRow.mencion_code,
                mencionName: enrRow.mencion_name,
                schoolYearId: enrRow.school_year_id,
                schoolYearName: enrRow.school_year_name,
              }
            : null,
          assignedSectionTutor,
          classmates,
          activeProject,
          historicalProjects,
          brandAssets,
          referenceGuides: PEST_OFFICIAL_REFERENCE_GUIDES,
          isGraduatingSixthYear: (enrRow?.grade_year ?? profile.currentGradeYear ?? 0) >= 6,
        };
      }
    );
  } catch (error) {
    devError("proyectos:student-workspace", "Error cargando proyectos PEST del estudiante", error);
    return fallback;
  }
}

export async function getTeacherPestWorkspace(
  profile: DashboardUserProfile
): Promise<TeacherPestWorkspaceData> {
  const fullName = `${profile.firstName} ${profile.lastName}`.trim();
  const fallback: TeacherPestWorkspaceData = {
    teacherUserId: profile.internalUserId,
    teacherName: fullName,
    assignedSections: [],
    projects: [],
    summary: {
      totalProjects: 0,
      proposedCount: 0,
      activeCount: 0,
      evaluatedCount: 0,
      stalledCount: 0,
      unassignedStudentsCount: 0,
    },
  };

  if (!isNeonDatabaseConfigured()) return fallback;

  const authCheck = assertAuthorizedRole(
    profile,
    ["docente", "coordinador_mencion", "direccion"],
    { requireVerifiedWorkspace: true }
  );
  if (!authCheck.ok) return fallback;

  try {
    return await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const sectionsRes = await client.query<{
          section_id: string;
          grade_year: number;
          section_letter: string;
          mencion_id: string;
          mencion_code: string;
          mencion_name: string;
          school_year_id: string;
        }>(
          `SELECT DISTINCT
                  sec.id AS section_id,
                  sec.grade_year,
                  sec.section_letter,
                  sec.mencion_id,
                  m.code AS mencion_code,
                  m.name AS mencion_name,
                  ta.school_year_id
             FROM public.teacher_assignments ta
             JOIN public.school_years sy ON sy.id = ta.school_year_id AND sy.is_current = true
             JOIN public.sections sec ON sec.id = ta.section_id AND sec.deleted_at IS NULL
             JOIN public.menciones m ON m.id = sec.mencion_id
             JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
             JOIN public.subjects subj ON subj.id = cs.subject_id
            WHERE ta.teacher_user_id = $1::uuid
              AND ta.is_active = true
              AND subj.code = 'PEST'
              AND sec.grade_year BETWEEN 1 AND 5
            ORDER BY sec.grade_year ASC, sec.section_letter ASC`,
          [profile.internalUserId]
        );

        const assignedSectionIds = sectionsRes.rows.map((s) => s.section_id);

        const projectsRes = await client.query<RawProjectRow>(
          `${PROJECT_SELECT_SQL}
            WHERE sp.deleted_at IS NULL
              AND sy.is_current = true
              AND sp.approval_status <> 'archived'
              AND (
                sp.tutor_user_id = $1::uuid
                OR sp.section_id = ANY($2::uuid[])
              )
            ORDER BY
              CASE sp.approval_status
                WHEN 'proposed' THEN 0
                WHEN 'changes_requested' THEN 1
                WHEN 'active' THEN 2
                ELSE 3
              END,
              sec.grade_year ASC,
              sec.section_letter ASC,
              sp.updated_at DESC
            LIMIT 80`,
          [profile.internalUserId, assignedSectionIds]
        );

        const projects = await hydrateProjects(client, projectsRes.rows);

        const activeMemberIds = new Set<string>();
        for (const p of projects) {
          for (const m of p.members) {
            activeMemberIds.add(m.userId);
          }
        }

        const assignedSections: TeacherPestSectionOption[] = [];
        if (assignedSectionIds.length > 0) {
          const studentsRes = await client.query<{
            section_id: string;
            enrollment_id: string;
            student_user_id: string;
            full_name: string;
          }>(
            `SELECT e.section_id,
                    e.id AS enrollment_id,
                    e.student_user_id,
                    trim(concat_ws(' ', u.first_name, u.last_name)) AS full_name
               FROM public.enrollments e
               JOIN public.school_years sy ON sy.id = e.school_year_id AND sy.is_current = true
               JOIN public.users u ON u.id = e.student_user_id
              WHERE e.section_id = ANY($1::uuid[])
                AND e.deleted_at IS NULL
                AND e.enrollment_status = 'active'
                AND u.deleted_at IS NULL
                AND u.is_active = true
              ORDER BY u.first_name ASC, u.last_name ASC`,
            [assignedSectionIds]
          );

          const studentsBySection = new Map<string, PestSectionClassmateDto[]>();
          for (const st of studentsRes.rows) {
            const list = studentsBySection.get(st.section_id) ?? [];
            list.push({
              userId: st.student_user_id,
              enrollmentId: st.enrollment_id,
              fullName: st.full_name,
              hasActiveProject: activeMemberIds.has(st.student_user_id),
            });
            studentsBySection.set(st.section_id, list);
          }

          for (const sec of sectionsRes.rows) {
            assignedSections.push({
              sectionId: sec.section_id,
              gradeYear: sec.grade_year,
              sectionLetter: sec.section_letter,
              mencionId: sec.mencion_id,
              mencionCode: sec.mencion_code,
              mencionName: sec.mencion_name,
              schoolYearId: sec.school_year_id,
              students: studentsBySection.get(sec.section_id) ?? [],
            });
          }
        }

        const unassignedStudentsCount = assignedSections.reduce(
          (acc, sec) =>
            acc + sec.students.filter((st) => !st.hasActiveProject).length,
          0
        );

        return {
          teacherUserId: profile.internalUserId,
          teacherName: fullName,
          assignedSections,
          projects,
          summary: {
            totalProjects: projects.length,
            proposedCount: projects.filter((p) => p.approvalStatus === "proposed")
              .length,
            activeCount: projects.filter((p) => p.approvalStatus === "active")
              .length,
            evaluatedCount: projects.filter((p) => p.rubricTotal !== null)
              .length,
            stalledCount: projects.filter((p) => p.metrics.isStalled).length,
            unassignedStudentsCount,
          },
        };
      }
    );
  } catch (error) {
    devError("proyectos:teacher-workspace", "Error cargando tutoría PEST docente", error);
    return fallback;
  }
}

export async function getCoordinationPestWorkspace(
  profile: DashboardUserProfile,
  requestedMencionId?: string | null
): Promise<
  | { ok: true; data: CoordinationPestWorkspaceData }
  | { ok: false; message: string }
> {
  const authCheck = assertAuthorizedRole(profile, PEST_COORD_READ_ROLES, {
    requireVerifiedWorkspace: true,
  });
  if (!authCheck.ok) {
    return authCheck;
  }

  if (!isNeonDatabaseConfigured()) {
    return { ok: false, message: "El servicio de datos no está disponible." };
  }

  const catalog = await getCachedAcademicCatalog();
  const allMenciones: MencionInfo[] = catalog.menciones.map((m) => ({
    id: m.id,
    code: m.code,
    name: m.name,
    description: m.description ?? null,
  }));

  const isScopedToSingleMencion = profile.primaryRole === "coordinador_mencion";
  const scopedMencion = isScopedToSingleMencion
    ? allMenciones.find((m) => m.id === profile.activeRoleMencionId) ?? null
    : null;

  if (isScopedToSingleMencion && !scopedMencion) {
    return {
      ok: false,
      message:
        "Tu rol de Coordinación de Mención aún no tiene una mención asignada.",
    };
  }

  const allowedMenciones = scopedMencion ? [scopedMencion] : allMenciones;
  const canManage = canWritePestCoordination(profile.primaryRole);

  const selectedMencionId: string | "ALL" = scopedMencion
    ? scopedMencion.id
    : requestedMencionId &&
        requestedMencionId !== "ALL" &&
        allowedMenciones.some((m) => m.id === requestedMencionId)
      ? requestedMencionId
      : "ALL";

  try {
    return await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const syRow = await querySingleRow<{ name: string }>(
          client,
          `SELECT name FROM public.school_years WHERE is_current = true LIMIT 1`
        );

        const projectsRes = await client.query<RawProjectRow>(
          `${PROJECT_SELECT_SQL}
            WHERE sp.deleted_at IS NULL
              AND sy.is_current = true
              AND ($1::uuid IS NULL OR sp.mencion_id = $1::uuid)
            ORDER BY
              CASE sp.feria_status
                WHEN 'awarded' THEN 0
                WHEN 'selected' THEN 1
                WHEN 'nominated' THEN 2
                ELSE 3
              END,
              sec.grade_year ASC,
              sec.section_letter ASC,
              sp.updated_at DESC
            LIMIT 160`,
          [selectedMencionId === "ALL" ? null : selectedMencionId]
        );

        const [projects, eligibleTutorsRaw] = await Promise.all([
          hydrateProjects(client, projectsRes.rows),
          canManage
            ? callNeonRpcScalar<PestEligibleTutorDto[]>(
                client,
                "siga_pest_listar_docentes_tutores",
                {}
              )
            : Promise.resolve([]),
        ]);
        const eligibleTutors = Array.isArray(eligibleTutorsRaw)
          ? eligibleTutorsRaw
          : [];

        const byPhase: Record<PestPhase, number> = {
          diagnostico: 0,
          planificacion: 0,
          ejecucion: 0,
          evaluacion_feria: 0,
        };
        let rubricSum = 0;
        let evaluatedCount = 0;

        for (const p of projects) {
          byPhase[p.currentPhase] += 1;
          if (p.rubricTotal !== null) {
            rubricSum += p.rubricTotal;
            evaluatedCount += 1;
          }
        }

        return {
          ok: true,
          data: {
            actorRole: profile.primaryRole,
            canManage,
            isScopedToSingleMencion,
            allowedMenciones,
            selectedMencionId,
            currentSchoolYearName: syRow?.name ?? null,
            projects,
            eligibleTutors,
            summary: {
              totalProjects: projects.length,
              stalledCount: projects.filter((p) => p.metrics.isStalled).length,
              evaluatedCount,
              avgRubric:
                evaluatedCount > 0
                  ? Math.round((rubricSum / evaluatedCount) * 10) / 10
                  : null,
              feriaNominatedCount: projects.filter(
                (p) => p.feriaStatus === "nominated"
              ).length,
              feriaSelectedCount: projects.filter(
                (p) =>
                  p.feriaStatus === "selected" || p.feriaStatus === "awarded"
              ).length,
              byPhase,
            },
          },
        };
      }
    );
  } catch (error) {
    devError("proyectos:coord-workspace", "Error cargando coordinación PEST", error);
    return {
      ok: false,
      message: "No fue posible consultar los proyectos socioproductivos en este momento.",
    };
  }
}

export async function getVerifiedPestProjectsForPortfolio(
  profile: DashboardUserProfile
): Promise<VerifiedPortfolioPestProject[]> {
  if (
    !isNeonDatabaseConfigured() ||
    profile.primaryRole !== "estudiante" ||
    profile.accessTier !== "verified_workspace"
  ) {
    return [];
  }

  try {
    return await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const res = await client.query<{
          id: string;
          title: string;
          productive_line: string;
          member_role: PestMemberRole;
          school_year_name: string;
          general_objective: string;
          systematization_summary: string;
          community_beneficiary: string;
          feria_status: PestFeriaStatus;
          rubric_total: number | string | null;
        }>(
          `SELECT sp.id,
                  sp.title,
                  sp.productive_line,
                  pm.member_role,
                  sy.name AS school_year_name,
                  sp.general_objective,
                  sp.systematization_summary,
                  sp.community_beneficiary,
                  sp.feria_status,
                  sp.rubric_total
             FROM public.socioproductive_projects sp
             JOIN public.socioproductive_project_members pm
               ON pm.project_id = sp.id
              AND pm.student_user_id = $1::uuid
             JOIN public.school_years sy ON sy.id = sp.school_year_id
            WHERE sp.deleted_at IS NULL
              AND sp.approval_status <> 'archived'
            ORDER BY sy.is_current DESC, sp.updated_at DESC
            LIMIT 6`,
          [profile.internalUserId]
        );

        return res.rows.map((row) => {
          const summary =
            row.systematization_summary.trim() ||
            row.general_objective.trim() ||
            `Proyecto socioproductivo en la línea ${row.productive_line}.`;
          const impactParts: string[] = [];
          if (row.community_beneficiary.trim()) {
            impactParts.push(`Beneficiario: ${row.community_beneficiary.trim()}`);
          }
          if (row.feria_status !== "none") {
            impactParts.push(PEST_FERIA_LABELS[row.feria_status]);
          }
          const rubric =
            row.rubric_total !== null && row.rubric_total !== undefined
              ? Number(row.rubric_total)
              : null;
          if (rubric !== null) {
            impactParts.push(`Evaluación PEST: ${rubric} / 20 pts`);
          }

          return {
            id: row.id,
            title: row.title,
            productiveLine: row.productive_line,
            roleLabel: PEST_MEMBER_ROLE_LABELS[row.member_role] ?? "Integrante",
            schoolYearName: row.school_year_name,
            summary: summary.slice(0, 520),
            impact: impactParts.join(" · ").slice(0, 250),
            feriaStatus: row.feria_status,
            feriaLabel: PEST_FERIA_LABELS[row.feria_status],
            rubricTotal: rubric,
          };
        });
      }
    );
  } catch (error) {
    devError("proyectos:portfolio-sync", "Error leyendo proyectos PEST para portafolio", error);
    return [];
  }
}
