"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUpRight,
  Award,
  BookOpen,
  Calendar,
  CalendarClock,
  Clock,
  GraduationCap,
  Plus,
  QrCode,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { StudentMedalsStrip } from "@/components/estudiante/StudentMedalsStrip";
import { StudentSchedulePanel } from "@/components/estudiante/StudentSchedulePanel";
import { TodaySchoolPulseCard } from "@/components/estudiante/TodaySchoolPulseCard";
import { StudyHomePulseCard } from "@/components/estudiante/estudio/StudyHomePulseCard";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { StudentDashboardData } from "@/features/estudiante/dashboard-data";
import type { StudentCarnetTokenPayload } from "@/features/estudiante/student-actions";
import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import { formatVenezuelanCedulaDisplay } from "@/lib/validators/auth";
import type { SchoolAnnouncementItem } from "@/lib/validators/bulletin";
import type { StudyHomePulseData } from "@/lib/validators/study-zone";
import { useAccentTheme } from "./AccentThemeContext";
import {
  AppCard,
  AppCardTitle,
  AppChip,
  AppGradeCurveChart,
  AppMagneticButton,
  AppPillBarsChart,
  AppProgressGauge,
  AppSegmented,
  AppStatCard,
  AppSwirlCard,
  AppViewHead,
  AppViewMotion,
  E_IN,
  E_OUT,
  rowV,
  type GradeCurvePoint,
  type PillBarDatum,
} from "./AppPrimitives";

const BellistaBulletinCardFan = dynamic(
  () =>
    import("@/components/cartelera/BellistaBulletinCardFan").then(
      (m) => m.BellistaBulletinCardFan
    ),
  {
    loading: () => (
      <Skeleton className="h-[260px] w-full rounded-[20px] bg-card" />
    ),
  }
);

const StudentFullCalendarDialog = dynamic(
  () =>
    import("@/components/estudiante/StudentFullCalendarDialog").then(
      (m) => m.StudentFullCalendarDialog
    ),
  {
    loading: () => (
      <Skeleton className="h-10 w-full rounded-full bg-muted" />
    ),
  }
);

const StudentCarnetView = dynamic(
  () =>
    import("@/components/qr/StudentCarnetView").then(
      (m) => m.StudentCarnetView
    ),
  {
    loading: () => (
      <div className="siga-surface flex min-h-[340px] flex-col gap-4 rounded-[20px] p-6">
        <Skeleton className="h-7 w-48 rounded-full" />
        <Skeleton className="h-52 w-full rounded-[16px]" />
      </div>
    ),
  }
);

export type StudentPortalTab = "resumen" | "horario" | "carnet";

export interface StudentDashboardViewProps {
  profile: DashboardUserProfile;
  data: StudentDashboardData;
  bulletinHighlights?: SchoolAnnouncementItem[];
  bulletinSlot?: React.ReactNode;
  initialCarnetToken?: StudentCarnetTokenPayload | null;
  initialCarnetError?: string | null;
  /** Fecha actual ISO (`YYYY-MM-DD`) en zona America/Caracas calculada en servidor. */
  todayIso: string;
  /** Saludo contextual ("Buenos días" | "Buenas tardes" | "Buenas noches"). */
  greeting?: string;
  /** Pestaña inicial (`resumen` | `horario` | `carnet`). */
  initialTab?: StudentPortalTab;
  /** Indica si el alumno acaba de vincular su Google Workspace `@etcandresbello.org`. */
  justLinkedWorkspace?: boolean;
  /** Pulso compacto de la Zona de Estudio Offline (racha, semana, tarjetas). */
  studyPulse?: StudyHomePulseData | null;
}

const WEEKDAY_LETTERS_MON = ["L", "M", "M", "J", "V", "S", "D"];
const WEEKDAY_LETTERS_SUN = ["D", "L", "M", "M", "J", "V", "S"];
const WEEKDAY_FULL_MON = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
];
const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];
const FULL_WEEKDAYS = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];

function buildWeekDays(todayIso: string, weekStart: 0 | 1) {
  const [y, m, d] = todayIso.split("-").map(Number);
  const anchor = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  const jsDay = anchor.getUTCDay();
  const offset =
    weekStart === 1 ? (jsDay === 0 ? -6 : 1 - jsDay) : -jsDay;
  const letters = weekStart === 1 ? WEEKDAY_LETTERS_MON : WEEKDAY_LETTERS_SUN;

  return Array.from({ length: 7 }, (_, idx) => {
    const dt = new Date(anchor);
    dt.setUTCDate(anchor.getUTCDate() + offset + idx);
    const iso = dt.toISOString().slice(0, 10);
    return {
      iso,
      letter: letters[idx] ?? "",
      dayNumber: dt.getUTCDate(),
      isToday: iso === todayIso,
    };
  });
}

function formatEvaluationDate(iso: string): string {
  const [, month, day] = iso.split("-");
  const monthIdx = Number(month) - 1;
  const monthShort = (MONTH_NAMES[monthIdx] ?? "").slice(0, 3);
  return `${day} ${monthShort}`;
}

export function StudentDashboardView({
  profile,
  data,
  bulletinHighlights = [],
  bulletinSlot,
  initialCarnetToken = null,
  initialCarnetError = null,
  todayIso,
  greeting = "Bienvenido",
  initialTab = "resumen",
  justLinkedWorkspace = false,
  studyPulse = null,
}: StudentDashboardViewProps) {
  const router = useRouter();
  const { weekStart } = useAccentTheme();
  const [activeTab, setActiveTab] =
    React.useState<StudentPortalTab>(initialTab);
  const [barMode, setBarMode] = React.useState<"week" | "subjects">(() =>
    data.subjectsSummary.length >= 4 ? "subjects" : "week"
  );
  const [curveMode, setCurveMode] = React.useState<"moments" | "subjects">(
    "moments"
  );

  const prevInitialTabRef = React.useRef<StudentPortalTab>(initialTab);
  React.useEffect(() => {
    if (prevInitialTabRef.current !== initialTab) {
      prevInitialTabRef.current = initialTab;
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const [carnetToken, setCarnetToken] =
    React.useState<StudentCarnetTokenPayload | null>(initialCarnetToken);
  const [carnetDeadlineMs, setCarnetDeadlineMs] = React.useState<number | null>(
    () => {
      if (!initialCarnetToken) return null;
      const issuedMs = Date.parse(initialCarnetToken.issuedAt);
      const expiresMs = Date.parse(initialCarnetToken.expiresAt);
      const durationMs =
        Number.isFinite(issuedMs) &&
        Number.isFinite(expiresMs) &&
        expiresMs > issuedMs
          ? expiresMs - issuedMs
          : Math.max(30, initialCarnetToken.ttlSeconds || 120) * 1000;
      return Date.now() + durationMs;
    }
  );

  const enrollmentFingerprint = `${data.schoolYearName ?? ""}|${data.mencionName ?? ""}|${data.gradeYear ?? ""}|${data.sectionLetter ?? ""}`;
  const prevEnrollmentFingerprintRef = React.useRef(enrollmentFingerprint);
  React.useEffect(() => {
    if (prevEnrollmentFingerprintRef.current === enrollmentFingerprint) return;
    prevEnrollmentFingerprintRef.current = enrollmentFingerprint;
    setCarnetToken(null);
    setCarnetDeadlineMs(null);
    setBarMode(data.subjectsSummary.length >= 4 ? "subjects" : "week");
  }, [enrollmentFingerprint, data.subjectsSummary.length]);

  const handleCarnetTokenIssued = React.useCallback(
    (payload: StudentCarnetTokenPayload, nextDeadlineMs: number) => {
      setCarnetToken(payload);
      setCarnetDeadlineMs(nextDeadlineMs);
    },
    []
  );

  const handleTabChange = React.useCallback((nextTab: StudentPortalTab) => {
    setActiveTab(nextTab);
    try {
      const nextUrl = new URL(window.location.href);
      if (nextTab === "resumen") {
        nextUrl.searchParams.delete("tab");
      } else {
        nextUrl.searchParams.set("tab", nextTab);
      }
      window.history.replaceState(null, "", nextUrl.toString());
    } catch {
      // Ignorar si history API está restringida.
    }
  }, []);

  React.useEffect(() => {
    if (justLinkedWorkspace) {
      toast.success(
        "Cuenta @etcandresbello.org vinculada. Portal estudiantil desbloqueado."
      );
    }
  }, [justLinkedWorkspace]);

  const [y, m, d] = todayIso.split("-").map(Number);
  const todayDate = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  const todayDayNum = String(todayDate.getUTCDate()).padStart(2, "0");
  const todayWeekday = FULL_WEEKDAYS[todayDate.getUTCDay()] ?? "";
  const todayMonthName = MONTH_NAMES[todayDate.getUTCMonth()] ?? "";
  const todayMonthYear = `${todayMonthName} ${todayDate.getUTCFullYear()}`;
  const weekStrip = React.useMemo(
    () => buildWeekDays(todayIso, weekStart),
    [todayIso, weekStart]
  );

  const [selectedDayIso, setSelectedDayIso] = React.useState<string | null>(
    null
  );

  const gradedSubjectsCount = React.useMemo(
    () =>
      data.subjectsSummary.filter(
        (s) => s.finalNumeric !== null || s.finalLiteral !== null
      ).length,
    [data.subjectsSummary]
  );

  const upcomingSubjectNames = React.useMemo(
    () => new Set(data.upcomingEvaluations.map((ev) => ev.subjectName)),
    [data.upcomingEvaluations]
  );

  const inProgressSubjectsCount = React.useMemo(
    () =>
      data.subjectsSummary.filter(
        (s) =>
          s.finalNumeric === null &&
          s.finalLiteral === null &&
          upcomingSubjectNames.has(s.subjectName)
      ).length,
    [data.subjectsSummary, upcomingSubjectNames]
  );

  const pendingSubjectsCount = Math.max(
    0,
    data.enrolledSubjectsCount - gradedSubjectsCount - inProgressSubjectsCount
  );

  // 7 barras semanales L–D (carga real de bloques de horario + eventos calendario por día)
  const weeklyBars = React.useMemo<PillBarDatum[]>(() => {
    const blocksByDay = new Map<number, number>();
    for (const blk of data.scheduleBlocks) {
      blocksByDay.set(blk.dayOfWeek, (blocksByDay.get(blk.dayOfWeek) ?? 0) + 1);
    }
    const eventsByDay = new Map<number, number>();
    for (const ev of data.calendarEvents) {
      const [ey, em, ed] = ev.dateIso.split("-").map(Number);
      const dt = new Date(Date.UTC(ey ?? 2026, (em ?? 1) - 1, ed ?? 1));
      const js = dt.getUTCDay();
      const dow = js === 0 ? 7 : js;
      eventsByDay.set(dow, (eventsByDay.get(dow) ?? 0) + 1);
    }

    const counts = [1, 2, 3, 4, 5, 6, 7].map(
      (dow) => (blocksByDay.get(dow) ?? 0) + (eventsByDay.get(dow) ?? 0)
    );
    const maxCount = Math.max(1, ...counts);

    return [1, 2, 3, 4, 5, 6, 7].map((dow, idx) => {
      const blocks = blocksByDay.get(dow) ?? 0;
      const events = eventsByDay.get(dow) ?? 0;
      const total = blocks + events;
      const isWeekend = dow >= 6;
      const heightPct =
        total > 0
          ? Math.max(36, Math.round((total / maxCount) * 94))
          : isWeekend
            ? 32
            : 46;
      const kind: PillBarDatum["kind"] =
        total === 0
          ? "plan"
          : total === maxCount
            ? "dark"
            : idx % 2 === 0
              ? "mid"
              : "light";
      const label = WEEKDAY_FULL_MON[idx] ?? "";
      const detail =
        total > 0
          ? `${label}: ${blocks} clase(s)${events > 0 ? ` · ${events} eval.` : ""}`
          : isWeekend
            ? `${label}: Repaso autónomo`
            : `${label}: Sin bloques cargados`;
      return {
        key: `day-${dow}`,
        short: WEEKDAY_LETTERS_MON[idx] ?? "",
        fullLabel: label,
        heightPct,
        tooltipText: detail,
        kind,
      };
    });
  }, [data.calendarEvents, data.scheduleBlocks]);

  // Barras por asignatura (escala 1–20 MPPE)
  const subjectBars = React.useMemo<PillBarDatum[]>(() => {
    return data.subjectsSummary.slice(0, 7).map((subj, idx) => {
      const hasNumeric = typeof subj.finalNumeric === "number";
      const heightPct = hasNumeric
        ? Math.max(24, Math.round((subj.finalNumeric! / 20) * 100))
        : subj.finalLiteral
          ? 76
          : 52;
      const kind: PillBarDatum["kind"] =
        !hasNumeric && !subj.finalLiteral
          ? "plan"
          : hasNumeric && subj.finalNumeric! >= 16
            ? "dark"
            : idx % 2 === 0
              ? "mid"
              : "light";
      const tooltipText = hasNumeric
        ? `${subj.subjectName}: ${subj.finalNumeric!.toFixed(1)} / 20`
        : subj.finalLiteral
          ? `${subj.subjectName}: Literal ${subj.finalLiteral}`
          : `${subj.subjectName}: Pendiente`;
      return {
        key: subj.curriculumSubjectId,
        short: subj.subjectCode.slice(0, 4).toUpperCase(),
        fullLabel: subj.subjectName,
        heightPct,
        tooltipText,
        kind,
      };
    });
  }, [data.subjectsSummary]);

  // Serie de Curva de Rendimiento MPPE 1–20 (Momentos I–III o Asignaturas)
  const momentCurvePoints = React.useMemo<GradeCurvePoint[]>(() => {
    const out: GradeCurvePoint[] = [];
    const sortedMoments = [...data.momentos].sort(
      (a, b) => a.momentNumber - b.momentNumber
    );
    for (const mom of sortedMoments) {
      const rows = data.momentGradesByNumber[mom.momentNumber] ?? [];
      const nums = rows
        .map((r) => r.finalNumeric)
        .filter((v): v is number => typeof v === "number");
      if (nums.length > 0) {
        const avg = nums.reduce((acc, n) => acc + n, 0) / nums.length;
        out.push({
          label: `M${mom.momentNumber}`,
          subtitle: `${mom.name} (${nums.length} eval.)`,
          value: Number(avg.toFixed(1)),
        });
      }
    }
    if (out.length === 0 && data.averageGrade !== null) {
      out.push({
        label: `M${data.activeMomentNumber ?? 1}`,
        subtitle: data.activeMomentName ?? "Momento actual",
        value: data.averageGrade,
      });
    }
    return out;
  }, [
    data.activeMomentName,
    data.activeMomentNumber,
    data.averageGrade,
    data.momentGradesByNumber,
    data.momentos,
  ]);

  const subjectCurvePoints = React.useMemo<GradeCurvePoint[]>(() => {
    return data.subjectsSummary
      .filter((s) => typeof s.finalNumeric === "number")
      .map((s) => ({
        label: s.subjectCode.slice(0, 4).toUpperCase(),
        subtitle: s.subjectName,
        value: s.finalNumeric!,
      }));
  }, [data.subjectsSummary]);

  const activeCurvePoints =
    curveMode === "moments" ? momentCurvePoints : subjectCurvePoints;

  const filteredEvaluations = React.useMemo(() => {
    if (!selectedDayIso) return data.upcomingEvaluations;
    return data.upcomingEvaluations.filter(
      (ev) => ev.scheduledDate === selectedDayIso
    );
  }, [data.upcomingEvaluations, selectedDayIso]);

  const enrollmentSubtitle = data.hasEnrollment
    ? `${data.gradeYear}.º Año · ${data.mencionName ?? "Mención"} · Sección ${data.sectionLetter ?? "—"}`
    : "Matrícula pendiente por asignar";

  return (
    <div className="flex flex-col gap-5 pb-6">
      <AppViewHead
        id="siga-h-estudiante"
        title={`${greeting}, ${profile.firstName}`}
        sub={
          <>
            {todayWeekday}, {Number(todayDayNum)} de{" "}
            {todayMonthName.toLowerCase()} · {enrollmentSubtitle}
            {data.schoolYearName ? ` · ${data.schoolYearName}` : ""}
          </>
        }
        badge={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1 text-xs font-semibold text-[var(--fy-text)] shadow-[var(--fy-shadow)]">
            <GraduationCap className="size-3.5" aria-hidden="true" />
            <span>
              {data.activeMomentName ?? "Momento Pedagógico por definir"}
            </span>
          </span>
        }
      >
        <AppMagneticButton variant="primary" href="/estudiante/asignaturas">
          <BookOpen className="size-[18px]" aria-hidden="true" />
          Asignaturas
        </AppMagneticButton>
        <AppMagneticButton
          variant="ghost"
          onClick={() =>
            handleTabChange(activeTab === "carnet" ? "resumen" : "carnet")
          }
        >
          <QrCode className="size-[18px]" aria-hidden="true" />
          {activeTab === "carnet" ? "Ver Resumen" : "Carnet QR"}
        </AppMagneticButton>
      </AppViewHead>

      {/* Selector de pestañas píldora estilo Fernly */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AppSegmented<StudentPortalTab>
          id="siga-student-tabs"
          label="Vistas del portal estudiantil"
          value={activeTab}
          onChange={handleTabChange}
          options={[
            { id: "resumen", label: "Resumen y Analítica", icon: Award },
            { id: "horario", label: "Horario Escolar", icon: CalendarClock },
            { id: "carnet", label: "Carnet QR", icon: QrCode },
          ]}
        />
        <span className="px-1 text-[13px] text-muted-foreground">
          <b className="font-semibold text-foreground">{gradedSubjectsCount}</b>{" "}
          de{" "}
          <b className="font-semibold text-foreground">
            {data.enrolledSubjectsCount}
          </b>{" "}
          asignaturas evaluadas
        </span>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {activeTab === "resumen" ? (
          <motion.div
            key="tab-resumen"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.25 } }}
            exit={{ opacity: 0, y: -8, transition: { duration: 0.18, ease: E_IN } }}
            className="flex flex-col gap-5"
          >
            {/* Grilla Bento principal orquestada con staggerChildren fiel a Fernly */}
            <AppViewMotion className="siga-bento-grid">
              <AppStatCard
                area="s1"
                hero
                title="Promedio del Momento"
                value={data.averageGrade}
                decimals
                fallbackText="—"
                trendBadge={
                  data.averageGrade !== null ? "Consolidado" : "Sin notas"
                }
                trendPositive={
                  data.averageGrade !== null && data.averageGrade >= 10
                }
                note="Escala MPPE 1–20"
                href="/estudiante/asignaturas"
                actionLabel="Ver asignaturas y calificaciones"
              />

              <AppStatCard
                area="s2"
                title="Asistencia"
                value={data.attendancePercent}
                suffix="%"
                fallbackText="—"
                trendBadge={
                  data.attendancePercent !== null
                    ? data.attendancePercent >= 75
                      ? "Óptima"
                      : "En alerta"
                    : "En espera"
                }
                trendPositive={
                  data.attendancePercent !== null
                    ? data.attendancePercent >= 75
                    : undefined
                }
                note={
                  data.attendanceSessionsCount > 0
                    ? `${data.attendanceSessionsCount} pases · Meta ≥75%`
                    : "Sin pases · Meta ≥75%"
                }
                href="/estudiante/asistencia"
                actionLabel="Abrir centro de asistencia"
              />

              <AppStatCard
                area="s3"
                title="Asignaturas"
                value={data.enrolledSubjectsCount}
                fallbackText="0"
                trendBadge={
                  data.enrolledSubjectsCount > 0
                    ? `${gradedSubjectsCount}/${data.enrolledSubjectsCount} eval.`
                    : "Sin malla"
                }
                trendPositive={gradedSubjectsCount > 0}
                note={
                  data.mencionName
                    ? `Pensum ${data.mencionName}`
                    : "Malla curricular pendiente"
                }
                href="/estudiante/asignaturas"
                actionLabel="Abrir asignaturas y pensum"
              />

              <AppStatCard
                area="s4"
                title="En gestión"
                value={data.activeLoansAndRequestsCount}
                fallbackText="0"
                trendBadge={
                  data.activeLoansAndRequestsCount > 0 ? "En curso" : "Al día"
                }
                trendPositive={data.activeLoansAndRequestsCount === 0}
                note="Trámites y constancias"
                href="/estudiante/tramites"
                actionLabel="Abrir trámites y constancias"
              />

              {/* Gráfico de barras píldora con selector Semana (7 barras) / Asignaturas */}
              <AppPillBarsChart
                area="an"
                title={
                  barMode === "week"
                    ? "Actividad Semanal Escolar"
                    : "Rendimiento por Asignatura"
                }
                subtitle={
                  barMode === "week"
                    ? "Clases y evaluaciones L–D (tramado = libre)"
                    : "Escala 1–20 MPPE (tramado = pendiente)"
                }
                items={barMode === "week" ? weeklyBars : subjectBars}
                headerAction={
                  <div
                    role="group"
                    aria-label="Modo del gráfico de barras"
                    className="inline-flex rounded-full bg-muted p-0.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => setBarMode("week")}
                      className={cn(
                        "cursor-pointer rounded-full px-2.5 py-1 font-medium transition-colors",
                        barMode === "week"
                          ? "siga-primary text-white"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Semana
                    </button>
                    <button
                      type="button"
                      onClick={() => setBarMode("subjects")}
                      className={cn(
                        "cursor-pointer rounded-full px-2.5 py-1 font-medium transition-colors",
                        barMode === "subjects"
                          ? "siga-primary text-white"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Materias
                    </button>
                  </div>
                }
                emptyMessage="Tus asignaturas del año aparecerán graficadas aquí al asignarse tu matrícula."
              />

              {/* Tarjeta Agenda Semanal y Próximas Evaluaciones */}
              <AppCard
                area="re"
                lift
                className="flex flex-col"
                label="Agenda y próximas evaluaciones"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <AppCardTitle>Agenda Semanal</AppCardTitle>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {todayMonthYear} · {data.upcomingEvaluations.length} eventos
                    </p>
                  </div>
                  {selectedDayIso ? (
                    <button
                      type="button"
                      onClick={() => setSelectedDayIso(null)}
                      className="siga-focus cursor-pointer rounded-full bg-[var(--fy-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--fy-text)]"
                    >
                      Ver todos
                    </button>
                  ) : (
                    <span className="grid size-9 place-items-center rounded-full bg-muted text-[var(--fy-text)]">
                      <Calendar className="size-4" aria-hidden="true" />
                    </span>
                  )}
                </div>

                <div
                  role="group"
                  aria-label="Filtrar evaluaciones por día de la semana"
                  className="mt-4 grid grid-cols-7 gap-1 rounded-[14px] bg-muted p-1 text-center"
                >
                  {weekStrip.map((day) => {
                    const isSelected = selectedDayIso === day.iso;
                    const isHighlighted =
                      isSelected || (!selectedDayIso && day.isToday);
                    return (
                      <button
                        key={day.iso}
                        type="button"
                        onClick={() =>
                          setSelectedDayIso((prev) =>
                            prev === day.iso ? null : day.iso
                          )
                        }
                        aria-pressed={isSelected}
                        aria-current={day.isToday ? "date" : undefined}
                        className={cn(
                          "siga-focus flex cursor-pointer flex-col items-center justify-center rounded-[10px] py-1.5 transition-colors",
                          isHighlighted
                            ? "siga-primary text-white"
                            : "text-muted-foreground hover:bg-card hover:text-foreground"
                        )}
                      >
                        <span className="text-[10px] font-medium">
                          {day.letter}
                        </span>
                        <span className="mt-0.5 text-xs font-semibold tabular-nums">
                          {day.dayNumber}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3.5 flex-1">
                  {filteredEvaluations.length === 0 ? (
                    <div className="flex items-center gap-3 rounded-[14px] bg-muted px-3.5 py-3.5">
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-card text-[var(--fy-text)]">
                        <Clock className="size-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground">
                          {selectedDayIso
                            ? `Sin evaluaciones el ${formatEvaluationDate(selectedDayIso)}`
                            : "Agenda despejada esta semana"}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                          Las evaluaciones programadas aparecerán aquí.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <ul className="flex min-w-0 flex-col gap-2">
                      {filteredEvaluations.slice(0, 3).map((ev) => (
                        <li
                          key={ev.id}
                          className="flex min-w-0 items-center justify-between gap-2.5 rounded-[12px] bg-muted px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold text-foreground">
                              {ev.title}
                            </p>
                            <p className="truncate text-[11.5px] text-muted-foreground">
                              {formatEvaluationDate(ev.scheduledDate)} ·{" "}
                              {ev.subjectName}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-[var(--fy-soft)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--fy-text)]">
                            {ev.weightPercent}%
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="mt-4">
                  <StudentFullCalendarDialog
                    events={data.calendarEvents}
                    todayIso={todayIso}
                    schoolYearName={data.schoolYearName}
                  />
                </div>
              </AppCard>

              {/* Columna lateral derecha: Asignaturas + Pulso vivo Swirl */}
              <div className="siga-side">
                <AppCard
                  area="pr"
                  lift
                  className="siga-grow flex flex-col"
                  label="Asignaturas del período"
                >
                  <div className="flex items-center justify-between gap-3">
                    <AppCardTitle>Asignaturas</AppCardTitle>
                    <AppChip
                      icon={Plus}
                      onClick={() => router.push("/estudiante/asignaturas")}
                    >
                      Ver todas
                    </AppChip>
                  </div>

                  {data.subjectsSummary.length === 0 ? (
                    <p className="mt-4 rounded-[14px] bg-muted p-4 text-[13px] text-muted-foreground">
                      Sin asignaturas inscritas en este período todavía.
                    </p>
                  ) : (
                    <ul className="siga-scroll mt-4 flex min-h-0 flex-1 max-h-[340px] xl:max-h-[480px] min-w-0 flex-col gap-2 overflow-y-auto overscroll-contain pr-1">
                      {data.subjectsSummary.map((s, i) => {
                        const gradeLabel =
                          s.finalNumeric !== null
                            ? `${s.finalNumeric.toFixed(1)}/20`
                            : s.finalLiteral
                              ? `Lit. ${s.finalLiteral}`
                              : "Pendiente";
                        const approved =
                          (s.finalNumeric !== null && s.finalNumeric >= 10) ||
                          (s.finalLiteral !== null && s.finalLiteral !== "E");
                        const failed =
                          (s.finalNumeric !== null && s.finalNumeric < 10) ||
                          s.finalLiteral === "E";

                        return (
                          <motion.li
                            key={s.curriculumSubjectId}
                            custom={i}
                            variants={rowV}
                            initial="hidden"
                            animate="show"
                          >
                            <Link
                              href={`/estudiante/asignaturas/${encodeURIComponent(s.subjectCode)}`}
                              className="siga-focus group flex items-center gap-3 rounded-[12px] p-2 transition-colors hover:bg-muted"
                            >
                              <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-[var(--fy-soft)] text-[10.5px] font-bold text-[var(--fy-text)]">
                                {s.subjectCode.slice(0, 3).toUpperCase()}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[14px] font-medium text-foreground group-hover:text-[var(--fy-text)]">
                                  {s.subjectName}
                                </span>
                                <span className="block text-[11.5px] text-[var(--fy-faint)]">
                                  {s.gradingScale === "LITERAL_A_E"
                                    ? "Escala Literal A–E"
                                    : "Escala MPPE 1–20"}
                                </span>
                              </span>
                              <span
                                className={cn(
                                  "shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                                  approved
                                    ? "bg-[var(--fy-soft)] text-[var(--fy-text)]"
                                    : failed
                                      ? "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]"
                                      : "bg-muted text-muted-foreground"
                                )}
                              >
                                {gradeLabel}
                              </span>
                            </Link>
                          </motion.li>
                        );
                      })}
                    </ul>
                  )}

                  {/* Pie informativo de matrícula (equilibra visualmente cuando hay pocas materias, ej. 6.º Año) */}
                  <div className="mt-auto pt-4">
                    <div className="grid gap-1.5 rounded-[14px] bg-muted p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Mención</span>
                        <span className="font-semibold text-foreground">
                          {data.mencionName ?? "Por asignar"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Sección</span>
                        <span className="font-semibold text-foreground">
                          {data.gradeYear
                            ? `${data.gradeYear}.º Año · ${data.sectionLetter ?? "—"}`
                            : "—"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Evaluadas</span>
                        <span className="font-semibold tabular-nums text-[var(--fy-text)]">
                          {gradedSubjectsCount} / {data.enrolledSubjectsCount}
                        </span>
                      </div>
                    </div>
                  </div>
                </AppCard>

                {/* Pulso de la jornada dentro de tarjeta Swirl compacta */}
                <AppSwirlCard
                  area="tr"
                  label="Pulso de la jornada escolar"
                  className="justify-between"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-white">
                      Jornada de Hoy
                    </h2>
                    <button
                      type="button"
                      onClick={() => handleTabChange("horario")}
                      aria-label="Abrir horario escolar"
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11.5px] font-medium text-white transition-colors hover:bg-white/24"
                    >
                      <span>Horario</span>
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <TodaySchoolPulseCard
                    scheduleBlocks={data.scheduleBlocks}
                    teacherAbsenceAlerts={data.teacherAbsenceAlerts}
                    todayIso={todayIso}
                    canOpenAttendanceHub={
                      profile.accessTier === "verified_workspace"
                    }
                    compact
                  />
                </AppSwirlCard>
              </div>

              {/* Logros y Desempeño (filas compactas estilo Team Collaboration de Fernly) */}
              <AppCard
                area="tm"
                lift
                className="flex flex-col gap-3.5"
                label="Logros y seguimiento reglamentario"
              >
                <div className="flex items-center justify-between gap-2">
                  <AppCardTitle>Logros y Desempeño</AppCardTitle>
                  <AppChip href="/estudiante/historial">Historial</AppChip>
                </div>

                <StudentMedalsStrip medals={data.medals} embedded />

                {data.pendingSubjects.length > 0 ? (
                  <div className="border-t border-border pt-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="text-[13px] font-semibold text-foreground">
                        Materias Pendientes (Hasta 4 Momentos)
                      </p>
                      <Badge variant="secondary" className="tabular-nums">
                        {data.pendingSubjects.length}
                      </Badge>
                    </div>
                    <div className="grid gap-1.5">
                      {data.pendingSubjects.map((attempt) => (
                        <div
                          key={attempt.id}
                          className="flex items-center justify-between gap-3 rounded-[12px] bg-muted px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-foreground">
                              {attempt.subjectName}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              Momento {attempt.attemptNumber}/4 ·{" "}
                              {attempt.examDate}
                            </p>
                          </div>
                          <span
                            className={cn(
                              "shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                              attempt.passed
                                ? "bg-[var(--fy-soft)] text-[var(--fy-text)]"
                                : "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]"
                            )}
                          >
                            {attempt.finalNumeric}/20 ·{" "}
                            {attempt.passed ? "Aprobada" : "Pendiente"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </AppCard>

              {/* Gauge Semicircular SVG — Progreso del Momento (centrado verticalmente sin espacio vacío) */}
              <AppCard
                area="pg"
                lift
                className="flex flex-col justify-between"
                label="Avance del momento pedagógico"
              >
                <div>
                  <AppCardTitle>Progreso del Momento</AppCardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Estado de cierre de tus asignaturas inscritas
                  </p>
                </div>

                <div className="my-auto py-3">
                  <AppProgressGauge
                    completed={gradedSubjectsCount}
                    inProgress={inProgressSubjectsCount}
                    pending={pendingSubjectsCount}
                    centerLabel="Lapso evaluado"
                    legend={{
                      completed: `Evaluadas (${gradedSubjectsCount})`,
                      inProgress: `En curso (${inProgressSubjectsCount})`,
                      pending: `Pendientes (${pendingSubjectsCount})`,
                    }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2">
                  <div className="rounded-[12px] bg-muted px-3 py-2 text-center">
                    <span className="block text-[11px] text-muted-foreground">
                      Promedio
                    </span>
                    <span className="mt-0.5 block text-[15px] font-semibold tabular-nums text-foreground">
                      {data.averageGrade !== null
                        ? `${data.averageGrade.toFixed(1)} / 20`
                        : "—"}
                    </span>
                  </div>
                  <div className="rounded-[12px] bg-muted px-3 py-2 text-center">
                    <span className="block text-[11px] text-muted-foreground">
                      Asistencia
                    </span>
                    <span className="mt-0.5 block text-[15px] font-semibold tabular-nums text-foreground">
                      {data.attendancePercent !== null
                        ? `${data.attendancePercent}%`
                        : "—"}
                    </span>
                  </div>
                </div>
              </AppCard>
            </AppViewMotion>

            {/* Curva de Rendimiento MPPE 1–20 (rescatada del diseño anterior en versión SVG ligera) */}
            <AppGradeCurveChart
              title="Evolución de Calificaciones (Escala MPPE 1–20)"
              subtitle="Línea punteada en 10 pts indica la nota mínima aprobatoria reglamentaria"
              points={activeCurvePoints}
              headerAction={
                <div
                  role="group"
                  aria-label="Agrupación de la curva de calificaciones"
                  className="inline-flex rounded-full bg-muted p-0.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => setCurveMode("moments")}
                    className={cn(
                      "cursor-pointer rounded-full px-2.5 py-1 font-medium transition-colors",
                      curveMode === "moments"
                        ? "siga-primary text-white"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Por Momentos
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurveMode("subjects")}
                    className={cn(
                      "cursor-pointer rounded-full px-2.5 py-1 font-medium transition-colors",
                      curveMode === "subjects"
                        ? "siga-primary text-white"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Por Materias
                  </button>
                </div>
              }
            />

            {/* Pulso compacto — Zona de Estudio Offline */}
            {studyPulse ? <StudyHomePulseCard pulse={studyPulse} /> : null}

            {/* Bloque destacado — La Cartelera Bellista */}
            {bulletinSlot !== undefined ? (
              bulletinSlot
            ) : bulletinHighlights && bulletinHighlights.length > 0 ? (
              <BellistaBulletinCardFan
                items={bulletinHighlights}
                variant="dashboard"
              />
            ) : null}
          </motion.div>
        ) : activeTab === "horario" ? (
          <motion.div
            key="tab-horario"
            initial={{ opacity: 0, y: 10 }}
            animate={{
              opacity: 1,
              y: 0,
              transition: { duration: 0.35, ease: E_OUT },
            }}
            exit={{ opacity: 0, y: -8, transition: { duration: 0.18, ease: E_IN } }}
          >
            <StudentSchedulePanel
              scheduleBlocks={data.scheduleBlocks}
              todayIso={todayIso}
              sectionLabel={enrollmentSubtitle}
              studentName={`${profile.firstName} ${profile.lastName}`}
              cedulaDisplay={formatVenezuelanCedulaDisplay(profile.cedula)}
              schoolYearName={data.schoolYearName}
              gradeYear={data.gradeYear}
              mencionName={data.mencionName}
              sectionLetter={data.sectionLetter}
            />
          </motion.div>
        ) : (
          <motion.div
            key="tab-carnet"
            initial={{ opacity: 0, y: 10 }}
            animate={{
              opacity: 1,
              y: 0,
              transition: { duration: 0.35, ease: E_OUT },
            }}
            exit={{ opacity: 0, y: -8, transition: { duration: 0.18, ease: E_IN } }}
          >
            <StudentCarnetView
              key={enrollmentFingerprint}
              profile={profile}
              initialToken={
                carnetToken &&
                (!carnetDeadlineMs || carnetDeadlineMs > Date.now() + 5000)
                  ? carnetToken
                  : null
              }
              initialDeadlineMs={carnetDeadlineMs}
              initialError={initialCarnetError}
              onTokenIssued={handleCarnetTokenIssued}
              embedded
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
