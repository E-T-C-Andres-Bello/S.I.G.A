import { getServerAuthSession } from "@/lib/auth/server";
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
  type TramiteFeeConfigItem,
  type TramitePaymentMethod,
  type TramitePaymentStatus,
} from "@/lib/validators/tramites-aranceles";

export interface StudentRequestItem {
  id: string;
  requestType: StudentRequestType;
  reason: string | null;
  resolutionNote: string | null;
  status: StudentRequestStatus;
  slaEnteredAt: string;
  resolvedAt: string | null;
  officialDocumentId: string | null;
  createdAt: string;
  updatedAt: string;
  feeAmountBs: number;
  paymentMethod: TramitePaymentMethod;
  paymentStatus: TramitePaymentStatus;
  paymentBank: string | null;
  paymentReference: string | null;
  paymentDate: string | null;
  hasPaymentReceipt: boolean;
  paymentNote: string | null;
}

export interface StudentOfficialDocumentItem {
  id: string;
  verificationCode: string;
  documentHash?: string;
  documentType: string;
  status: "valid" | "revoked";
  issuedAt: string;
  revokedAt: string | null;
  revocationReason?: string | null;
  payloadSnapshot: Record<string, unknown>;
}

export interface StudentTramitesEnrollmentSummary {
  id: string;
  gradeYear: number;
  sectionLetter: string | null;
  mencionName: string | null;
  schoolYearName: string | null;
  enrollmentStatus: string;
}

export interface StudentTramitesData {
  enrollment: StudentTramitesEnrollmentSummary | null;
  requests: StudentRequestItem[];
  officialDocuments: StudentOfficialDocumentItem[];
  feeConfigs: TramiteFeeConfigItem[];
  paymentSettings: InstitutionPaymentSettings;
}

interface EnrollmentJoinRow {
  id: string;
  grade_year: number;
  enrollment_status: string;
  section_letter: string | null;
  mencion_name: string | null;
  school_year_name: string | null;
}

interface RequestRow {
  id: string;
  request_type: StudentRequestType;
  reason: string | null;
  resolution_note: string | null;
  status: StudentRequestStatus;
  sla_entered_at: string;
  resolved_at: string | null;
  official_document_id: string | null;
  created_at: string;
  updated_at: string;
  fee_amount_bs: number | string | null;
  payment_method: TramitePaymentMethod | null;
  payment_status: TramitePaymentStatus | null;
  payment_bank: string | null;
  payment_reference: string | null;
  payment_date: string | null;
  has_payment_receipt: boolean | null;
  payment_note: string | null;
}

interface OfficialDocRow {
  id: string;
  verification_code: string;
  document_hash: string;
  document_type: string;
  status: "valid" | "revoked";
  issued_at: string;
  revoked_at: string | null;
  revocation_reason: string | null;
  payload_snapshot: Record<string, unknown> | null;
}

interface FeeConfigRow {
  request_type: StudentRequestType;
  amount_bs: number | string;
  is_active: boolean;
  notes: string | null;
  updated_at: string | null;
}

interface PaymentSettingsRow {
  pago_movil_bank: string | null;
  pago_movil_phone: string | null;
  pago_movil_rif_or_ci: string | null;
  account_holder_name: string | null;
  transfer_account_number: string | null;
  cashier_instructions: string | null;
  allow_exoneration_request: boolean;
  updated_at: string | null;
}

function mergeFeeConfigs(rows: FeeConfigRow[] | null): TramiteFeeConfigItem[] {
  const defaults = getDefaultTramiteFeeConfigs();
  if (!rows || rows.length === 0) return defaults;
  const byType = new Map<StudentRequestType, TramiteFeeConfigItem>();
  for (const item of defaults) {
    byType.set(item.requestType, item);
  }
  for (const row of rows) {
    byType.set(row.request_type, {
      requestType: row.request_type,
      amountBs: Number(row.amount_bs ?? 0),
      isActive: Boolean(row.is_active),
      notes: row.notes ?? null,
      updatedAt: row.updated_at ?? null,
    });
  }
  return defaults.map((d) => byType.get(d.requestType) ?? d);
}

/**
 * Carga las solicitudes estudiantiles, los documentos oficiales emitidos,
 * las tarifas vigentes de aranceles y los datos de pago institucionales bajo RLS.
 */
export async function getStudentTramitesData(
  internalUserId: string
): Promise<StudentTramitesData> {
  const fallback: StudentTramitesData = {
    enrollment: null,
    requests: [],
    officialDocuments: [],
    feeConfigs: getDefaultTramiteFeeConfigs(),
    paymentSettings: getDefaultInstitutionPaymentSettings(),
  };

  if (!isNeonDatabaseConfigured()) {
    return fallback;
  }

  const session = await getServerAuthSession();
  if (!session) {
    return fallback;
  }

  return withUserDb(
    { authUserId: session.authUserId, email: session.email },
    async (client) => {
      const combined = await querySingleRow<{
        enrollment_json: EnrollmentJoinRow | null;
        requests_json: RequestRow[] | null;
        documents_json: OfficialDocRow[] | null;
        fees_json: FeeConfigRow[] | null;
        payment_settings_json: PaymentSettingsRow | null;
      }>(
        client,
        `SELECT
           (
             SELECT row_to_json(enr_row)
               FROM (
                 SELECT e.id,
                        e.grade_year,
                        e.enrollment_status,
                        s.section_letter,
                        m.name AS mencion_name,
                        sy.name AS school_year_name
                   FROM public.enrollments e
                   JOIN public.school_years sy ON sy.id = e.school_year_id AND sy.is_current = true
                   LEFT JOIN public.sections s ON s.id = e.section_id
                   LEFT JOIN public.menciones m ON m.id = e.mencion_id
                  WHERE e.student_user_id = $1::uuid
                    AND e.deleted_at IS NULL
                  ORDER BY e.created_at DESC
                  LIMIT 1
               ) enr_row
           ) AS enrollment_json,
           COALESCE(
             (
               SELECT json_agg(req_row ORDER BY req_row.created_at DESC)
                 FROM (
                   SELECT id,
                          request_type,
                          reason,
                          resolution_note,
                          status,
                          sla_entered_at,
                          resolved_at,
                          official_document_id,
                          created_at,
                          updated_at,
                          fee_amount_bs,
                          payment_method,
                          payment_status,
                          payment_bank,
                          payment_reference,
                          payment_date::text AS payment_date,
                          (payment_receipt_key IS NOT NULL) AS has_payment_receipt,
                          payment_note
                     FROM public.student_requests
                    WHERE student_user_id = $1::uuid
                    ORDER BY created_at DESC
                    LIMIT 100
                 ) req_row
             ),
             '[]'::json
           ) AS requests_json,
           COALESCE(
             (
               SELECT json_agg(doc_row ORDER BY doc_row.issued_at DESC)
                 FROM (
                   SELECT id, verification_code, document_hash, document_type, status, issued_at, revoked_at, revocation_reason, payload_snapshot
                     FROM public.official_documents
                    WHERE student_user_id = $1::uuid
                    ORDER BY issued_at DESC
                    LIMIT 100
                 ) doc_row
             ),
             '[]'::json
           ) AS documents_json,
           COALESCE(
             (
               SELECT json_agg(fee_row)
                 FROM (
                   SELECT request_type, amount_bs, is_active, notes, updated_at
                     FROM public.tramite_fee_configs
                 ) fee_row
             ),
             '[]'::json
           ) AS fees_json,
           (
             SELECT row_to_json(ps_row)
               FROM (
                 SELECT pago_movil_bank,
                        pago_movil_phone,
                        pago_movil_rif_or_ci,
                        account_holder_name,
                        transfer_account_number,
                        cashier_instructions,
                        allow_exoneration_request,
                        updated_at
                   FROM public.institution_payment_settings
                  WHERE id = 1
                  LIMIT 1
               ) ps_row
           ) AS payment_settings_json`,
        [internalUserId]
      );

      const e = combined?.enrollment_json ?? null;
      const requestRows = combined?.requests_json ?? [];
      const documentRows = combined?.documents_json ?? [];
      const ps = combined?.payment_settings_json ?? null;
      const defaultPs = getDefaultInstitutionPaymentSettings();

      return {
        enrollment: e
          ? {
              id: e.id,
              gradeYear: e.grade_year,
              enrollmentStatus: e.enrollment_status,
              sectionLetter: e.section_letter,
              mencionName: e.mencion_name,
              schoolYearName: e.school_year_name,
            }
          : null,
        requests: requestRows.map((r) => ({
          id: r.id,
          requestType: r.request_type,
          reason: r.reason,
          resolutionNote: r.resolution_note ?? null,
          status: r.status,
          slaEnteredAt: r.sla_entered_at,
          resolvedAt: r.resolved_at,
          officialDocumentId: r.official_document_id,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
          feeAmountBs: Number(r.fee_amount_bs ?? 0),
          paymentMethod: r.payment_method ?? "exempt",
          paymentStatus: r.payment_status ?? "not_required",
          paymentBank: r.payment_bank ?? null,
          paymentReference: r.payment_reference ?? null,
          paymentDate: r.payment_date ?? null,
          hasPaymentReceipt: Boolean(r.has_payment_receipt),
          paymentNote: r.payment_note ?? null,
        })),
        officialDocuments: documentRows.map((doc) => ({
          id: doc.id,
          verificationCode: doc.verification_code,
          documentHash: doc.document_hash,
          documentType: doc.document_type,
          status: doc.status,
          issuedAt: doc.issued_at,
          revokedAt: doc.revoked_at,
          revocationReason: doc.revocation_reason ?? null,
          payloadSnapshot:
            doc.payload_snapshot && typeof doc.payload_snapshot === "object"
              ? doc.payload_snapshot
              : {},
        })),
        feeConfigs: mergeFeeConfigs(combined?.fees_json ?? null),
        paymentSettings: ps
          ? {
              pagoMovilBank: ps.pago_movil_bank ?? null,
              pagoMovilPhone: ps.pago_movil_phone ?? null,
              pagoMovilRifOrCi: ps.pago_movil_rif_or_ci ?? null,
              accountHolderName: ps.account_holder_name ?? null,
              transferAccountNumber: ps.transfer_account_number ?? null,
              cashierInstructions: ps.cashier_instructions ?? null,
              allowExonerationRequest: Boolean(ps.allow_exoneration_request),
              updatedAt: ps.updated_at ?? null,
            }
          : defaultPs,
      };
    }
  );
}
