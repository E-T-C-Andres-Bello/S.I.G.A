import {
  PEST_BUDGET_CATEGORIES,
  PEST_BUDGET_FUNDING_SOURCES,
  PEST_PHASES,
  type PestApprovalStatus,
  type PestBudgetCategory,
  type PestBudgetData,
  type PestBudgetFundingSource,
  type PestFodaMatrix,
  type PestPhase,
  type PestRubricScores,
  type PestTaskStatus,
} from "@/lib/validators/proyectos";

export interface PestBudgetSummary {
  itemCount: number;
  totalCost: number;
  byFundingSource: Record<PestBudgetFundingSource, number>;
  byCategory: Record<PestBudgetCategory, number>;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computePestBudgetSummary(
  budget: PestBudgetData
): PestBudgetSummary {
  const byFundingSource: Record<PestBudgetFundingSource, number> = {
    autogestion: 0,
    institucion: 0,
    comunidad: 0,
    reutilizado: 0,
  };
  const byCategory: Record<PestBudgetCategory, number> = {
    materiales: 0,
    herramientas: 0,
    servicios: 0,
    logistica: 0,
    difusion: 0,
  };

  let totalCost = 0;

  for (const item of budget.items) {
    const subtotal = roundMoney(
      Math.max(0, Number(item.quantity) || 0) *
        Math.max(0, Number(item.unitCost) || 0)
    );
    totalCost = roundMoney(totalCost + subtotal);

    if (PEST_BUDGET_FUNDING_SOURCES.includes(item.fundingSource)) {
      byFundingSource[item.fundingSource] = roundMoney(
        byFundingSource[item.fundingSource] + subtotal
      );
    }
    if (PEST_BUDGET_CATEGORIES.includes(item.category)) {
      byCategory[item.category] = roundMoney(
        byCategory[item.category] + subtotal
      );
    }
  }

  return {
    itemCount: budget.items.length,
    totalCost,
    byFundingSource,
    byCategory,
  };
}

export interface PestMetricTaskInput {
  phase: PestPhase;
  status: PestTaskStatus;
}

export interface PestMetricLogInput {
  entryKind: "weekly_log" | "tutor_feedback" | "coord_review";
  phase: PestPhase;
  createdAt: string;
}

export interface PestMetricProjectInput {
  approvalStatus: PestApprovalStatus;
  problemStatement: string;
  generalObjective: string;
  specificObjectives: string[];
  fodaMatrix: PestFodaMatrix;
  systematizationSummary: string;
  updatedAt: string;
  rubricScores: Partial<PestRubricScores> | null;
}

export interface PestPhaseProgress {
  phase: PestPhase;
  totalTasks: number;
  doneTasks: number;
  inProgressTasks: number;
  weeklyLogsCount: number;
  completionPercent: number;
}

export interface PestProjectMetrics {
  methodologicalCompletenessPct: number;
  tasksTotal: number;
  tasksDone: number;
  tasksInProgress: number;
  weeklyLogsCount: number;
  feedbackCount: number;
  daysSinceLastActivity: number;
  isStalled: boolean;
  phaseBreakdown: PestPhaseProgress[];
  rubricTotal: number | null;
}

export function computeRubricTotal(
  scores: Partial<PestRubricScores> | null | undefined
): number | null {
  if (!scores) return null;
  const keys = [
    scores.diagnostico_pertinencia,
    scores.viabilidad_tecnica,
    scores.proceso_sistematizacion,
    scores.socializacion_feria,
  ];
  if (keys.some((v) => typeof v !== "number" || Number.isNaN(v))) {
    return null;
  }
  const sum = keys.reduce<number>(
    (acc, val) => acc + Math.min(5, Math.max(0, Number(val))),
    0
  );
  return Math.round(sum * 100) / 100;
}

export function computePestProjectMetrics(
  project: PestMetricProjectInput,
  tasks: readonly PestMetricTaskInput[],
  logs: readonly PestMetricLogInput[],
  now: Date = new Date()
): PestProjectMetrics {
  const phaseBreakdown: PestPhaseProgress[] = PEST_PHASES.map((phase) => {
    const phaseTasks = tasks.filter((t) => t.phase === phase);
    const doneTasks = phaseTasks.filter((t) => t.status === "done").length;
    const inProgressTasks = phaseTasks.filter(
      (t) => t.status === "in_progress"
    ).length;
    const weeklyLogsCount = logs.filter(
      (l) => l.entryKind === "weekly_log" && l.phase === phase
    ).length;

    const completionPercent =
      phaseTasks.length > 0
        ? Math.round((doneTasks / phaseTasks.length) * 100)
        : weeklyLogsCount > 0
          ? 50
          : 0;

    return {
      phase,
      totalTasks: phaseTasks.length,
      doneTasks,
      inProgressTasks,
      weeklyLogsCount,
      completionPercent,
    };
  });

  const tasksTotal = tasks.length;
  const tasksDone = tasks.filter((t) => t.status === "done").length;
  const tasksInProgress = tasks.filter((t) => t.status === "in_progress").length;
  const weeklyLogsCount = logs.filter((l) => l.entryKind === "weekly_log").length;
  const feedbackCount = logs.filter((l) => l.entryKind !== "weekly_log").length;

  // Checklist metodológico ponderado (0..100%)
  const fodaCount =
    project.fodaMatrix.fortalezas.length +
    project.fodaMatrix.oportunidades.length +
    project.fodaMatrix.debilidades.length +
    project.fodaMatrix.amenazas.length;

  let score = 0;
  if (project.problemStatement.trim().length >= 20) score += 15;
  if (fodaCount >= 4) score += 15;
  if (project.generalObjective.trim().length >= 15) score += 15;
  if (project.specificObjectives.length >= 2) score += 10;
  if (tasksTotal >= 2) score += 10;
  if (tasksTotal > 0 && tasksDone === tasksTotal) score += 15;
  else if (tasksDone > 0) score += Math.round((tasksDone / tasksTotal) * 15);
  if (weeklyLogsCount >= 2) score += 10;
  else if (weeklyLogsCount === 1) score += 5;
  if (project.systematizationSummary.trim().length >= 30) score += 10;

  const methodologicalCompletenessPct = Math.min(100, Math.max(0, score));

  // Última actividad registrada (entre updatedAt del proyecto y última bitácora)
  let latestMs = new Date(project.updatedAt).getTime();
  if (!Number.isFinite(latestMs)) latestMs = now.getTime();
  for (const log of logs) {
    const ms = new Date(log.createdAt).getTime();
    if (Number.isFinite(ms) && ms > latestMs) {
      latestMs = ms;
    }
  }

  const diffMs = Math.max(0, now.getTime() - latestMs);
  const daysSinceLastActivity = Math.floor(diffMs / 86_400_000);
  const isStalled =
    (project.approvalStatus === "active" ||
      project.approvalStatus === "changes_requested") &&
    daysSinceLastActivity > 14;

  return {
    methodologicalCompletenessPct,
    tasksTotal,
    tasksDone,
    tasksInProgress,
    weeklyLogsCount,
    feedbackCount,
    daysSinceLastActivity,
    isStalled,
    phaseBreakdown,
    rubricTotal: computeRubricTotal(project.rubricScores),
  };
}
