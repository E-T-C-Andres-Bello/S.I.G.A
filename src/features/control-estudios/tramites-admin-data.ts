import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import { assertAuthorizedRole } from "@/lib/auth/rbac";
import {
  isNeonDatabaseConfigured,
  querySingleRow,
  withUserDb,
} from "@/lib/db/neon";
import type {
  StudentRequestStatus,
  StudentRequestType,
} from "@/lib/validators/student-portal";
import {
  getDefaultInstitutionPaymentSettings,
  getDefaultTramiteFeeConfigs,
  type InstitutionPaymentSettings,
  type StudentRequestPaymentInfo,
  type TramiteFeeConfigItem,
  type TramitePaymentMethod,
  type TramitePaymentStatus,
} from "@/lib/validators/tramites-aranceles";

export interface AdminStudentRequestRow {
  id: string;
  requestType: StudentRequestType;
  reason: string | null;
  status: StudentRequestStatus;
  resolutionNote: string | null;
  slaEnteredAt: string;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  officialDocumentId: string | null;
  officialDocumentCode: string | null;
  officialDocumentStatus: "valid" | "revoked" | null;
  student: {
    id: string;
    fullName: string;
    cedula: string;
    institutionalEmail: string | null;
    recoveryEmail: string | null;
    accessTier: "provisional_cedula" | "verified_workspace" | "suspended";
  };
  enrollment: {
    gradeYear: number | null;
    sectionLetter: string | null;
    mencionName: string | null;
    schoolYearName: string | null;
    enrollmentStatus: string | null;
  };
  resolverName: string | null;
  payment: StudentRequestPaymentInfo;
}

export interface AdminOfficialDocumentRow {
  id: string;
  verificationCode: string;
  documentHash: string;
  documentType: string;
  status: "valid" | "revoked";
  issuedAt: string;
  revokedAt: string | null;
  revocationReason: string | null;
  payloadSnapshot: Record<string, unknown>;
  issuedByName: string;
  revokedByName: string | null;
  student: {
    id: string;
    fullName: string;
    cedula: string;
    institutionalEmail: string | null;
    gradeYear: number | null;
    sectionLetter: string | null;
    mencionName: string | null;
    schoolYearName: string | null;
  };
}

export interface AdminStudentDirectoryItem {
  id: string;
  fullName: string;
  cedula: string;
  institutionalEmail: string | null;
  accessTier: string;
  gradeYear: number | null;
  sectionLetter: string | null;
  mencionName: string | null;
  schoolYearName: string | null;
  enrollmentStatus: string | null;
}

export interface AdminTramitesSlaSummary {
  totalRequests: number;
  pendingCount: number;
  inReviewCount: number;
  overdue48hCount: number;
  approvedCount: number;
  deliveredCount: number;
  rejectedCount: number;
  avgResolutionHours: number | null;
  validDocumentsCount: number;
  revokedDocumentsCount: number;
}

export interface ControlEstudiosTramitesData {
  schoolYearName: string | null;
  sla: AdminTramitesSlaSummary;
  requests: AdminStudentRequestRow[];
  documents: AdminOfficialDocumentRow[];
  studentsDirectory: AdminStudentDirectoryItem[];
  feeConfigs: TramiteFeeConfigItem[];
  paymentSettings: InstitutionPaymentSettings;
}

export interface ControlEstudiosOverviewData {
  schoolYearName: string | null;
  activeStudentsCount: number;
  totalSectionsCount: number;
  pendingRequestsCount: number;
  inReviewRequestsCount: number;
  overdue48hCount: number;
  validDocumentsCount: number;
  avgResolutionHours: number | null;
  urgentRequests: AdminStudentRequestRow[];
}

interface RawRequestDbRow {
  id: string;
  request_type: StudentRequestType;
  reason: string | null;
  status: StudentRequestStatus;
  resolution_note: string | null;
  sla_entered_at: string;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
  official_document_id: string | null;
  official_document_code: string | null;
  official_document_status: "valid" | "revoked" | null;
  student_id: string;
  student_first_name: string;
  student_last_name: string;
  student_cedula: string;
  student_institutional_email: string | null;
  student_recovery_email: string | null;
  student_access_tier: "provisional_cedula" | "verified_workspace" | "suspended";
  grade_year: number | null;
  section_letter: string | null;
  mencion_name: string | null;
  school_year_name: string | null;
  enrollment_status: string | null;
  resolver_name: string | null;
  fee_amount_bs: number | string | null;
  payment_method: TramitePaymentMethod | null;
  payment_status: TramitePaymentStatus | null;
  payment_bank: string | null;
  payment_reference: string | null;
  payment_date: string | null;
  has_payment_receipt: boolean | null;
  payment_note: string | null;
  payment_verified_by_name: string | null;
  payment_verified_at: string | null;
}

interface RawFeeConfigDbRow {
  request_type: StudentRequestType;
  amount_bs: number | string;
  is_active: boolean;
  notes: string | null;
  updated_at: string | null;
  updated_by_name: string | null;
}

interface RawPaymentSettingsDbRow {
  pago_movil_bank: string | null;
  pago_movil_phone: string | null;
  pago_movil_rif_or_ci: string | null;
  account_holder_name: string | null;
  transfer_account_number: string | null;
  cashier_instructions: string | null;
  allow_exoneration_request: boolean;
  updated_at: string | null;
  updated_by_name: string | null;
}

interface RawDocumentDbRow {
  id: string;
  verification_code: string;
  document_hash: string;
  document_type: string;
  status: "valid" | "revoked";
  issued_at: string;
  revoked_at: string | null;
  revocation_reason: string | null;
  payload_snapshot: Record<string, unknown> | null;
  issued_by_name: string;
  revoked_by_name: string | null;
  student_id: string;
  student_first_name: string;
  student_last_name: string;
  student_cedula: string;
  student_institutional_email: string | null;
  grade_year: number | null;
  section_letter: string | null;
  mencion_name: string | null;
  school_year_name: string | null;
}

interface RawStudentDirRow {
  id: string;
  first_name: string;
  last_name: string;
  cedula: string;
  institutional_email: string | null;
  access_tier: string;
  grade_year: number | null;
  section_letter: string | null;
  mencion_name: string | null;
  school_year_name: string | null;
  enrollment_status: string | null;
}

function mapRawRequestRow(r: RawRequestDbRow): AdminStudentRequestRow {
  return {
    id: r.id,
    requestType: r.request_type,
    reason: r.reason,
    status: r.status,
    resolutionNote: r.resolution_note,
    slaEnteredAt: r.sla_entered_at,
    resolvedAt: r.resolved_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    officialDocumentId: r.official_document_id,
    officialDocumentCode: r.official_document_code,
    officialDocumentStatus: r.official_document_status,
    student: {
      id: r.student_id,
      fullName: `${r.student_first_name} ${r.student_last_name}`.trim(),
      cedula: r.student_cedula,
      institutionalEmail: r.student_institutional_email,
      recoveryEmail: r.student_recovery_email,
      accessTier: r.student_access_tier,
    },
    enrollment: {
      gradeYear: r.grade_year,
      sectionLetter: r.section_letter,
      mencionName: r.mencion_name,
      schoolYearName: r.school_year_name,
      enrollmentStatus: r.enrollment_status,
    },
    resolverName: r.resolver_name,
    payment: {
      feeAmountBs: Number(r.fee_amount_bs ?? 0),
      method: r.payment_method ?? "exempt",
      status: r.payment_status ?? "not_required",
      bank: r.payment_bank ?? null,
      reference: r.payment_reference ?? null,
      date: r.payment_date ?? null,
      hasReceipt: Boolean(r.has_payment_receipt),
      note: r.payment_note ?? null,
      verifiedByName: r.payment_verified_by_name ?? null,
      verifiedAt: r.payment_verified_at ?? null,
    },
  };
}

const ADMIN_REQUESTS_BASE_SQL = `
  SELECT sr.id,
         sr.request_type,
         sr.reason,
         sr.status,
         sr.resolution_note,
         sr.sla_entered_at::text AS sla_entered_at,
         sr.resolved_at::text AS resolved_at,
         sr.created_at::text AS created_at,
         sr.updated_at::text AS updated_at,
         sr.official_document_id,
         od.verification_code AS official_document_code,
         od.status AS official_document_status,
         u.id AS student_id,
         u.first_name AS student_first_name,
         u.last_name AS student_last_name,
         u.cedula AS student_cedula,
         u.institutional_email AS student_institutional_email,
         NULL::text AS student_recovery_email,
         u.access_tier AS student_access_tier,
         enr.grade_year,
         enr.section_letter,
         enr.mencion_name,
         enr.school_year_name,
         enr.enrollment_status,
         CASE
           WHEN res_u.id IS NOT NULL THEN trim(res_u.first_name || ' ' || res_u.last_name)
           ELSE NULL
         END AS resolver_name,
         sr.fee_amount_bs,
         sr.payment_method,
         sr.payment_status,
         sr.payment_bank,
         sr.payment_reference,
         sr.payment_date::text AS payment_date,
         (sr.payment_receipt_key IS NOT NULL) AS has_payment_receipt,
         sr.payment_note,
         CASE
           WHEN pay_u.id IS NOT NULL THEN trim(pay_u.first_name || ' ' || pay_u.last_name)
           ELSE NULL
         END AS payment_verified_by_name,
         sr.payment_verified_at::text AS payment_verified_at
    FROM public.student_requests sr
    JOIN public.users u ON u.id = sr.student_user_id AND u.deleted_at IS NULL
    LEFT JOIN public.official_documents od ON od.id = sr.official_document_id
    LEFT JOIN public.users res_u ON res_u.id = sr.resolved_by
    LEFT JOIN public.users pay_u ON pay_u.id = sr.payment_verified_by
    LEFT JOIN LATERAL (
      SELECT e.grade_year,
             e.enrollment_status,
             s.section_letter,
             m.name AS mencion_name,
             sy.name AS school_year_name
        FROM public.enrollments e
        JOIN public.school_years sy ON sy.id = e.school_year_id
        LEFT JOIN public.sections s ON s.id = e.section_id
        LEFT JOIN public.menciones m ON m.id = e.mencion_id
       WHERE (sr.enrollment_id IS NOT NULL AND e.id = sr.enrollment_id)
          OR (sr.enrollment_id IS NULL AND e.student_user_id = sr.student_user_id AND e.deleted_at IS NULL)
       ORDER BY sy.is_current DESC, e.created_at DESC
       LIMIT 1
    ) enr ON true
`;

function computeSlaSummary(
  requests: AdminStudentRequestRow[],
  documents: AdminOfficialDocumentRow[]
): AdminTramitesSlaSummary {
  const nowMs = Date.now();
  let pendingCount = 0;
  let inReviewCount = 0;
  let overdue48hCount = 0;
  let approvedCount = 0;
  let deliveredCount = 0;
  let rejectedCount = 0;
  const resolutionHours: number[] = [];

  for (const req of requests) {
    if (req.status === "pending") pendingCount += 1;
    else if (req.status === "in_review") inReviewCount += 1;
    else if (req.status === "approved") approvedCount += 1;
    else if (req.status === "delivered") deliveredCount += 1;
    else if (req.status === "rejected") rejectedCount += 1;

    if (req.status === "pending" || req.status === "in_review") {
      const enteredMs = Date.parse(req.slaEnteredAt);
      if (Number.isFinite(enteredMs) && (nowMs - enteredMs) / 3_600_000 >= 48) {
        overdue48hCount += 1;
      }
    }

    if (req.resolvedAt) {
      const enteredMs = Date.parse(req.slaEnteredAt);
      const resolvedMs = Date.parse(req.resolvedAt);
      if (
        Number.isFinite(enteredMs) &&
        Number.isFinite(resolvedMs) &&
        resolvedMs >= enteredMs
      ) {
        resolutionHours.push((resolvedMs - enteredMs) / 3_600_000);
      }
    }
  }

  const avgResolutionHours =
    resolutionHours.length > 0
      ? Math.round(
          (resolutionHours.reduce((acc, v) => acc + v, 0) /
            resolutionHours.length) *
            10
        ) / 10
      : null;

  let validDocumentsCount = 0;
  let revokedDocumentsCount = 0;
  for (const doc of documents) {
    if (doc.status === "valid") validDocumentsCount += 1;
    else revokedDocumentsCount += 1;
  }

  return {
    totalRequests: requests.length,
    pendingCount,
    inReviewCount,
    overdue48hCount,
    approvedCount,
    deliveredCount,
    rejectedCount,
    avgResolutionHours,
    validDocumentsCount,
    revokedDocumentsCount,
  };
}

/**
 * Carga la vista operativa completa de `/control-estudios/tramites`
 * bajo RLS del actor autenticado (`control_estudios` o `direccion`).
 */
export async function getControlEstudiosTramitesData(
  profile: DashboardUserProfile
): Promise<ControlEstudiosTramitesData> {
  const auth = assertAuthorizedRole(
    profile,
    ["control_estudios", "direccion", "subdirector_academico"],
    { requireVerifiedWorkspace: true }
  );
  if (!auth.ok || !isNeonDatabaseConfigured()) {
    return {
      schoolYearName: null,
      sla: {
        totalRequests: 0,
        pendingCount: 0,
        inReviewCount: 0,
        overdue48hCount: 0,
        approvedCount: 0,
        deliveredCount: 0,
        rejectedCount: 0,
        avgResolutionHours: null,
        validDocumentsCount: 0,
        revokedDocumentsCount: 0,
      },
      requests: [],
      documents: [],
      studentsDirectory: [],
      feeConfigs: getDefaultTramiteFeeConfigs(),
      paymentSettings: getDefaultInstitutionPaymentSettings(),
    };
  }

  return withUserDb(
    { authUserId: profile.authUserId, email: profile.authEmail },
    async (client) => {
      const combined = await querySingleRow<{
        school_year_name: string | null;
        requests_json: RawRequestDbRow[] | null;
        documents_json: RawDocumentDbRow[] | null;
        students_json: RawStudentDirRow[] | null;
        fees_json: RawFeeConfigDbRow[] | null;
        payment_settings_json: RawPaymentSettingsDbRow | null;
      }>(
        client,
        `SELECT
           (
             SELECT name
               FROM public.school_years
              ORDER BY is_current DESC, start_date DESC
              LIMIT 1
           ) AS school_year_name,
           COALESCE(
             (
               SELECT json_agg(req_row)
                 FROM (
                   ${ADMIN_REQUESTS_BASE_SQL}
                   ORDER BY
                     CASE sr.status
                       WHEN 'pending' THEN 0
                       WHEN 'in_review' THEN 1
                       WHEN 'approved' THEN 2
                       WHEN 'delivered' THEN 3
                       ELSE 4
                     END ASC,
                     sr.sla_entered_at ASC
                   LIMIT 250
                 ) req_row
             ),
             '[]'::json
           ) AS requests_json,
           COALESCE(
             (
               SELECT json_agg(doc_row)
                 FROM (
                   SELECT od.id,
                          od.verification_code,
                          od.document_hash,
                          od.document_type,
                          od.status,
                          od.issued_at::text AS issued_at,
                          od.revoked_at::text AS revoked_at,
                          od.revocation_reason,
                          od.payload_snapshot,
                          trim(issuer.first_name || ' ' || issuer.last_name) AS issued_by_name,
                          CASE
                            WHEN revoker.id IS NOT NULL THEN trim(revoker.first_name || ' ' || revoker.last_name)
                            ELSE NULL
                          END AS revoked_by_name,
                          u.id AS student_id,
                          u.first_name AS student_first_name,
                          u.last_name AS student_last_name,
                          u.cedula AS student_cedula,
                          u.institutional_email AS student_institutional_email,
                          enr.grade_year,
                          enr.section_letter,
                          enr.mencion_name,
                          enr.school_year_name
                     FROM public.official_documents od
                     JOIN public.users u ON u.id = od.student_user_id
                     JOIN public.users issuer ON issuer.id = od.issued_by
                     LEFT JOIN public.users revoker ON revoker.id = od.revoked_by
                     LEFT JOIN LATERAL (
                       SELECT e.grade_year,
                              s.section_letter,
                              m.name AS mencion_name,
                              sy.name AS school_year_name
                         FROM public.enrollments e
                         JOIN public.school_years sy ON sy.id = e.school_year_id
                         LEFT JOIN public.sections s ON s.id = e.section_id
                         LEFT JOIN public.menciones m ON m.id = e.mencion_id
                        WHERE e.student_user_id = od.student_user_id
                          AND e.deleted_at IS NULL
                        ORDER BY sy.is_current DESC, e.created_at DESC
                        LIMIT 1
                     ) enr ON true
                    ORDER BY od.issued_at DESC
                    LIMIT 250
                 ) doc_row
             ),
             '[]'::json
           ) AS documents_json,
           COALESCE(
             (
               SELECT json_agg(stu_row)
                 FROM (
                   SELECT u.id,
                          u.first_name,
                          u.last_name,
                          u.cedula,
                          u.institutional_email,
                          u.access_tier,
                          enr.grade_year,
                          enr.section_letter,
                          enr.mencion_name,
                          enr.school_year_name,
                          enr.enrollment_status
                     FROM public.users u
                     LEFT JOIN LATERAL (
                       SELECT e.grade_year,
                              e.enrollment_status,
                              s.section_letter,
                              m.name AS mencion_name,
                              sy.name AS school_year_name
                         FROM public.enrollments e
                         JOIN public.school_years sy ON sy.id = e.school_year_id
                         LEFT JOIN public.sections s ON s.id = e.section_id
                         LEFT JOIN public.menciones m ON m.id = e.mencion_id
                        WHERE e.student_user_id = u.id
                          AND e.deleted_at IS NULL
                        ORDER BY sy.is_current DESC, e.created_at DESC
                        LIMIT 1
                     ) enr ON true
                    WHERE u.deleted_at IS NULL
                      AND u.is_active = true
                      AND EXISTS (
                        SELECT 1
                          FROM public.user_roles ur
                          JOIN public.roles r ON r.id = ur.role_id
                         WHERE ur.user_id = u.id
                           AND ur.is_active = true
                           AND r.code = 'estudiante'
                      )
                    ORDER BY u.last_name ASC, u.first_name ASC
                    LIMIT 400
                 ) stu_row
             ),
             '[]'::json
           ) AS students_json,
           COALESCE(
             (
               SELECT json_agg(fee_row)
                 FROM (
                   SELECT tfc.request_type,
                          tfc.amount_bs,
                          tfc.is_active,
                          tfc.notes,
                          tfc.updated_at::text AS updated_at,
                          CASE
                            WHEN upd.id IS NOT NULL THEN trim(upd.first_name || ' ' || upd.last_name)
                            ELSE NULL
                          END AS updated_by_name
                     FROM public.tramite_fee_configs tfc
                     LEFT JOIN public.users upd ON upd.id = tfc.updated_by
                 ) fee_row
             ),
             '[]'::json
           ) AS fees_json,
           (
             SELECT row_to_json(ps_row)
               FROM (
                 SELECT ips.pago_movil_bank,
                        ips.pago_movil_phone,
                        ips.pago_movil_rif_or_ci,
                        ips.account_holder_name,
                        ips.transfer_account_number,
                        ips.cashier_instructions,
                        ips.allow_exoneration_request,
                        ips.updated_at::text AS updated_at,
                        CASE
                          WHEN upd.id IS NOT NULL THEN trim(upd.first_name || ' ' || upd.last_name)
                          ELSE NULL
                        END AS updated_by_name
                   FROM public.institution_payment_settings ips
                   LEFT JOIN public.users upd ON upd.id = ips.updated_by
                  WHERE ips.id = 1
                  LIMIT 1
               ) ps_row
           ) AS payment_settings_json`
      );

      const rawRequests = combined?.requests_json ?? [];
      const rawDocuments = combined?.documents_json ?? [];
      const rawStudents = combined?.students_json ?? [];
      const rawFees = combined?.fees_json ?? [];
      const rawPaymentSettings = combined?.payment_settings_json ?? null;
      const schoolYearRow = combined?.school_year_name
        ? { name: combined.school_year_name }
        : null;

      const requests = rawRequests.map(mapRawRequestRow);
      const documents: AdminOfficialDocumentRow[] = rawDocuments.map((d) => ({
        id: d.id,
        verificationCode: d.verification_code,
        documentHash: d.document_hash,
        documentType: d.document_type,
        status: d.status,
        issuedAt: d.issued_at,
        revokedAt: d.revoked_at,
        revocationReason: d.revocation_reason,
        payloadSnapshot:
          d.payload_snapshot && typeof d.payload_snapshot === "object"
            ? d.payload_snapshot
            : {},
        issuedByName: d.issued_by_name,
        revokedByName: d.revoked_by_name,
        student: {
          id: d.student_id,
          fullName: `${d.student_first_name} ${d.student_last_name}`.trim(),
          cedula: d.student_cedula,
          institutionalEmail: d.student_institutional_email,
          gradeYear: d.grade_year,
          sectionLetter: d.section_letter,
          mencionName: d.mencion_name,
          schoolYearName: d.school_year_name,
        },
      }));

      const studentsDirectory: AdminStudentDirectoryItem[] = rawStudents.map(
        (s) => ({
          id: s.id,
          fullName: `${s.first_name} ${s.last_name}`.trim(),
          cedula: s.cedula,
          institutionalEmail: s.institutional_email,
          accessTier: s.access_tier,
          gradeYear: s.grade_year,
          sectionLetter: s.section_letter,
          mencionName: s.mencion_name,
          schoolYearName: s.school_year_name,
          enrollmentStatus: s.enrollment_status,
        })
      );

      const defaultFees = getDefaultTramiteFeeConfigs();
      const feeMap = new Map<StudentRequestType, TramiteFeeConfigItem>();
      for (const item of defaultFees) {
        feeMap.set(item.requestType, item);
      }
      for (const row of rawFees) {
        feeMap.set(row.request_type, {
          requestType: row.request_type,
          amountBs: Number(row.amount_bs ?? 0),
          isActive: Boolean(row.is_active),
          notes: row.notes ?? null,
          updatedAt: row.updated_at ?? null,
          updatedByName: row.updated_by_name ?? null,
        });
      }
      const feeConfigs = defaultFees.map((d) => feeMap.get(d.requestType) ?? d);

      const defaultPs = getDefaultInstitutionPaymentSettings();
      const paymentSettings: InstitutionPaymentSettings = rawPaymentSettings
        ? {
            pagoMovilBank: rawPaymentSettings.pago_movil_bank ?? null,
            pagoMovilPhone: rawPaymentSettings.pago_movil_phone ?? null,
            pagoMovilRifOrCi: rawPaymentSettings.pago_movil_rif_or_ci ?? null,
            accountHolderName: rawPaymentSettings.account_holder_name ?? null,
            transferAccountNumber:
              rawPaymentSettings.transfer_account_number ?? null,
            cashierInstructions:
              rawPaymentSettings.cashier_instructions ?? null,
            allowExonerationRequest: Boolean(
              rawPaymentSettings.allow_exoneration_request
            ),
            updatedAt: rawPaymentSettings.updated_at ?? null,
            updatedByName: rawPaymentSettings.updated_by_name ?? null,
          }
        : defaultPs;

      return {
        schoolYearName: schoolYearRow?.name ?? null,
        sla: computeSlaSummary(requests, documents),
        requests,
        documents,
        studentsDirectory,
        feeConfigs,
        paymentSettings,
      };
    }
  );
}

/**
 * Carga métricas reales para el tablero resumen `/control-estudios`.
 */
export async function getControlEstudiosOverviewData(
  profile: DashboardUserProfile
): Promise<ControlEstudiosOverviewData> {
  const auth = assertAuthorizedRole(
    profile,
    ["control_estudios", "direccion", "subdirector_academico"],
    { requireVerifiedWorkspace: true }
  );
  if (!auth.ok || !isNeonDatabaseConfigured()) {
    return {
      schoolYearName: null,
      activeStudentsCount: 0,
      totalSectionsCount: 0,
      pendingRequestsCount: 0,
      inReviewRequestsCount: 0,
      overdue48hCount: 0,
      validDocumentsCount: 0,
      avgResolutionHours: null,
      urgentRequests: [],
    };
  }

  return withUserDb(
    { authUserId: profile.authUserId, email: profile.authEmail },
    async (client) => {
      const statsRow = await querySingleRow<{
        school_year_name: string | null;
        active_students: number;
        total_sections: number;
        pending_requests: number;
        in_review_requests: number;
        overdue_48h: number;
        valid_documents: number;
        avg_resolution_hours: number | null;
        urgent_requests_json: RawRequestDbRow[] | null;
      }>(
        client,
        `WITH active_sy AS (
           SELECT id, name
             FROM public.school_years
            ORDER BY is_current DESC, start_date DESC
            LIMIT 1
         ),
         req_stats AS (
           SELECT
             COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_requests,
             COUNT(*) FILTER (WHERE status = 'in_review')::int AS in_review_requests,
             COUNT(*) FILTER (
               WHERE status IN ('pending', 'in_review')
                 AND sla_entered_at <= now() - interval '48 hours'
             )::int AS overdue_48h,
             ROUND(
               AVG(EXTRACT(EPOCH FROM (resolved_at - sla_entered_at)) / 3600.0)
               FILTER (WHERE resolved_at IS NOT NULL AND resolved_at >= sla_entered_at)::numeric,
               1
             )::float8 AS avg_resolution_hours
           FROM public.student_requests
         )
         SELECT
           (SELECT name FROM active_sy) AS school_year_name,
           (
             SELECT COUNT(*)::int
               FROM public.enrollments e
              WHERE e.deleted_at IS NULL
                AND e.enrollment_status = 'active'
                AND ((SELECT id FROM active_sy) IS NULL OR e.school_year_id = (SELECT id FROM active_sy))
           ) AS active_students,
           (
             SELECT COUNT(*)::int
               FROM public.sections s
              WHERE s.deleted_at IS NULL
                AND ((SELECT id FROM active_sy) IS NULL OR s.school_year_id = (SELECT id FROM active_sy))
           ) AS total_sections,
           rs.pending_requests,
           rs.in_review_requests,
           rs.overdue_48h,
           (
             SELECT COUNT(*)::int
               FROM public.official_documents od
              WHERE od.status = 'valid'
           ) AS valid_documents,
           rs.avg_resolution_hours,
           COALESCE(
             (
               SELECT json_agg(urg_row)
                 FROM (
                   ${ADMIN_REQUESTS_BASE_SQL}
                   WHERE sr.status IN ('pending', 'in_review')
                   ORDER BY sr.sla_entered_at ASC
                   LIMIT 6
                 ) urg_row
             ),
             '[]'::json
           ) AS urgent_requests_json
         FROM req_stats rs`
      );

      const urgentRaw = statsRow?.urgent_requests_json ?? [];

      return {
        schoolYearName: statsRow?.school_year_name ?? null,
        activeStudentsCount: Number(statsRow?.active_students ?? 0),
        totalSectionsCount: Number(statsRow?.total_sections ?? 0),
        pendingRequestsCount: Number(statsRow?.pending_requests ?? 0),
        inReviewRequestsCount: Number(statsRow?.in_review_requests ?? 0),
        overdue48hCount: Number(statsRow?.overdue_48h ?? 0),
        validDocumentsCount: Number(statsRow?.valid_documents ?? 0),
        avgResolutionHours:
          statsRow?.avg_resolution_hours !== null &&
          statsRow?.avg_resolution_hours !== undefined
            ? Number(statsRow.avg_resolution_hours)
            : null,
        urgentRequests: urgentRaw.map(mapRawRequestRow),
      };
    }
  );
}
