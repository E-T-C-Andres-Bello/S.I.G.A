"use client";

import Link from "next/link";
import { ArrowUpRight, Award, BarChart3, Calendar } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import type {
  CourseGradebookRowDto,
  CourseMomentFinalSummaryDto,
} from "@/features/aula-virtual/teacher-course-types";

interface CourseGradesTabProps {
  mode: "teacher" | "supervisor" | "student";
  gradingScale: "NUMERIC_1_20" | "LITERAL_A_E";
  gradebookItems: CourseGradebookRowDto[];
  momentFinals: CourseMomentFinalSummaryDto[];
}

const EVAL_TYPE_LABELS: Record<string, string> = {
  written_exam: "Prueba Escrita",
  practical_lab: "Laboratorio Práctico",
  lab_mention: "Práctica de Mención",
  project: "Proyecto Aplicado",
  workshop: "Taller / Guía",
  online_exam: "Examen en Línea",
  exam_online: "Examen en Línea",
  assignment: "Entrega Digital",
  classroom_activity: "Actividad en Aula",
};

function formatDateShort(iso: string | null): string {
  if (!iso) return "Por definir";
  const dt = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    dateStyle: "medium",
  }).format(dt);
}

export function CourseGradesTab({
  mode,
  gradingScale,
  gradebookItems,
  momentFinals,
}: CourseGradesTabProps) {
  const isStudent = mode === "student";

  // Agrupar por Momento Pedagógico
  const momentosMap = new Map<
    number,
    { momentoName: string; items: CourseGradebookRowDto[] }
  >();
  for (const item of gradebookItems) {
    const existing = momentosMap.get(item.momentoNumber);
    if (existing) {
      existing.items.push(item);
    } else {
      momentosMap.set(item.momentoNumber, {
        momentoName: item.momentoName,
        items: [item],
      });
    }
  }
  const momentoGroups = Array.from(momentosMap.entries()).sort(
    (a, b) => a[0] - b[0]
  );

  return (
    <section className="space-y-5 rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            {isStudent
              ? "Mis Calificaciones de la Asignatura"
              : "Resumen de Calificaciones del Curso"}
          </h2>
          <p className="text-xs text-muted-foreground">
            {isStudent
              ? "Sincronizado en tiempo real con tareas, exámenes en línea y evaluaciones presenciales."
              : "Consolidado de evaluaciones ponderadas por Momento Pedagógico y promedios de la sección."}
          </p>
        </div>

        {mode === "teacher" ? (
          <Link
            href="/docente/notas"
            className="siga-primary siga-focus inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
          >
            <span>Abrir Planilla Oficial Completa</span>
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        ) : null}
      </div>

      {/* Definitivas por momento para el estudiante */}
      {isStudent && momentFinals.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {momentFinals.map((mf) => (
            <div
              key={mf.momentoNumber}
              className="flex items-center justify-between rounded-[16px] border border-border bg-muted/40 px-4 py-3"
            >
              <div>
                <p className="text-[11px] font-medium text-muted-foreground">
                  {mf.momentoName}
                </p>
                <p className="mt-0.5 text-xs font-semibold text-foreground">
                  Definitiva de Corte
                </p>
              </div>
              <Badge className="rounded-full bg-[var(--fy-soft)] text-sm font-bold text-[var(--fy-text)] tabular-nums">
                <Award className="mr-1 size-3.5" aria-hidden="true" />
                {mf.finalNumeric !== null
                  ? `${mf.finalNumeric} / 20`
                  : mf.finalLiteral
                    ? `Literal ${mf.finalLiteral}`
                    : "—"}
              </Badge>
            </div>
          ))}
        </div>
      ) : null}

      {momentoGroups.length === 0 ? (
        <Empty className="rounded-[16px] border border-dashed border-border bg-muted/35 py-10">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BarChart3 aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle className="text-sm">
              Plan de evaluación aún sin ítems publicados
            </EmptyTitle>
            <EmptyDescription className="text-xs">
              Cuando se registren actividades en el plan ponderado de esta
              sección, aparecerán desglosadas aquí.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="space-y-5">
          {momentoGroups.map(([momentNum, group]) => {
            const totalWeight = group.items.reduce(
              (acc, it) => acc + it.weightPercent,
              0
            );
            return (
              <div
                key={momentNum}
                className="overflow-hidden rounded-[18px] border border-border"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/55 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Calendar
                      className="size-4 text-[var(--fy-text)]"
                      aria-hidden="true"
                    />
                    <h3 className="text-xs font-semibold text-foreground sm:text-sm">
                      {group.momentoName}
                    </h3>
                  </div>
                  <Badge
                    variant="outline"
                    className="rounded-full bg-card text-[11px] tabular-nums"
                  >
                    Ponderación acumulada: {totalWeight}%
                  </Badge>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border bg-muted/25 text-[11px] text-muted-foreground">
                        <th className="px-4 py-2.5 font-semibold">Evaluación</th>
                        <th className="px-3 py-2.5 font-semibold">Tipo</th>
                        <th className="px-3 py-2.5 font-semibold">Fecha</th>
                        <th className="px-3 py-2.5 text-right font-semibold">
                          Peso
                        </th>
                        <th className="px-4 py-2.5 text-right font-semibold">
                          {isStudent ? "Calificación" : "Promedio / Avance"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {group.items.map((item) => (
                        <tr
                          key={item.evaluationItemId}
                          className="transition-colors hover:bg-muted/25"
                        >
                          <td className="px-4 py-3 font-semibold text-foreground">
                            {item.title}
                          </td>
                          <td className="px-3 py-3 text-muted-foreground">
                            {EVAL_TYPE_LABELS[item.evaluationType] ??
                              "Actividad Evaluativa"}
                          </td>
                          <td className="px-3 py-3 text-muted-foreground tabular-nums">
                            {formatDateShort(item.scheduledDate)}
                          </td>
                          <td className="px-3 py-3 text-right font-medium tabular-nums">
                            {item.weightPercent}%
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            {isStudent ? (
                              item.myNumericScore !== null ? (
                                <Badge className="rounded-full bg-[var(--fy-soft)] font-semibold text-[var(--fy-text)]">
                                  {item.myNumericScore.toFixed(2)} /{" "}
                                  {item.maxPoints}
                                </Badge>
                              ) : item.myLiteralGrade ? (
                                <Badge className="rounded-full bg-[var(--fy-soft)] font-semibold text-[var(--fy-text)]">
                                  Literal {item.myLiteralGrade}
                                </Badge>
                              ) : (
                                <span className="text-muted-foreground">
                                  Por evaluar
                                </span>
                              )
                            ) : (
                              <div className="inline-flex items-center gap-2">
                                <span className="font-semibold text-foreground">
                                  {gradingScale === "NUMERIC_1_20" &&
                                  item.courseAverageScore !== null
                                    ? `${item.courseAverageScore.toFixed(1)} / 20`
                                    : "—"}
                                </span>
                                <span className="text-[11px] text-muted-foreground">
                                  ({item.gradedStudentsCount}/
                                  {item.totalStudentsCount})
                                </span>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
