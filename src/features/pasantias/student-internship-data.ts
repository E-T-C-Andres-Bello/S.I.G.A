import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import {
  isNeonDatabaseConfigured,
  querySingleRow,
  withUserDb,
  type NeonAuthSessionContext,
} from "@/lib/db/neon";
import { formatVenezuelanCedulaDisplay } from "@/lib/validators/auth";
import {
  computeInternshipHoursSummary,
  internshipNormativeReviewSchema,
  resolveStudentInternshipAccessMode,
  type InternshipHoursSummary,
  type InternshipNormativeReview,
  type InternshipPdfTemplateKey,
  type InternshipSector,
} from "@/lib/validators/pasantias";

export interface InternshipCompanyItem {
  id: string;
  rif: string;
  businessName: string;
  sector: InternshipSector;
  parishZone: string;
  address: string;
  contactName: string;
  contactEmail: string | null;
  contactPhone: string | null;
  availableSlots: number;
}

export interface InternshipWeeklyLogItem {
  id: string;
  weekNumber: number;
  hoursLogged: number;
  activitiesSummary: string;
  tutorApproved: boolean;
  tutorComment: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InternshipReportItem {
  id: string;
  versionNumber: number;
  fileStorageKey: string;
  academicStatus: string;
  aiNormativeReview: InternshipNormativeReview | null;
  tutorFeedback: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface InternshipEvaluationItem {
  id: string;
  evaluatorType: "company_tutor" | "academic_tutor";
  finalScore: number;
  observations: string | null;
  submittedAt: string;
}

export interface InternshipPlacementDetail {
  id: string;
  status: string;
  startDate: string;
  endDate: string;
  aiMatchScore: number | null;
  companyTutorName: string;
  companyTutorEmail: string | null;
  academicTutorName: string;
  academicTutorEmail: string | null;
  company: {
    id: string;
    rif: string;
    businessName: string;
    sector: InternshipSector;
    parishZone: string;
    address: string;
  };
}

export interface InternshipGuideResourceItem {
  id: string;
  slug: string;
  resourceKind:
    | "manual"
    | "format_template"
    | "report_chapter"
    | "normative_rule"
    | "checklist_phase";
  title: string;
  subtitle: string | null;
  summary: string;
  bodyMarkdown: string | null;
  mencionCode: string | null;
  fileUrl: string | null;
  pdfTemplateKey: InternshipPdfTemplateKey | null;
  metadata: Record<string, unknown>;
  displayOrder: number;
  isOfficialInstitution: boolean;
}

export interface InternshipBrandColor {
  name: string;
  hex: string;
  usage: string;
}

export interface InternshipBrandAssetItem {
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
  palette: InternshipBrandColor[];
  typographyNotes: string | null;
  displayOrder: number;
}

export interface InternshipCompanyProposalItem {
  id: string;
  existingCompanyId: string | null;
  companyBusinessName: string;
  companyRif: string;
  companySector: InternshipSector;
  companyParishZone: string;
  companyAddress: string;
  companyContactName: string;
  companyContactEmail: string | null;
  companyContactPhone: string | null;
  departmentName: string;
  companyTutorName: string;
  companyTutorRole: string | null;
  companyTutorEmail: string | null;
  companyTutorPhone: string | null;
  proposedStartDate: string;
  proposedEndDate: string;
  studentNotes: string | null;
  status: "pending_review" | "changes_requested" | "approved" | "rejected";
  adminFeedback: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudentInternshipPortalData {
  accessMode: "blocked" | "preparacion" | "operativo";
  student: {
    internalUserId: string;
    fullName: string;
    cedulaDisplay: string;
    institutionalEmail: string | null;
    gradeYear: number | null;
    sectionLetter: string | null;
    mencionCode: string | null;
    mencionName: string | null;
    mencionSpecialty: string | null;
    schoolYearName: string | null;
  };
  placement: InternshipPlacementDetail | null;
  companyProposals: InternshipCompanyProposalItem[];
  hours: InternshipHoursSummary;
  weeklyLogs: InternshipWeeklyLogItem[];
  reports: InternshipReportItem[];
  evaluations: InternshipEvaluationItem[];
  companies: InternshipCompanyItem[];
  resources: InternshipGuideResourceItem[];
  brandAssets: InternshipBrandAssetItem[];
  aiQuotaRemaining: number;
}

interface EnrollmentRow {
  id: string;
  grade_year: number;
  section_letter: string | null;
  mencion_code: string | null;
  mencion_name: string | null;
  mencion_specialty: string | null;
  school_year_name: string | null;
}

interface PlacementRow {
  id: string;
  status: string;
  start_date: string;
  end_date: string;
  ai_match_score: number | string | null;
  company_tutor_name: string;
  company_tutor_email: string | null;
  academic_tutor_name: string | null;
  academic_tutor_email: string | null;
  company_id: string;
  company_rif: string;
  company_business_name: string;
  company_sector: InternshipSector;
  company_parish_zone: string;
  company_address: string;
}

interface WeeklyLogRow {
  id: string;
  week_number: number;
  hours_logged: number | string;
  activities_summary: string;
  tutor_approved: boolean;
  tutor_comment: string | null;
  created_at: string;
  updated_at: string;
}

interface ReportRow {
  id: string;
  version_number: number;
  file_path_or_drive_id: string;
  academic_status: string;
  ai_normative_review: unknown;
  tutor_feedback: string | null;
  reviewed_at: string | null;
  created_at: string;
}

interface EvaluationRow {
  id: string;
  evaluator_type: "company_tutor" | "academic_tutor";
  final_score: number | string;
  observations: string | null;
  submitted_at: string;
}

interface CompanyRow {
  id: string;
  rif: string;
  business_name: string;
  sector: InternshipSector;
  parish_zone: string;
  address: string;
  contact_name: string;
  contact_email: string | null;
  contact_phone: string | null;
  available_slots: number;
}

interface ResourceRow {
  id: string;
  slug: string;
  resource_kind: InternshipGuideResourceItem["resourceKind"];
  title: string;
  subtitle: string | null;
  summary: string;
  body_markdown: string | null;
  mencion_code: string | null;
  file_url: string | null;
  pdf_template_key: InternshipPdfTemplateKey | null;
  metadata_json: Record<string, unknown> | null;
  display_order: number;
  is_official_institution: boolean;
}

interface BrandAssetRow {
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
}

interface CompanyProposalRow {
  id: string;
  existing_company_id: string | null;
  company_business_name: string;
  company_rif: string;
  company_sector: InternshipSector;
  company_parish_zone: string;
  company_address: string;
  company_contact_name: string;
  company_contact_email: string | null;
  company_contact_phone: string | null;
  department_name: string;
  company_tutor_name: string;
  company_tutor_role: string | null;
  company_tutor_email: string | null;
  company_tutor_phone: string | null;
  proposed_start_date: string;
  proposed_end_date: string;
  student_notes: string | null;
  status: "pending_review" | "changes_requested" | "approved" | "rejected";
  admin_feedback: string | null;
  created_at: string;
  updated_at: string;
}

function parseStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
}

function parsePaletteArray(raw: unknown): InternshipBrandColor[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const rec = entry as Record<string, unknown>;
      const name = typeof rec.name === "string" ? rec.name.trim() : "";
      const hex = typeof rec.hex === "string" ? rec.hex.trim() : "";
      const usage = typeof rec.usage === "string" ? rec.usage.trim() : "";
      if (!name || !hex) return null;
      return { name, hex, usage };
    })
    .filter((item): item is InternshipBrandColor => item !== null);
}

export async function getStudentInternshipPortalData(
  profile: DashboardUserProfile
): Promise<StudentInternshipPortalData> {
  const fullName = `${profile.firstName} ${profile.lastName}`.trim();
  const cedulaDisplay = formatVenezuelanCedulaDisplay(profile.cedula);

  const empty: StudentInternshipPortalData = {
    accessMode: resolveStudentInternshipAccessMode(
      profile.currentGradeYear ?? null
    ),
    student: {
      internalUserId: profile.internalUserId,
      fullName,
      cedulaDisplay,
      institutionalEmail: profile.institutionalEmail,
      gradeYear: profile.currentGradeYear ?? null,
      sectionLetter: null,
      mencionCode: null,
      mencionName: null,
      mencionSpecialty: null,
      schoolYearName: null,
    },
    placement: null,
    companyProposals: [],
    hours: computeInternshipHoursSummary([]),
    weeklyLogs: [],
    reports: [],
    evaluations: [],
    companies: [],
    resources: [],
    brandAssets: [],
    aiQuotaRemaining: 10,
  };

  if (!isNeonDatabaseConfigured()) {
    return empty;
  }

  const authSession: NeonAuthSessionContext = {
    authUserId: profile.authUserId,
    email: profile.authEmail,
  };

  return withUserDb(authSession, async (client) => {
    const snapshot = await querySingleRow<{
      enrollment_json: EnrollmentRow | null;
      placement_json: PlacementRow | null;
      logs_json: WeeklyLogRow[] | null;
      reports_json: ReportRow[] | null;
      evaluations_json: EvaluationRow[] | null;
      companies_json: CompanyRow[] | null;
      resources_json: ResourceRow[] | null;
      brand_assets_json: BrandAssetRow[] | null;
      proposals_json: CompanyProposalRow[] | null;
      ai_used_today: number | null;
    }>(
      client,
      `WITH cur_enr AS (
         SELECT e.id,
                e.grade_year,
                sec.section_letter,
                m.code AS mencion_code,
                m.name AS mencion_name,
                m.specialty AS mencion_specialty,
                sy.name AS school_year_name
           FROM public.enrollments e
           JOIN public.school_years sy ON sy.id = e.school_year_id
           LEFT JOIN public.sections sec ON sec.id = e.section_id
           LEFT JOIN public.menciones m ON m.id = e.mencion_id
          WHERE e.student_user_id = $1::uuid
            AND e.deleted_at IS NULL
          ORDER BY sy.is_current DESC, sy.start_date DESC NULLS LAST, e.grade_year DESC
          LIMIT 1
       ),
       cur_place AS (
         SELECT ip.id,
                ip.status,
                ip.start_date,
                ip.end_date,
                ip.ai_match_score,
                ip.company_tutor_name,
                ip.company_tutor_email,
                trim(COALESCE(tut.first_name, '') || ' ' || COALESCE(tut.last_name, '')) AS academic_tutor_name,
                tut.institutional_email AS academic_tutor_email,
                ic.id AS company_id,
                ic.rif AS company_rif,
                ic.business_name AS company_business_name,
                ic.sector AS company_sector,
                ic.parish_zone AS company_parish_zone,
                ic.address AS company_address
           FROM public.internship_placements ip
           JOIN cur_enr ce ON ce.id = ip.enrollment_id
           JOIN public.internship_companies ic ON ic.id = ip.company_id
           LEFT JOIN public.users tut ON tut.id = ip.academic_tutor_user_id
          LIMIT 1
       )
       SELECT
         (SELECT row_to_json(ce) FROM cur_enr ce) AS enrollment_json,
         (SELECT row_to_json(cp) FROM cur_place cp) AS placement_json,
         COALESCE((
           SELECT json_agg(l_row ORDER BY l_row.week_number ASC)
             FROM (
               SELECT l.id, l.week_number, l.hours_logged, l.activities_summary,
                      l.tutor_approved, l.tutor_comment, l.created_at, l.updated_at
                 FROM public.internship_weekly_logs l
                 JOIN cur_place cp ON cp.id = l.placement_id
             ) l_row
         ), '[]'::json) AS logs_json,
         COALESCE((
           SELECT json_agg(r_row ORDER BY r_row.version_number DESC)
             FROM (
               SELECT r.id, r.version_number, r.file_path_or_drive_id,
                      r.academic_status, r.ai_normative_review, r.tutor_feedback,
                      r.reviewed_at, r.created_at
                 FROM public.internship_reports r
                 JOIN cur_place cp ON cp.id = r.placement_id
             ) r_row
         ), '[]'::json) AS reports_json,
         COALESCE((
           SELECT json_agg(ev_row ORDER BY ev_row.submitted_at DESC)
             FROM (
               SELECT ev.id, ev.evaluator_type, ev.final_score, ev.observations, ev.submitted_at
                 FROM public.internship_evaluations ev
                 JOIN cur_place cp ON cp.id = ev.placement_id
             ) ev_row
         ), '[]'::json) AS evaluations_json,
         COALESCE((
           SELECT json_agg(c_row ORDER BY c_row.available_slots DESC, c_row.business_name ASC)
             FROM (
               SELECT c.id, c.rif, c.business_name, c.sector, c.parish_zone, c.address,
                      c.contact_name, c.contact_email, c.contact_phone, c.available_slots
                 FROM public.internship_companies c
                WHERE c.is_active = true
             ) c_row
         ), '[]'::json) AS companies_json,
         COALESCE((
           SELECT json_agg(res_row ORDER BY res_row.display_order ASC, res_row.title ASC)
             FROM (
               SELECT res.id, res.slug, res.resource_kind, res.title, res.subtitle,
                      res.summary, res.body_markdown, res.mencion_code, res.file_url,
                      res.pdf_template_key, res.metadata_json, res.display_order,
                      res.is_official_institution
                 FROM public.internship_guide_resources res
                WHERE res.is_active = true
             ) res_row
         ), '[]'::json) AS resources_json,
         COALESCE((
           SELECT json_agg(ba_row ORDER BY ba_row.display_order ASC, ba_row.entity_name ASC)
             FROM (
               SELECT ba.id, ba.slug, ba.entity_name, ba.asset_category, ba.variant_label,
                      ba.file_url, ba.file_format, ba.recommended_placement,
                      ba.usage_dos, ba.usage_donts, ba.palette_json, ba.typography_notes,
                      ba.display_order
                 FROM public.internship_brand_assets ba
                WHERE ba.is_active = true
             ) ba_row
         ), '[]'::json) AS brand_assets_json,
         COALESCE((
           SELECT json_agg(p_row ORDER BY p_row.created_at DESC)
             FROM (
               SELECT p.id, p.existing_company_id, p.company_business_name, p.company_rif,
                      p.company_sector, p.company_parish_zone, p.company_address,
                      p.company_contact_name, p.company_contact_email, p.company_contact_phone,
                      p.department_name, p.company_tutor_name, p.company_tutor_role,
                      p.company_tutor_email, p.company_tutor_phone,
                      p.proposed_start_date, p.proposed_end_date, p.student_notes,
                      p.status, p.admin_feedback, p.created_at, p.updated_at
                 FROM public.internship_company_proposals p
                WHERE p.student_user_id = $1::uuid
             ) p_row
         ), '[]'::json) AS proposals_json,
         COALESCE((
           SELECT count(*)::integer
             FROM public.internship_ai_usage_logs ulog
            WHERE ulog.user_id = $1::uuid
              AND ulog.usage_date = (now() AT TIME ZONE 'America/Caracas')::date
              AND ulog.status = 'completed'
         ), 0) AS ai_used_today`,
      [profile.internalUserId]
    );

    const enr = snapshot?.enrollment_json ?? null;
    const gradeYear = enr ? Number(enr.grade_year) : (profile.currentGradeYear ?? null);
    const accessMode = resolveStudentInternshipAccessMode(gradeYear);

    const placeRow = snapshot?.placement_json ?? null;
    const placement: InternshipPlacementDetail | null = placeRow
      ? {
          id: placeRow.id,
          status: placeRow.status,
          startDate: placeRow.start_date,
          endDate: placeRow.end_date,
          aiMatchScore:
            placeRow.ai_match_score !== null &&
            placeRow.ai_match_score !== undefined
              ? Number(placeRow.ai_match_score)
              : null,
          companyTutorName: placeRow.company_tutor_name,
          companyTutorEmail: placeRow.company_tutor_email,
          academicTutorName:
            placeRow.academic_tutor_name?.trim() || "Tutor académico por asignar",
          academicTutorEmail: placeRow.academic_tutor_email,
          company: {
            id: placeRow.company_id,
            rif: placeRow.company_rif,
            businessName: placeRow.company_business_name,
            sector: placeRow.company_sector,
            parishZone: placeRow.company_parish_zone,
            address: placeRow.company_address,
          },
        }
      : null;

    const weeklyLogs: InternshipWeeklyLogItem[] = (snapshot?.logs_json ?? []).map(
      (l) => ({
        id: l.id,
        weekNumber: Number(l.week_number),
        hoursLogged: Number(l.hours_logged),
        activitiesSummary: l.activities_summary,
        tutorApproved: Boolean(l.tutor_approved),
        tutorComment: l.tutor_comment,
        createdAt: l.created_at,
        updatedAt: l.updated_at,
      })
    );

    const reports: InternshipReportItem[] = (snapshot?.reports_json ?? []).map(
      (r) => {
        const parsedReview = r.ai_normative_review
          ? internshipNormativeReviewSchema.safeParse(r.ai_normative_review)
          : null;
        return {
          id: r.id,
          versionNumber: Number(r.version_number),
          fileStorageKey: r.file_path_or_drive_id,
          academicStatus: r.academic_status,
          aiNormativeReview:
            parsedReview && parsedReview.success ? parsedReview.data : null,
          tutorFeedback: r.tutor_feedback ?? null,
          reviewedAt: r.reviewed_at ?? null,
          createdAt: r.created_at,
        };
      }
    );

    const evaluations: InternshipEvaluationItem[] = (
      snapshot?.evaluations_json ?? []
    ).map((ev) => ({
      id: ev.id,
      evaluatorType: ev.evaluator_type,
      finalScore: Number(ev.final_score),
      observations: ev.observations,
      submittedAt: ev.submitted_at,
    }));

    const companies: InternshipCompanyItem[] = (
      snapshot?.companies_json ?? []
    ).map((c) => ({
      id: c.id,
      rif: c.rif,
      businessName: c.business_name,
      sector: c.sector,
      parishZone: c.parish_zone,
      address: c.address,
      contactName: c.contact_name,
      contactEmail: c.contact_email,
      contactPhone: c.contact_phone,
      availableSlots: Number(c.available_slots ?? 0),
    }));

    const resources: InternshipGuideResourceItem[] = (
      snapshot?.resources_json ?? []
    ).map((res) => ({
      id: res.id,
      slug: res.slug,
      resourceKind: res.resource_kind,
      title: res.title,
      subtitle: res.subtitle,
      summary: res.summary,
      bodyMarkdown: res.body_markdown,
      mencionCode: res.mencion_code,
      fileUrl: res.file_url,
      pdfTemplateKey: res.pdf_template_key,
      metadata: res.metadata_json ?? {},
      displayOrder: Number(res.display_order ?? 10),
      isOfficialInstitution: Boolean(res.is_official_institution),
    }));

    const brandAssets: InternshipBrandAssetItem[] = (
      snapshot?.brand_assets_json ?? []
    ).map((ba) => ({
      id: ba.id,
      slug: ba.slug,
      entityName: ba.entity_name,
      assetCategory: ba.asset_category,
      variantLabel: ba.variant_label,
      fileUrl: ba.file_url,
      fileFormat: ba.file_format,
      recommendedPlacement: ba.recommended_placement,
      usageDos: parseStringArray(ba.usage_dos),
      usageDonts: parseStringArray(ba.usage_donts),
      palette: parsePaletteArray(ba.palette_json),
      typographyNotes: ba.typography_notes,
      displayOrder: Number(ba.display_order ?? 10),
    }));

    const companyProposals: InternshipCompanyProposalItem[] = (
      snapshot?.proposals_json ?? []
    ).map((p) => ({
      id: p.id,
      existingCompanyId: p.existing_company_id,
      companyBusinessName: p.company_business_name,
      companyRif: p.company_rif,
      companySector: p.company_sector,
      companyParishZone: p.company_parish_zone,
      companyAddress: p.company_address,
      companyContactName: p.company_contact_name,
      companyContactEmail: p.company_contact_email,
      companyContactPhone: p.company_contact_phone,
      departmentName: p.department_name,
      companyTutorName: p.company_tutor_name,
      companyTutorRole: p.company_tutor_role,
      companyTutorEmail: p.company_tutor_email,
      companyTutorPhone: p.company_tutor_phone,
      proposedStartDate: p.proposed_start_date,
      proposedEndDate: p.proposed_end_date,
      studentNotes: p.student_notes,
      status: p.status,
      adminFeedback: p.admin_feedback,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    }));

    const usedToday = Number(snapshot?.ai_used_today ?? 0);

    return {
      accessMode,
      student: {
        internalUserId: profile.internalUserId,
        fullName,
        cedulaDisplay,
        institutionalEmail: profile.institutionalEmail,
        gradeYear,
        sectionLetter: enr?.section_letter ?? null,
        mencionCode: enr?.mencion_code ?? null,
        mencionName: enr?.mencion_name ?? null,
        mencionSpecialty: enr?.mencion_specialty ?? null,
        schoolYearName: enr?.school_year_name ?? null,
      },
      placement,
      companyProposals,
      hours: computeInternshipHoursSummary(weeklyLogs),
      weeklyLogs,
      reports,
      evaluations,
      companies,
      resources,
      brandAssets,
      aiQuotaRemaining: Math.max(0, 10 - usedToday),
    };
  });
}
