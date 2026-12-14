import assert from "node:assert/strict";
import test from "node:test";
import { canRoleAccessDashboardPath } from "../../../lib/auth/rbac";
import {
  getSuggestedProductiveLines,
  PEST_EVIDENCE_KEY_REGEX,
  PEST_REPORT_KEY_REGEX,
  parsePestBudget,
  pestBudgetSchema,
  pestCoordinationManageSchema,
  pestCreateLogSchema,
  pestCreateProjectSchema,
  pestFeedbackSchema,
  pestReviewReportSchema,
  pestRubricEvaluationSchema,
  pestSaveBudgetSchema,
  pestSaveTaskSchema,
  pestUpdateProjectSheetSchema,
} from "../../../lib/validators/proyectos";
import {
  computePestBudgetSummary,
  computePestProjectMetrics,
  computeRubricTotal,
} from "../projects-metrics";

const UUID_1 = "11111111-1111-4111-8111-111111111111";
const UUID_2 = "22222222-2222-4222-8222-222222222222";
const UUID_3 = "33333333-3333-4333-8333-333333333333";

test("Validadores PEST: proyecto, ficha FODA, tareas, bitácora, rúbrica y coordinación", () => {
  assert.equal(
    pestCreateProjectSchema.safeParse({
      sectionId: UUID_1,
      title: "Sistema de inventario escolar",
      productiveLine: "Desarrollo de software educativo y web comunitaria",
      communityBeneficiary: "Cantina escolar E.T.C. Andrés Bello",
      problemStatement: "Control manual de insumos diarios.",
      generalObjective: "Implementar un registro digital de inventario.",
      memberUserIds: [UUID_2, UUID_3],
      leaderUserId: UUID_2,
    }).success,
    true
  );

  // Rechaza más de 6 integrantes
  assert.equal(
    pestCreateProjectSchema.safeParse({
      sectionId: UUID_1,
      title: "Proyecto excedido",
      productiveLine: "Línea técnica",
      memberUserIds: [UUID_1, UUID_2, UUID_3, UUID_1, UUID_2, UUID_3, UUID_1],
      leaderUserId: UUID_1,
    }).success,
    false
  );

  assert.equal(
    pestUpdateProjectSheetSchema.safeParse({
      projectId: UUID_1,
      title: "Inventario Web Escolar",
      productiveLine: "Software educativo",
      communityBeneficiary: "Plantel Unare II",
      problemStatement: "Descripción amplia del diagnóstico realizado en la escuela.",
      generalObjective: "Desarrollar e implantar una solución web de control.",
      specificObjectives: ["Diagnosticar flujo actual", "Capacitar al personal"],
      fodaMatrix: {
        fortalezas: ["Equipo con conocimientos SQL"],
        oportunidades: ["Apoyo del laboratorio"],
        debilidades: ["Tiempo limitado"],
        amenazas: ["Cortes eléctricos"],
      },
      systematizationSummary: "Resultados alcanzados en la primera etapa.",
    }).success,
    true
  );

  assert.equal(
    pestSaveTaskSchema.safeParse({
      projectId: UUID_1,
      taskId: null,
      phase: "planificacion",
      title: "Entrevista a coordinadores",
      dueDate: "2026-12-20",
      priority: "high",
      status: "in_progress",
      verificationSource: "Acta de entrevista firmada",
    }).success,
    true
  );

  const validEvidenceKey = `pest-evidence/${UUID_1}/${UUID_2}.webp`;
  assert.equal(PEST_EVIDENCE_KEY_REGEX.test(validEvidenceKey), true);
  assert.equal(PEST_EVIDENCE_KEY_REGEX.test("../secret.webp"), false);

  assert.equal(
    pestCreateLogSchema.safeParse({
      projectId: UUID_1,
      phase: "ejecucion",
      weekNumber: 4,
      activityDate: "2026-12-14",
      title: "Armado del primer prototipo",
      summary: "Se realizaron pruebas iniciales con cables UTP categoría 6.",
      materials: [{ item: "Conectores RJ45", quantity: "12 und", source: "institucion" }],
      evidenceStorageKey: validEvidenceKey,
      clientMutationId: UUID_3,
    }).success,
    true
  );

  assert.equal(
    pestFeedbackSchema.safeParse({
      projectId: UUID_1,
      phase: "diagnostico",
      title: "Diagnóstico aprobado",
      summary: "Buen análisis FODA, pueden avanzar a planificación.",
      verdict: "approved",
      nextPhase: "planificacion",
      nextApprovalStatus: "active",
    }).success,
    true
  );

  // Rúbrica: acepta 0..5 y rechaza > 5
  assert.equal(
    pestRubricEvaluationSchema.safeParse({
      projectId: UUID_1,
      rubricScores: {
        diagnostico_pertinencia: 4.5,
        viabilidad_tecnica: 5,
        proceso_sistematizacion: 4,
        socializacion_feria: 4.5,
      },
      nominateFeria: true,
      observations: "Excelente defensa técnica.",
    }).success,
    true
  );

  assert.equal(
    pestRubricEvaluationSchema.safeParse({
      projectId: UUID_1,
      rubricScores: {
        diagnostico_pertinencia: 6,
        viabilidad_tecnica: 4,
        proceso_sistematizacion: 4,
        socializacion_feria: 4,
      },
    }).success,
    false
  );

  assert.equal(
    pestCoordinationManageSchema.safeParse({
      projectId: UUID_1,
      feriaStatus: "selected",
      feriaStandLabel: "Stand T-03",
      feriaNotes: "Presentación en Patio Central.",
      newTutorUserId: UUID_2,
      archive: false,
    }).success,
    true
  );

  assert.ok(getSuggestedProductiveLines("TELEMATICA").length >= 3);
  assert.ok(getSuggestedProductiveLines("ADUANAS").length >= 3);
  assert.ok(getSuggestedProductiveLines("TURISMO").length >= 3);
});

test("Métricas PEST: completitud metodológica, rúbrica MPPE y detección de inactividad", () => {
  const scores = {
    diagnostico_pertinencia: 4.5,
    viabilidad_tecnica: 5,
    proceso_sistematizacion: 4,
    socializacion_feria: 4.5,
  };
  assert.equal(computeRubricTotal(scores), 18);
  assert.equal(computeRubricTotal({ diagnostico_pertinencia: 4 }), null);

  const metrics = computePestProjectMetrics(
    {
      approvalStatus: "active",
      problemStatement: "Descripción detallada de la necesidad detectada en la escuela técnica.",
      generalObjective: "Diseñar e implementar una solución técnica sostenible.",
      specificObjectives: ["Objetivo 1", "Objetivo 2"],
      fodaMatrix: {
        fortalezas: ["F1"],
        oportunidades: ["O1"],
        debilidades: ["D1"],
        amenazas: ["A1"],
      },
      systematizationSummary: "Aprendizajes y resultados obtenidos durante todo el proyecto.",
      updatedAt: "2026-11-20T12:00:00.000Z",
      rubricScores: scores,
    },
    [
      { phase: "diagnostico", status: "done" },
      { phase: "planificacion", status: "done" },
      { phase: "ejecucion", status: "in_progress" },
    ],
    [
      {
        entryKind: "weekly_log",
        phase: "diagnostico",
        createdAt: "2026-11-22T12:00:00.000Z",
      },
      {
        entryKind: "weekly_log",
        phase: "ejecucion",
        createdAt: "2026-11-25T12:00:00.000Z",
      },
      {
        entryKind: "tutor_feedback",
        phase: "diagnostico",
        createdAt: "2026-11-23T12:00:00.000Z",
      },
    ],
    new Date("2026-12-14T12:00:00.000Z")
  );

  assert.equal(metrics.tasksTotal, 3);
  assert.equal(metrics.tasksDone, 2);
  assert.equal(metrics.tasksInProgress, 1);
  assert.equal(metrics.weeklyLogsCount, 2);
  assert.equal(metrics.feedbackCount, 1);
  assert.equal(metrics.rubricTotal, 18);
  assert.equal(metrics.isStalled, true);
  assert.equal(metrics.daysSinceLastActivity, 19);
  assert.ok(metrics.methodologicalCompletenessPct >= 90);
});

test("RBAC PEST: permisos correctos en rutas de estudiante, docente y coordinación", () => {
  assert.equal(canRoleAccessDashboardPath("estudiante", "/estudiante/proyectos"), true);
  assert.equal(canRoleAccessDashboardPath("estudiante", "/docente/proyectos"), false);
  assert.equal(canRoleAccessDashboardPath("estudiante", "/proyectos/coordinacion"), false);

  assert.equal(canRoleAccessDashboardPath("docente", "/docente/proyectos"), true);
  assert.equal(canRoleAccessDashboardPath("docente", "/proyectos/coordinacion"), false);

  assert.equal(canRoleAccessDashboardPath("coordinador_mencion", "/docente/proyectos"), true);
  assert.equal(canRoleAccessDashboardPath("coordinador_mencion", "/proyectos/coordinacion"), true);

  assert.equal(canRoleAccessDashboardPath("direccion", "/proyectos/coordinacion"), true);
  assert.equal(canRoleAccessDashboardPath("control_estudios", "/proyectos/coordinacion"), true);
  assert.equal(canRoleAccessDashboardPath("orientacion", "/proyectos/coordinacion"), false);
});

test("Presupuesto e Informes PDF PEST: validadores, regex de clave y cómputo de costos", () => {
  const validReportKey = `pest-reports/${UUID_1}/v2-${UUID_2}.pdf`;
  assert.equal(PEST_REPORT_KEY_REGEX.test(validReportKey), true);
  assert.equal(PEST_REPORT_KEY_REGEX.test(`pest-reports/${UUID_1}/../../hack.pdf`), false);
  assert.equal(PEST_REPORT_KEY_REGEX.test(`pest-reports/not-a-uuid/v1-${UUID_2}.pdf`), false);

  assert.equal(
    pestReviewReportSchema.safeParse({
      reportId: UUID_1,
      reviewStatus: "approved",
      tutorFeedback: "Cumple con las 14 Normas de presentación.",
    }).success,
    true
  );

  assert.equal(
    pestReviewReportSchema.safeParse({
      reportId: UUID_1,
      reviewStatus: "submitted",
      tutorFeedback: "",
    }).success,
    false
  );

  const fallbackBudget = parsePestBudget({ invalid: true });
  assert.equal(fallbackBudget.currency, "USD");
  assert.equal(fallbackBudget.items.length, 0);

  const budgetParsed = pestBudgetSchema.parse({
    currency: "USD",
    fundingStrategy: "Autogestión de equipo",
    sustainabilityPlan: "Reutilización en taller",
    items: [
      {
        id: "1",
        concept: "Cable UTP Cat6",
        category: "materiales",
        unit: "m",
        quantity: 25,
        unitCost: 1.2,
        fundingSource: "autogestion",
      },
      {
        id: "2",
        concept: "Conectores RJ45",
        category: "materiales",
        unit: "Und.",
        quantity: 10,
        unitCost: 0.5,
        fundingSource: "institucion",
      },
    ],
  });

  assert.equal(
    pestSaveBudgetSchema.safeParse({
      projectId: UUID_1,
      budget: budgetParsed,
    }).success,
    true
  );

  const summary = computePestBudgetSummary(budgetParsed);
  assert.equal(summary.itemCount, 2);
  assert.equal(summary.totalCost, 35);
  assert.equal(summary.byFundingSource.autogestion, 30);
  assert.equal(summary.byFundingSource.institucion, 5);
  assert.equal(summary.byCategory.materiales, 35);
});
