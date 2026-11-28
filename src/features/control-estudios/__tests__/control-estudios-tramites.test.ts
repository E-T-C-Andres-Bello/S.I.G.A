import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  adminDirectIssueDocumentSchema,
  adminManageRequestSchema,
  adminRevokeDocumentSchema,
  canTransitionStudentRequestStatus,
  classifyRequestSla,
  formatRequestReferenceCode,
  resolveDocumentTypeForRequest,
} from "../../../lib/validators/control-estudios-tramites";
import {
  evaluateStudentRequestCooldown,
  getAvailableStudentRequestTypes,
  studentRequestCreateSchema,
} from "../../../lib/validators/student-portal";
import {
  adminSaveFeeConfigSchema,
  formatBsAmount,
  getCaracasTodayIsoDate,
  isValidPaymentDateWindow,
  requiresAdminPaymentDecision,
} from "../../../lib/validators/tramites-aranceles";

const SAMPLE_UUID = "11111111-1111-4111-8111-111111111111";

describe("Control de Estudios — Reglas de dominio de Trámites", () => {
  it("valida la matriz de transiciones permitidas de estados", () => {
    assert.equal(canTransitionStudentRequestStatus("pending", "in_review"), true);
    assert.equal(canTransitionStudentRequestStatus("pending", "approved"), true);
    assert.equal(canTransitionStudentRequestStatus("pending", "rejected"), true);
    assert.equal(canTransitionStudentRequestStatus("pending", "delivered"), false);

    assert.equal(canTransitionStudentRequestStatus("in_review", "approved"), true);
    assert.equal(canTransitionStudentRequestStatus("in_review", "rejected"), true);
    assert.equal(canTransitionStudentRequestStatus("in_review", "in_review"), false);

    assert.equal(canTransitionStudentRequestStatus("approved", "delivered"), true);
    assert.equal(canTransitionStudentRequestStatus("approved", "rejected"), false);

    assert.equal(canTransitionStudentRequestStatus("rejected", "approved"), false);
    assert.equal(canTransitionStudentRequestStatus("delivered", "approved"), false);
  });

  it("mapea correctamente los tipos de trámite hacia documentos oficiales", () => {
    assert.equal(
      resolveDocumentTypeForRequest("constancia_estudio"),
      "constancia_estudio"
    );
    assert.equal(
      resolveDocumentTypeForRequest("constancia_inscripcion"),
      "constancia_inscripcion"
    );
    assert.equal(
      resolveDocumentTypeForRequest("solvencia"),
      "solvencia_institucional"
    );
    assert.equal(resolveDocumentTypeForRequest("revision_notas"), null);
    assert.equal(resolveDocumentTypeForRequest("activacion_workspace"), null);
  });

  it("formatea la referencia TRM y clasifica severidad SLA", () => {
    assert.equal(formatRequestReferenceCode(SAMPLE_UUID), "TRM-11111111");

    const now = Date.UTC(2026, 10, 27, 18, 0, 0);
    const ok = classifyRequestSla(
      new Date(now - 5 * 3_600_000).toISOString(),
      "pending",
      now
    );
    assert.equal(ok.severity, "ok");
    assert.equal(ok.label, "5 h");

    const warn = classifyRequestSla(
      new Date(now - 30 * 3_600_000).toISOString(),
      "in_review",
      now
    );
    assert.equal(warn.severity, "warning");

    const crit = classifyRequestSla(
      new Date(now - 52 * 3_600_000).toISOString(),
      "pending",
      now
    );
    assert.equal(crit.severity, "critical");

    const closed = classifyRequestSla(
      new Date(now - 100 * 3_600_000).toISOString(),
      "approved",
      now
    );
    assert.equal(closed.severity, "ok");
    assert.equal(closed.label, "Cerrado");
  });

  it("exige motivo al rechazar y respuesta oficial al aprobar revision_notas", () => {
    const rejectWithoutNote = adminManageRequestSchema.safeParse({
      requestId: SAMPLE_UUID,
      requestType: "constancia_estudio",
      nextStatus: "rejected",
      resolutionNote: "abc",
    });
    assert.equal(rejectWithoutNote.success, false);

    const rejectWithNote = adminManageRequestSchema.safeParse({
      requestId: SAMPLE_UUID,
      requestType: "constancia_estudio",
      nextStatus: "rejected",
      resolutionNote: "Recaudos de inscripción incompletos en Secretaría.",
    });
    assert.equal(rejectWithNote.success, true);

    const revisionWithoutNote = adminManageRequestSchema.safeParse({
      requestId: SAMPLE_UUID,
      requestType: "revision_notas",
      nextStatus: "approved",
    });
    assert.equal(revisionWithoutNote.success, false);

    const revisionWithNote = adminManageRequestSchema.safeParse({
      requestId: SAMPLE_UUID,
      requestType: "revision_notas",
      nextStatus: "approved",
      resolutionNote: "Acta verificada con el docente y corregida en el II Momento.",
    });
    assert.equal(revisionWithNote.success, true);
  });

  it("valida dominio estricto @etcandresbello.org al aprobar activacion_workspace", () => {
    const personalEmail = adminManageRequestSchema.safeParse({
      requestId: SAMPLE_UUID,
      requestType: "activacion_workspace",
      nextStatus: "approved",
      institutionalEmail: "alumno@gmail.com",
    });
    assert.equal(personalEmail.success, false);

    const schoolEmail = adminManageRequestSchema.safeParse({
      requestId: SAMPLE_UUID,
      requestType: "activacion_workspace",
      nextStatus: "approved",
      institutionalEmail: "maria.perez@etcandresbello.org",
    });
    assert.equal(schoolEmail.success, true);
  });

  it("valida emisión directa de oficio y revocación auditada", () => {
    const validIssue = adminDirectIssueDocumentSchema.safeParse({
      studentUserId: SAMPLE_UUID,
      documentType: "solvencia_institucional",
      note: "Emitida para expediente de pasantías.",
    });
    assert.equal(validIssue.success, true);

    const invalidRevoke = adminRevokeDocumentSchema.safeParse({
      documentId: SAMPLE_UUID,
      reason: "mal",
    });
    assert.equal(invalidRevoke.success, false);

    const validRevoke = adminRevokeDocumentSchema.safeParse({
      documentId: SAMPLE_UUID,
      reason: "Error en la sección registrada; se emite reemplazo.",
    });
    assert.equal(validRevoke.success, true);
  });

  it("oculta activacion_workspace para cuentas ya verificadas", () => {
    const verifiedTypes = getAvailableStudentRequestTypes("verified_workspace");
    assert.equal(verifiedTypes.includes("activacion_workspace"), false);
    assert.equal(verifiedTypes.includes("constancia_estudio"), true);

    const provisionalTypes = getAvailableStudentRequestTypes("provisional_cedula");
    assert.deepEqual(provisionalTypes, ["activacion_workspace"]);
  });

  it("aplica ventana anti-abuso de 30 días para constancias y solvencias sin penalizar rechazos o revocaciones", () => {
    const now = Date.UTC(2026, 10, 27, 18, 0, 0);
    const tenDaysAgo = new Date(now - 10 * 86_400_000).toISOString();
    const thirtyFiveDaysAgo = new Date(now - 35 * 86_400_000).toISOString();

    // Bloquea si hay documento válido emitido hace 10 días
    const blocked = evaluateStudentRequestCooldown({
      requestType: "constancia_estudio",
      requests: [],
      officialDocuments: [
        {
          id: "doc-1",
          documentType: "constancia_estudio",
          status: "valid",
          issuedAt: tenDaysAgo,
        },
      ],
      nowMs: now,
    });
    assert.equal(blocked.blocked, true);
    assert.equal(blocked.remainingDays, 20);

    // No bloquea si el documento fue revocado
    const revokedNotBlocked = evaluateStudentRequestCooldown({
      requestType: "constancia_estudio",
      requests: [
        {
          requestType: "constancia_estudio",
          status: "approved",
          createdAt: tenDaysAgo,
          resolvedAt: tenDaysAgo,
          officialDocumentId: "doc-revoked",
        },
      ],
      officialDocuments: [
        {
          id: "doc-revoked",
          documentType: "constancia_estudio",
          status: "revoked",
          issuedAt: tenDaysAgo,
        },
      ],
      nowMs: now,
    });
    assert.equal(revokedNotBlocked.blocked, false);

    // No bloquea si fue rechazada ni si pasaron > 30 días
    const rejectedAndOld = evaluateStudentRequestCooldown({
      requestType: "solvencia",
      requests: [
        {
          requestType: "solvencia",
          status: "rejected",
          createdAt: tenDaysAgo,
          resolvedAt: tenDaysAgo,
          officialDocumentId: null,
        },
      ],
      officialDocuments: [
        {
          id: "doc-old",
          documentType: "solvencia_institucional",
          status: "valid",
          issuedAt: thirtyFiveDaysAgo,
        },
      ],
      nowMs: now,
    });
    assert.equal(rejectedAndOld.blocked, false);

    // Nunca aplica cooldown de 30 días a revision_notas
    const revisionCheck = evaluateStudentRequestCooldown({
      requestType: "revision_notas",
      requests: [
        {
          requestType: "revision_notas",
          status: "approved",
          createdAt: tenDaysAgo,
          resolvedAt: tenDaysAgo,
          officialDocumentId: null,
        },
      ],
      officialDocuments: [],
      nowMs: now,
    });
    assert.equal(revisionCheck.blocked, false);
  });

  it("formatea montos en Bolívares y valida ventanas de fecha de pago", () => {
    assert.equal(formatBsAmount(0), "Bs. 0,00");
    assert.equal(formatBsAmount(500), "Bs. 500,00");
    assert.equal(formatBsAmount(12500.5), "Bs. 12.500,50");

    const today = "2026-11-28";
    assert.equal(isValidPaymentDateWindow("2026-11-28", today).valid, true);
    assert.equal(isValidPaymentDateWindow("2026-11-29", today).valid, false);
    assert.equal(isValidPaymentDateWindow("2026-01-01", today).valid, false);
  });

  it("valida modalidades de pago estudiantil (Pago Móvil, Transferencia, Taquilla y Exoneración)", () => {
    const today = getCaracasTodayIsoDate();

    const validPagoMovil = studentRequestCreateSchema.safeParse({
      requestType: "constancia_estudio",
      paymentMethod: "pago_movil",
      paymentBank: "Banco de Venezuela (0102)",
      paymentReference: "00123456",
      paymentDate: today,
    });
    assert.equal(validPagoMovil.success, true);

    const missingRefPagoMovil = studentRequestCreateSchema.safeParse({
      requestType: "constancia_estudio",
      paymentMethod: "pago_movil",
      paymentBank: "Banco de Venezuela (0102)",
      paymentReference: "123",
      paymentDate: today,
    });
    assert.equal(missingRefPagoMovil.success, false);

    const taquillaOk = studentRequestCreateSchema.safeParse({
      requestType: "constancia_inscripcion",
      paymentMethod: "taquilla",
    });
    assert.equal(taquillaOk.success, true);

    const exonerationShort = studentRequestCreateSchema.safeParse({
      requestType: "solvencia",
      paymentMethod: "exoneracion",
      paymentNote: "corto",
    });
    assert.equal(exonerationShort.success, false);

    const exonerationOk = studentRequestCreateSchema.safeParse({
      requestType: "solvencia",
      paymentMethod: "exoneracion",
      paymentNote:
        "Solicito apoyo por situación socioeconómica familiar verificable en Orientación.",
    });
    assert.equal(exonerationOk.success, true);
  });

  it("exige decisión de pago verificado o exonerado al aprobar trámites con arancel > 0", () => {
    assert.equal(
      requiresAdminPaymentDecision({
        feeAmountBs: 500,
        currentPaymentStatus: "pending_verification",
        nextStatus: "approved",
      }),
      true
    );
    assert.equal(
      requiresAdminPaymentDecision({
        feeAmountBs: 500,
        currentPaymentStatus: "verified",
        nextStatus: "approved",
      }),
      false
    );
    assert.equal(
      requiresAdminPaymentDecision({
        feeAmountBs: 0,
        currentPaymentStatus: "not_required",
        nextStatus: "approved",
      }),
      false
    );

    const blockedApprove = adminManageRequestSchema.safeParse({
      requestId: SAMPLE_UUID,
      requestType: "constancia_estudio",
      nextStatus: "approved",
      feeAmountBs: 500,
      currentPaymentStatus: "pending_verification",
    });
    assert.equal(blockedApprove.success, false);

    const verifiedApprove = adminManageRequestSchema.safeParse({
      requestId: SAMPLE_UUID,
      requestType: "constancia_estudio",
      nextStatus: "approved",
      feeAmountBs: 500,
      currentPaymentStatus: "pending_verification",
      paymentDecision: "verified",
    });
    assert.equal(verifiedApprove.success, true);

    const exoneratedApprove = adminManageRequestSchema.safeParse({
      requestId: SAMPLE_UUID,
      requestType: "constancia_estudio",
      nextStatus: "approved",
      feeAmountBs: 500,
      currentPaymentStatus: "pending_cashier",
      paymentDecision: "exonerated",
    });
    assert.equal(exoneratedApprove.success, true);
  });

  it("valida configuración de aranceles en Bs. y datos de Pago Móvil", () => {
    const validConfig = adminSaveFeeConfigSchema.safeParse({
      fees: [
        {
          requestType: "constancia_estudio",
          amountBs: 500,
          isActive: true,
          notes: "Tarifa vigente",
        },
        {
          requestType: "revision_notas",
          amountBs: 0,
          isActive: true,
          notes: null,
        },
      ],
      paymentSettings: {
        pagoMovilBank: "Banco de Venezuela (0102)",
        pagoMovilPhone: "0414-1234567",
        pagoMovilRifOrCi: "G-20001234-5",
        accountHolderName: 'E.T.C. "Andrés Bello"',
        transferAccountNumber: "01020123450000123456",
        cashierInstructions: "Lunes a viernes en Secretaría.",
        allowExonerationRequest: true,
      },
    });
    assert.equal(validConfig.success, true);

    const negativeFee = adminSaveFeeConfigSchema.safeParse({
      fees: [
        {
          requestType: "constancia_estudio",
          amountBs: -50,
          isActive: true,
        },
      ],
      paymentSettings: {
        allowExonerationRequest: true,
      },
    });
    assert.equal(negativeFee.success, false);

    const invalidRif = adminSaveFeeConfigSchema.safeParse({
      fees: [
        {
          requestType: "constancia_estudio",
          amountBs: 500,
          isActive: true,
        },
      ],
      paymentSettings: {
        pagoMovilRifOrCi: "INVALIDO!!!",
        allowExonerationRequest: true,
      },
    });
    assert.equal(invalidRif.success, false);
  });
});
