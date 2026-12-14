import assert from "node:assert/strict";
import test from "node:test";
import {
  buildQuizFromDeck,
  computeSm2Review,
  isFlashcardDue,
} from "../sm2";
import { computeStudyZoneMetrics } from "../metrics";
import {
  buildOfflineMindMapFromSources,
  normalizeMindMapPayload,
} from "../mind-map-utils";
import {
  barHeight,
  buildStudySkylineModel,
  buildStudySkylineTheme,
  camera,
  project,
  riseAt,
} from "../study-heatmap-model";
import {
  scrubStudyTextForLlm,
  studyAiMindMapResponseSchema,
  studyAiNotebookChatResponseSchema,
  studyAiRequestSchema,
  studyAiStudyPlanResponseSchema,
  studyDeckExportSchema,
  studyMutationSchema,
  type StudyFlashcardItem,
  type StudySessionItem,
  type StudyTaskItem,
} from "../../../lib/validators/study-zone";

test("SM-2 progresa intervalos en 'good' y reinicia en 'again'", () => {
  const now = new Date("2026-12-01T14:00:00.000Z");
  const initialCard = {
    masteryLevel: 0,
    easeFactor: 2.5,
    intervalDays: 0,
    repetitions: 0,
  };

  const r1 = computeSm2Review(initialCard, "good", now);
  assert.equal(r1.repetitions, 1);
  assert.equal(r1.intervalDays, 1);
  assert.equal(r1.masteryLevel, 1);
  assert.equal(r1.intervalLabel, "Mañana");

  const r2 = computeSm2Review(r1, "good", now);
  assert.equal(r2.repetitions, 2);
  assert.equal(r2.intervalDays, 6);
  assert.equal(r2.masteryLevel, 2);

  const r3 = computeSm2Review(r2, "easy", now);
  assert.equal(r3.repetitions, 3);
  assert.ok(r3.intervalDays > 6);
  assert.equal(r3.masteryLevel, 4);

  const failed = computeSm2Review(r3, "again", now);
  assert.equal(failed.repetitions, 0);
  assert.equal(failed.intervalDays, 0);
  assert.equal(failed.masteryLevel, 3);
  assert.equal(failed.intervalLabel, "En 10 min");
});

test("buildQuizFromDeck genera preguntas de opción múltiple sin opciones duplicadas", () => {
  const baseCard = (i: number): StudyFlashcardItem => ({
    id: `00000000-0000-4000-8000-00000000000${i}`,
    deckId: "00000000-0000-4000-8000-000000000099",
    frontText: `Concepto ${i}`,
    backText: `Definición única ${i}`,
    hintText: "",
    masteryLevel: 1,
    easeFactor: 2.5,
    intervalDays: 1,
    repetitions: 1,
    nextReviewAt: "2026-12-01T10:00:00.000Z",
    lastReviewedAt: null,
    updatedAt: "2026-12-01T10:00:00.000Z",
  });

  const deck = [1, 2, 3, 4, 5].map(baseCard);
  const questions = buildQuizFromDeck(deck, [], 4, 42);
  assert.equal(questions.length, 4);
  for (const q of questions) {
    assert.equal(q.options.length, 4);
    assert.ok(q.options.includes(q.correctAnswer));
    assert.equal(new Set(q.options).size, 4);
  }
});

test("computeStudyZoneMetrics calcula rachas, minutos semanales, heatmap y tarjetas vencidas", () => {
  const sessions: StudySessionItem[] = [
    {
      id: "s1",
      curriculumSubjectId: "sub-1",
      mode: "pomodoro",
      durationMinutes: 25,
      focusGoal: "Tema 1",
      ambientSound: "rain",
      startedAt: "2026-12-01T14:00:00.000Z",
      completedAt: "2026-12-01T14:25:00.000Z",
    },
    {
      id: "s2",
      curriculumSubjectId: "sub-1",
      mode: "deep_focus",
      durationMinutes: 50,
      focusGoal: "Tema 2",
      ambientSound: "brown",
      startedAt: "2026-11-30T15:00:00.000Z",
      completedAt: "2026-11-30T15:50:00.000Z",
    },
    {
      id: "s3",
      curriculumSubjectId: null,
      mode: "pomodoro",
      durationMinutes: 25,
      focusGoal: "Repaso",
      ambientSound: "none",
      startedAt: "2026-11-29T16:00:00.000Z",
      completedAt: "2026-11-29T16:25:00.000Z",
    },
  ];

  const tasks: StudyTaskItem[] = [
    {
      id: "t1",
      curriculumSubjectId: "sub-1",
      notebookId: null,
      sourceEvaluationItemId: null,
      title: "Guía de Redes",
      notes: "",
      dueDate: "2026-12-03",
      priority: "high",
      status: "todo",
      subtasks: [],
      isCompleted: false,
      completedAt: null,
      updatedAt: "2026-12-01T12:00:00.000Z",
    },
    {
      id: "t2",
      curriculumSubjectId: "sub-1",
      notebookId: null,
      sourceEvaluationItemId: null,
      title: "Resumen",
      notes: "",
      dueDate: "2026-11-30",
      priority: "low",
      status: "done",
      subtasks: [],
      isCompleted: true,
      completedAt: "2026-11-30T18:00:00.000Z",
      updatedAt: "2026-11-30T18:00:00.000Z",
    },
  ];

  const cards: StudyFlashcardItem[] = [
    {
      id: "c1",
      deckId: "d1",
      frontText: "TCP",
      backText: "Protocolo orientado a conexión",
      hintText: "",
      masteryLevel: 2,
      easeFactor: 2.5,
      intervalDays: 1,
      repetitions: 1,
      nextReviewAt: "2026-11-30T12:00:00.000Z",
      lastReviewedAt: null,
      updatedAt: "2026-11-29T12:00:00.000Z",
    },
    {
      id: "c2",
      deckId: "d1",
      frontText: "UDP",
      backText: "Sin conexión",
      hintText: "",
      masteryLevel: 5,
      easeFactor: 2.6,
      intervalDays: 14,
      repetitions: 4,
      nextReviewAt: "2026-12-15T12:00:00.000Z",
      lastReviewedAt: null,
      updatedAt: "2026-12-01T12:00:00.000Z",
    },
  ];

  const now = new Date("2026-12-01T18:00:00.000Z");
  assert.equal(isFlashcardDue(cards[0], now), true);
  assert.equal(isFlashcardDue(cards[1], now), false);

  const metrics = computeStudyZoneMetrics({
    sessions,
    tasks,
    flashcards: cards,
    subjects: [
      {
        curriculumSubjectId: "sub-1",
        subjectCode: "TEL-RED",
        subjectName: "Redes y Telemática",
      },
    ],
    todayIso: "2026-12-01",
    now,
    heatmapDaysCount: 126,
  });

  assert.equal(metrics.currentStreakDays, 3);
  assert.equal(metrics.bestStreakDays, 3);
  assert.equal(metrics.todayMinutes, 25);
  assert.equal(metrics.weeklyMinutes, 100);
  assert.equal(metrics.dueFlashcardsCount, 1);
  assert.equal(metrics.masteredFlashcardsCount, 1);
  assert.equal(metrics.pendingTasksCount, 1);
  assert.equal(metrics.completedTasksThisWeek, 1);
  assert.equal(metrics.heatmapDays.length, 126);
  assert.equal(metrics.subjectBreakdown[0]?.minutes, 75);
});

test("scrubStudyTextForLlm redacta cédulas, correos y teléfonos venezolanos", () => {
  const dirty =
    "Apunte de Juan V-30123456 correo alumno@etcandresbello.org tel 0414-5551234";
  const clean = scrubStudyTextForLlm(dirty);
  assert.ok(!clean.includes("30123456"));
  assert.ok(!clean.includes("alumno@etcandresbello.org"));
  assert.ok(!clean.includes("0414-5551234"));
  assert.ok(clean.includes("[CEDULA_PROTEGIDA]"));
  assert.ok(clean.includes("[CORREO_PROTEGIDO]"));
  assert.ok(clean.includes("[TELEFONO_PROTEGIDO]"));
});

test("Validadores Zod aceptan mutaciones válidas y rechazan entradas malformadas", () => {
  const validMutation = studyMutationSchema.safeParse({
    operation: "log_study_session",
    clientMutationId: "11111111-1111-4111-8111-111111111111",
    payload: {
      id: "22222222-2222-4222-8222-222222222222",
      curriculumSubjectId: null,
      mode: "pomodoro",
      durationMinutes: 25,
      focusGoal: "Repasar balance general",
      ambientSound: "rain",
      startedAt: "2026-12-01T14:00:00.000Z",
      completedAt: "2026-12-01T14:25:00.000Z",
    },
  });
  assert.equal(validMutation.success, true);

  const invalidAi = studyAiRequestSchema.safeParse({
    mode: "generate_flashcards",
    sourceText: "demasiado corto",
  });
  assert.equal(invalidAi.success, false);

  const validExport = studyDeckExportSchema.safeParse({
    version: 1,
    exportedAt: "2026-12-01T14:00:00.000Z",
    deckTitle: "Incoterms 2020",
    cards: [{ frontText: "FOB", backText: "Free On Board" }],
  });
  assert.equal(validExport.success, true);
});

test("Cuaderno Studio: Mapa Mental offline, normalización y contratos IA (5 modos)", () => {
  const offlineMap = buildOfflineMindMapFromSources("Redes y Telemática", [
    {
      id: "n1",
      title: "Modelo OSI",
      cuesText: "• Capa Física: cables y señales\n• Capa de Red: enrutamiento IP",
      notesBody: "Detalle del modelo de 7 capas.",
      summaryText: "Base de comunicaciones de red.",
    },
  ]);
  assert.equal(offlineMap.generatedBy, "offline");
  assert.equal(offlineMap.branches.length, 1);
  assert.equal(offlineMap.branches[0]?.children.length, 2);

  const normalized = normalizeMindMapPayload({
    rootTitle: "Comercio Aduanero",
    generatedBy: "ai",
    branches: [
      {
        label: "Incoterms",
        summary: "Reglas internacionales",
        children: [{ label: "CIF", summary: "Costo, seguro y flete" }],
      },
    ],
  });
  assert.equal(normalized.generatedBy, "ai");
  assert.equal(normalized.branches[0]?.children[0]?.label, "CIF");

  const chatReq = studyAiRequestSchema.safeParse({
    mode: "notebook_chat",
    subjectName: "Telemática",
    question: "¿Qué diferencia a TCP de UDP?",
    sources: [
      { index: 1, title: "Guía Redes", kind: "pdf_guide", excerpt: "TCP es orientado a conexión..." },
    ],
  });
  assert.equal(chatReq.success, true);

  assert.equal(
    studyAiNotebookChatResponseSchema.safeParse({
      ok: true,
      mode: "notebook_chat",
      answer: "TCP garantiza entrega ordenada [1].",
      citations: [{ sourceIndex: 1, quote: "TCP es orientado a conexión" }],
      followUpQuestions: ["¿Cuándo conviene usar UDP?"],
    }).success,
    true
  );

  assert.equal(
    studyAiStudyPlanResponseSchema.safeParse({
      ok: true,
      mode: "generate_study_plan",
      planSummary: "Plan de 3 días",
      tasks: [
        {
          title: "Repasar Modelo OSI",
          priority: "high",
          dueDate: "2026-12-05",
          subtasks: ["Leer guía", "Hacer quiz"],
        },
      ],
    }).success,
    true
  );

  assert.equal(
    studyAiMindMapResponseSchema.safeParse({
      ok: true,
      mode: "generate_mind_map",
      rootTitle: "Redes",
      branches: [{ id: "b1", label: "Protocolos", children: [] }],
    }).success,
    true
  );

  assert.equal(
    studyMutationSchema.safeParse({
      operation: "upsert_artifact",
      clientMutationId: "11111111-1111-4111-8111-111111111111",
      payload: {
        id: "33333333-3333-4333-8333-333333333333",
        curriculumSubjectId: null,
        notebookId: "44444444-4444-4444-8444-444444444444",
        artifactType: "mind_map",
        title: "Mapa · Redes",
        payload: { rootTitle: "Redes", branches: [] },
        sourceIds: ["n1"],
      },
    }).success,
    true
  );

  assert.equal(
    studyMutationSchema.safeParse({
      operation: "upsert_notebook",
      clientMutationId: "11111111-1111-4111-8111-111111111111",
      payload: {
        id: "44444444-4444-4444-8444-444444444444",
        title: "Proyecto Galileo",
        icon: "rocket",
        curriculumSubjectId: null,
      },
    }).success,
    true
  );

  assert.equal(
    studyMutationSchema.safeParse({
      operation: "delete_notebook",
      clientMutationId: "11111111-1111-4111-8111-111111111111",
      payload: {
        id: "44444444-4444-4444-8444-444444444444",
      },
    }).success,
    true
  );
});

test("Mapa de constancia 2D/3D: modelo semanal, tema dinámico y proyección isométrica", () => {
  const baseMetrics = computeStudyZoneMetrics({
    sessions: [
      {
        id: "s-today",
        curriculumSubjectId: "sub-1",
        mode: "pomodoro",
        durationMinutes: 50,
        focusGoal: "Repaso final",
        ambientSound: "rain",
        startedAt: "2026-12-14T14:00:00.000Z",
        completedAt: "2026-12-14T14:50:00.000Z",
      },
      {
        id: "s-prev",
        curriculumSubjectId: "sub-1",
        mode: "pomodoro",
        durationMinutes: 25,
        focusGoal: "Ejercicios",
        ambientSound: "none",
        startedAt: "2026-12-13T16:00:00.000Z",
        completedAt: "2026-12-13T16:25:00.000Z",
      },
    ],
    tasks: [],
    flashcards: [],
    subjects: [],
    todayIso: "2026-12-14",
    heatmapDaysCount: 126,
  });

  // 2026-12-14 es lunes (dow = 1)
  const monModel = buildStudySkylineModel(baseMetrics.heatmapDays, 1);
  assert.equal(monModel.cells.length, 126);
  assert.equal(monModel.rows, 7);
  assert.ok(monModel.weeks >= 18 && monModel.weeks <= 19);
  assert.equal(monModel.rowLabels[0], "Lun");
  assert.equal(monModel.activeDaysCount, 2);
  const lastMonCell = monModel.cells[monModel.cells.length - 1];
  assert.equal(lastMonCell?.dateIso, "2026-12-14");
  assert.equal(lastMonCell?.isToday, true);
  assert.equal(lastMonCell?.row, 0);
  for (const c of monModel.cells) {
    assert.ok(c.row >= 0 && c.row <= 6);
    const dow = new Date(`${c.dateIso}T12:00:00Z`).getUTCDay();
    assert.equal(c.row, (dow + 6) % 7);
  }
  for (let i = 1; i < monModel.months.length; i++) {
    assert.notEqual(monModel.months[i]?.label, monModel.months[i - 1]?.label);
  }

  // Con weekStart = 0 (domingo primero), 2026-12-14 (lunes) debe caer en row = 1
  const sunModel = buildStudySkylineModel(baseMetrics.heatmapDays, 0);
  assert.equal(sunModel.cells.length, 126);
  assert.equal(sunModel.rowLabels[0], "Dom");
  const sunToday = sunModel.cells.find((c) => c.dateIso === "2026-12-14");
  assert.equal(sunToday?.row, 1);
  assert.equal(sunToday?.isToday, true);

  // Tema dinámico claro/oscuro + fallback seguro
  const lightTheme = buildStudySkylineTheme("#1d7347", false);
  const darkTheme = buildStudySkylineTheme("#1d7347", true);
  const fallbackTheme = buildStudySkylineTheme("invalido", false);
  assert.equal(lightTheme.swatches.length, 5);
  assert.equal(darkTheme.swatchCss.length, 5);
  assert.equal(fallbackTheme.swatchCss.length, 5);
  for (const rgb of [...lightTheme.swatches, ...darkTheme.swatches]) {
    assert.ok(rgb.every((ch) => Number.isFinite(ch) && ch >= 0 && ch <= 255));
  }

  // Altura, cámara y proyección 2D vs 3D
  const h0 = barHeight(0, 100);
  const h25 = barHeight(25, 100);
  const h90 = barHeight(90, 100);
  assert.ok(h0 < h25 && h25 < h90);

  const cam2d = camera(0);
  const cam3d = camera(1);
  assert.ok(Math.abs(cam2d.sn) < 1e-6 && Math.abs(cam2d.ce) < 1e-6);
  assert.ok(cam3d.sn > 0 && cam3d.ce > 0);

  const p2d = project(cam2d, 5, 3, 2);
  const p3d = project(cam3d, 5, 3, 2);
  assert.ok(p2d.every(Number.isFinite));
  assert.ok(p3d.every(Number.isFinite));
  assert.ok(p3d[1] < project(cam3d, 5, 3, 0)[1]);
  assert.equal(riseAt(1, 17, 18, 6, 7), 1);
});
