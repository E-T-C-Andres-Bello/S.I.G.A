"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  Calendar,
  Clock,
  Cpu,
  FolderKanban,
  GraduationCap,
  LayoutGrid,
  LayoutList,
  List,
  Search,
  Sparkles,
  Star,
  UserCheck,
  Video,
} from "lucide-react";
import { cn } from "cn";
import {
  AulaVirtualParticleHero,
  type MoodleWorkspaceSection,
} from "@/components/aula-virtual/AulaVirtualParticleHero";
import { SocraticTutorView } from "@/components/aula-virtual/SocraticTutorView";
import {
  ROLE_HOME_PATH,
  ROLE_LABELS,
} from "@/components/dashboard/DashboardSidebar";
import {
  AdaptiveNavigationPill,
  type AdaptiveNavItem,
} from "@/components/ui/3d-adaptive-navigation-bar";
import { Badge } from "@/components/ui/badge";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import type {
  AulaVirtualCampusData,
  AulaVirtualCourseCardItem,
} from "@/features/aula-virtual/aula-virtual-data";
import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";

export interface AulaVirtualCampusViewProps {
  profile: DashboardUserProfile;
  data: AulaVirtualCampusData;
  initialSection?: MoodleWorkspaceSection;
}

type CourseFilterTab = "all" | "technical" | "general" | "starred";
type CourseSortMode = "recent" | "name" | "progress";
type CourseLayoutMode = "cards" | "summary" | "list";

const AULA_VIRTUAL_NAV_ITEMS: ReadonlyArray<
  AdaptiveNavItem<MoodleWorkspaceSection>
> = [
  { label: "Mis Cursos", id: "courses" },
  { label: "Tutor IA", id: "tutor" },
  { label: "Laboratorios", id: "labs" },
];

function formatShortDate(iso: string | null): string {
  if (!iso) return "Por definir";
  const dt = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    day: "2-digit",
    month: "short",
  }).format(dt);
}

function formatRelativeAccess(iso: string | null): string | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return null;
  const diffMin = Math.floor((Date.now() - ts) / 60_000);
  if (diffMin < 2) return "Hace instantes";
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `Hace ${diffH} h`;
  const diffD = Math.floor(diffH / 24);
  if (diffD < 7) return `Hace ${diffD} d`;
  return new Intl.DateTimeFormat("es-VE", {
    day: "2-digit",
    month: "short",
  }).format(new Date(ts));
}

function getCourseKey(course: AulaVirtualCourseCardItem): string {
  return (
    course.teacherAssignmentId ??
    `${course.curriculumSubjectId}-${course.sectionLabel ?? ""}`
  );
}

function buildCourseHref(
  roleMode: "student" | "staff",
  course: AulaVirtualCourseCardItem
): string {
  return roleMode === "staff" && course.teacherAssignmentId
    ? `/aula-virtual/${encodeURIComponent(course.subjectCode)}?asignacion=${encodeURIComponent(course.teacherAssignmentId)}`
    : `/aula-virtual/${encodeURIComponent(course.subjectCode)}`;
}

/**
 * Portada unificada del Aula Virtual (`/aula-virtual`) alineada al sistema sólido S.I.G.A.:
 * - Navbar superior con auto-ocultamiento suave hacia arriba cuando el puntero se aleja.
 * - Tres subsecciones independientes: Mis Cursos (Hero 3D compacto + cursos), Tutor IA (espacio completo) y Laboratorios.
 */
export function AulaVirtualCampusView({
  profile,
  data,
  initialSection = "courses",
}: AulaVirtualCampusViewProps) {
  const returnHref = ROLE_HOME_PATH[profile.primaryRole] ?? "/estudiante";
  const returnLabel = `Volver a S.I.G.A. (${ROLE_LABELS[profile.primaryRole]})`;

  const [activeSection, setActiveSection] =
    React.useState<MoodleWorkspaceSection>(initialSection);
  const [courseFilter, setCourseFilter] =
    React.useState<CourseFilterTab>("all");
  const [sortMode, setSortMode] = React.useState<CourseSortMode>("recent");
  const [layoutMode, setLayoutMode] = React.useState<CourseLayoutMode>("cards");
  const [searchTerm, setSearchTerm] = React.useState("");
  const [timelineFilter, setTimelineFilter] = React.useState<
    "upcoming" | "all"
  >("upcoming");
  const [starredCodes, setStarredCodes] = React.useState<string[]>([]);

  // Navbar auto-hide hacia arriba cuando el ratón no está cerca
  const [navVisible, setNavVisible] = React.useState(true);
  const navHoveredRef = React.useRef(false);
  const hideTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastScrollYRef = React.useRef(0);

  const favStorageKey = `siga-moodle-starred-v1-${profile.internalUserId}`;
  const layoutStorageKey = `siga-moodle-layout-v1-${profile.internalUserId}`;

  const clearHideTimer = React.useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleNavHide = React.useCallback(
    (delayMs = 600) => {
      clearHideTimer();
      hideTimerRef.current = setTimeout(() => {
        if (!navHoveredRef.current) {
          setNavVisible(false);
        }
      }, delayMs);
    },
    [clearHideTimer]
  );

  React.useEffect(() => {
    // Ocultar suavemente tras unos instantes iniciales si no hay puntero arriba
    scheduleNavHide(1800);

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      if (e.clientY <= 88 || navHoveredRef.current) {
        clearHideTimer();
        setNavVisible(true);
      } else if (e.clientY > 110) {
        scheduleNavHide(550);
      }
    };

    const handleScroll = () => {
      const y = window.scrollY;
      const prev = lastScrollYRef.current;
      lastScrollYRef.current = y;
      if (y <= 16) {
        clearHideTimer();
        setNavVisible(true);
        scheduleNavHide(1400);
      } else if (y < prev - 14) {
        clearHideTimer();
        setNavVisible(true);
        scheduleNavHide(1800);
      } else if (y > prev + 10 && !navHoveredRef.current) {
        scheduleNavHide(220);
      }
    };

    const handleDocLeave = () => {
      if (!navHoveredRef.current) {
        scheduleNavHide(350);
      }
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("scroll", handleScroll, { passive: true });
    document.addEventListener("mouseleave", handleDocLeave);

    return () => {
      clearHideTimer();
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("scroll", handleScroll);
      document.removeEventListener("mouseleave", handleDocLeave);
    };
  }, [clearHideTimer, scheduleNavHide]);

  React.useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const rawFav = window.localStorage.getItem(favStorageKey);
        if (rawFav) {
          const parsed = JSON.parse(rawFav) as unknown;
          if (Array.isArray(parsed)) {
            setStarredCodes(
              parsed.filter((x): x is string => typeof x === "string")
            );
          }
        }
        const rawLayout = window.localStorage.getItem(layoutStorageKey);
        if (
          rawLayout === "cards" ||
          rawLayout === "summary" ||
          rawLayout === "list"
        ) {
          setLayoutMode(rawLayout);
        }
      } catch {
        // Ignorar almacenamiento restringido.
      }
    });
    return () => {
      active = false;
    };
  }, [favStorageKey, layoutStorageKey]);

  const handleLayoutChange = React.useCallback(
    (next: CourseLayoutMode) => {
      setLayoutMode(next);
      try {
        window.localStorage.setItem(layoutStorageKey, next);
      } catch {
        // Ignorar cuota.
      }
    },
    [layoutStorageKey]
  );

  const toggleStarCourse = React.useCallback(
    (code: string) => {
      setStarredCodes((prev) => {
        const exists = prev.includes(code);
        const next = exists ? prev.filter((c) => c !== code) : [...prev, code];
        try {
          window.localStorage.setItem(favStorageKey, JSON.stringify(next));
        } catch {
          // Ignorar cuota.
        }
        return next;
      });
    },
    [favStorageKey]
  );

  const filteredCourses = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = data.courses.filter((course) => {
      if (courseFilter === "technical" && !course.isTechnicalCore) return false;
      if (courseFilter === "general" && course.isTechnicalCore) return false;
      if (
        courseFilter === "starred" &&
        !starredCodes.includes(getCourseKey(course))
      ) {
        return false;
      }
      if (!q) return true;
      return (
        course.subjectName.toLowerCase().includes(q) ||
        course.subjectCode.toLowerCase().includes(q) ||
        (course.teacherName ?? "").toLowerCase().includes(q) ||
        (course.coursePurpose ?? "").toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortMode === "recent") {
        const ta = a.lastAccessedAt ? Date.parse(a.lastAccessedAt) : 0;
        const tb = b.lastAccessedAt ? Date.parse(b.lastAccessedAt) : 0;
        if (tb !== ta) return tb - ta;
        if (a.isTechnicalCore !== b.isTechnicalCore) {
          return a.isTechnicalCore ? -1 : 1;
        }
        return a.subjectName.localeCompare(b.subjectName, "es");
      }
      if (sortMode === "progress") {
        if (b.progressPercent !== a.progressPercent) {
          return b.progressPercent - a.progressPercent;
        }
        return a.subjectName.localeCompare(b.subjectName, "es");
      }
      return a.subjectName.localeCompare(b.subjectName, "es");
    });
  }, [courseFilter, data.courses, searchTerm, sortMode, starredCodes]);

  const filteredTimeline = React.useMemo(() => {
    if (timelineFilter === "all") return data.timeline;
    return data.timeline.filter((item) => !item.isCompleted);
  }, [data.timeline, timelineFilter]);

  const handleSelectSection = React.useCallback(
    (section: MoodleWorkspaceSection) => {
      setActiveSection(section);
      try {
        const url = new URL(window.location.href);
        if (section === "courses") {
          url.searchParams.delete("seccion");
        } else {
          url.searchParams.set("seccion", section);
        }
        window.history.replaceState(null, "", url.toString());
      } catch {
        // Ignorar si history API está restringida.
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    []
  );

  const isTeacherOwnRole = profile.primaryRole === "docente";

  const heroSubtitle = React.useMemo(() => {
    if (data.roleMode === "student") {
      if (data.hasEnrollmentOrAssignment) {
        return `${data.gradeYear}.º Año · Sección ${data.sectionLetter ?? "A"}. Toca la escultura para emitir un pulso o selecciona una de tus materias debajo.`;
      }
      return "Campus digital sincronizado con tu matrícula escolar, unidades de aprendizaje, foros y evaluaciones.";
    }
    if (isTeacherOwnRole) {
      return "Tu espacio docente con únicamente las asignaturas y secciones que impartes en el año escolar vigente.";
    }
    return "Supervisión pedagógica de aulas virtuales, portadas, clases en vivo, temas, recursos y seguimiento por sección.";
  }, [data, isTeacherOwnRole]);

  return (
    <div className="siga-app-shell relative min-h-screen w-full bg-background text-foreground transition-colors duration-300">
      {/* Indicador discreto superior cuando la barra está oculta */}
      <button
        type="button"
        aria-label="Mostrar barra de navegación"
        onMouseEnter={() => {
          clearHideTimer();
          setNavVisible(true);
        }}
        onClick={() => {
          clearHideTimer();
          setNavVisible(true);
        }}
        className={cn(
          "fixed top-1.5 left-1/2 z-40 flex h-3 w-20 -translate-x-1/2 cursor-pointer items-center justify-center rounded-full transition-opacity duration-300",
          navVisible ? "pointer-events-none opacity-0" : "opacity-80 hover:opacity-100"
        )}
      >
        <span className="h-1 w-12 rounded-full bg-foreground/25 shadow-2xs" />
      </button>

      {/* ==================== BARRA SUPERIOR AUTO-HIDE ==================== */}
      <motion.header
        initial={false}
        animate={{
          y: navVisible ? 0 : -92,
          opacity: navVisible ? 1 : 0,
        }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        onPointerEnter={() => {
          navHoveredRef.current = true;
          clearHideTimer();
          setNavVisible(true);
        }}
        onPointerLeave={() => {
          navHoveredRef.current = false;
          scheduleNavHide(550);
        }}
        onFocusCapture={() => {
          navHoveredRef.current = true;
          clearHideTimer();
          setNavVisible(true);
        }}
        onBlurCapture={() => {
          navHoveredRef.current = false;
          scheduleNavHide(650);
        }}
        className={cn(
          "fixed inset-x-0 top-4 z-50 mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 sm:px-8",
          !navVisible && "pointer-events-none"
        )}
      >
        <button
          type="button"
          onClick={() => handleSelectSection("courses")}
          className="siga-focus pointer-events-auto inline-flex h-10 cursor-pointer items-center gap-2.5 rounded-full border border-border bg-card px-3.5 text-xs font-semibold text-foreground shadow-[var(--fy-shadow)] transition-colors hover:bg-muted"
        >
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white p-0.5 shadow-2xs">
            <Image
              src="/images/institucion/logotipo.webp"
              alt='Escudo E.T.C. "Andrés Bello"'
              width={20}
              height={20}
              className="size-4.5 rounded-full object-contain"
            />
          </span>
          <span className="hidden sm:inline">Aula Virtual</span>
        </button>

        <div className="pointer-events-auto flex justify-center">
          <AdaptiveNavigationPill
            items={AULA_VIRTUAL_NAV_ITEMS}
            activeId={activeSection}
            onSelect={handleSelectSection}
            collapsedWidth={158}
            expandedWidth={396}
          />
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <ThemeToggle className="siga-focus size-10 cursor-pointer border-border bg-card text-foreground shadow-[var(--fy-shadow)] hover:bg-muted" />

          <Link
            href={returnHref}
            className="siga-focus inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-xs font-medium text-foreground shadow-[var(--fy-shadow)] transition-colors hover:bg-muted"
          >
            <span className="hidden md:inline">{returnLabel}</span>
            <span className="md:hidden">S.I.G.A.</span>
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </motion.header>

      {/* ==================== CONTENIDO PRINCIPAL ==================== */}
      <AnimatePresence mode="wait">
        {activeSection === "courses" ? (
          <motion.div
            key="section-courses"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="mx-auto max-w-7xl space-y-5 px-4 pt-20 pb-12 sm:px-8"
          >
            {/* Hero 3D Compacto sin botón redundante */}
            <AulaVirtualParticleHero
              variant="compact"
              firstName={profile.firstName}
              subtitle={heroSubtitle}
              mencionName={data.mencionName}
              schoolYearName={data.schoolYearName}
              activeMomentName={data.activeMomentName}
              coursesCount={data.courses.length}
            />

            {/* Mis Cursos + Barra Lateral */}
            <div
              id="mis-cursos-panel"
              className="rounded-[26px] bg-muted p-4 sm:p-6"
            >
              <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
                <section
                  aria-label="Vista general de cursos"
                  className="space-y-4 lg:col-span-8"
                >
                  {/* Cabecera + Buscador */}
                  <div className="flex flex-col justify-between gap-3 rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)] sm:flex-row sm:items-center">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-semibold tracking-[-0.025em] text-foreground sm:text-2xl">
                          Vista general de cursos
                        </h2>
                        {data.activeMomentName ? (
                          <Badge
                            variant="secondary"
                            className="rounded-full bg-[var(--fy-soft)] text-[11px] font-medium text-[var(--fy-text)]"
                          >
                            <Calendar
                              className="mr-1 size-3"
                              aria-hidden="true"
                            />
                            {data.activeMomentName}
                          </Badge>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {data.roleMode === "student"
                          ? "Tus asignaturas inscritas en el año escolar vigente. Entra a cualquier aula para ver temas, clases en vivo, foros y evaluaciones."
                          : isTeacherOwnRole
                            ? "Aquí ves únicamente las asignaturas y secciones que impartes en el año escolar vigente. Entra a cada aula para gestionar portada, clases en vivo, temas y evaluaciones."
                            : "Supervisión de aulas virtuales activas en tu ámbito académico durante el año escolar vigente."}
                      </p>
                    </div>

                    <div className="relative w-full sm:w-64">
                      <Search
                        className="pointer-events-none absolute top-1/2 left-3.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <Input
                        type="search"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder={
                          isTeacherOwnRole
                            ? "Buscar entre tus asignaturas o secciones…"
                            : "Buscar asignatura o docente…"
                        }
                        aria-label={
                          isTeacherOwnRole
                            ? "Buscar entre tus asignaturas o secciones"
                            : "Buscar asignatura o docente"
                        }
                        className="h-9 rounded-full border-border bg-muted pl-9 text-xs"
                      />
                    </div>
                  </div>

                  {/* Controles: Filtros + Orden + Vista */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-border bg-card p-1 shadow-[var(--fy-shadow)]">
                      {(
                        [
                          { id: "all", label: `Todos (${data.courses.length})` },
                          { id: "technical", label: "Especialidad" },
                          { id: "general", label: "Formación General" },
                          {
                            id: "starred",
                            label: `Destacados ★ (${starredCodes.length})`,
                          },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setCourseFilter(tab.id)}
                          className={cn(
                            "siga-focus cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                            courseFilter === tab.id
                              ? "siga-primary font-semibold shadow-2xs"
                              : "text-muted-foreground hover:bg-muted hover:text-foreground"
                          )}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={sortMode}
                        onChange={(e) =>
                          setSortMode(e.target.value as CourseSortMode)
                        }
                        aria-label="Ordenar cursos"
                        className="siga-focus h-9 rounded-full border border-border bg-card px-3.5 text-xs font-medium text-foreground shadow-[var(--fy-shadow)]"
                      >
                        <option value="recent">Orden: Último acceso</option>
                        <option value="name">Orden: Nombre (A–Z)</option>
                        <option value="progress">Orden: Mayor avance</option>
                      </select>

                      <div
                        role="group"
                        aria-label="Modo de visualización de cursos"
                        className="inline-flex items-center gap-0.5 rounded-full border border-border bg-card p-1 shadow-[var(--fy-shadow)]"
                      >
                        {(
                          [
                            { id: "cards", label: "Tarjetas", Icon: LayoutGrid },
                            { id: "summary", label: "Resumen", Icon: LayoutList },
                            { id: "list", label: "Lista", Icon: List },
                          ] as const
                        ).map(({ id, label, Icon }) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => handleLayoutChange(id)}
                            aria-pressed={layoutMode === id}
                            className={cn(
                              "siga-focus inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
                              layoutMode === id
                                ? "bg-[var(--fy-soft)] font-semibold text-[var(--fy-text)]"
                                : "text-muted-foreground hover:bg-muted hover:text-foreground"
                            )}
                          >
                            <Icon className="size-3.5" aria-hidden="true" />
                            <span className="hidden sm:inline">{label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Listado de cursos */}
                  {data.courses.length === 0 ? (
                    <Empty className="rounded-[20px] border border-dashed border-border bg-card py-12 shadow-[var(--fy-shadow)]">
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <GraduationCap aria-hidden="true" />
                        </EmptyMedia>
                        <EmptyTitle className="text-base">
                          {data.roleMode === "student"
                            ? "Sin cursos matriculados todavía en este período"
                            : isTeacherOwnRole
                              ? "Sin asignaturas asignadas en este período"
                              : "Sin aulas virtuales activas en este período"}
                        </EmptyTitle>
                        <EmptyDescription>
                          {data.roleMode === "student"
                            ? "En cuanto Control de Estudios active tu sección, tus cursos aparecerán aquí automáticamente."
                            : isTeacherOwnRole
                              ? "Aquí aparecerán únicamente las asignaturas y secciones que impartes en el año escolar vigente una vez asignadas por Control de Estudios o Dirección."
                              : "No se registran asignaciones académicas activas dentro de tu ámbito de supervisión."}
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  ) : filteredCourses.length === 0 ? (
                    <Empty className="rounded-[20px] border border-dashed border-border bg-card py-10 shadow-[var(--fy-shadow)]">
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <Search aria-hidden="true" />
                        </EmptyMedia>
                        <EmptyTitle className="text-base">
                          No hay cursos en este filtro
                        </EmptyTitle>
                        <EmptyDescription>
                          Cambia de categoría o limpia el término de búsqueda.
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  ) : layoutMode === "cards" ? (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {filteredCourses.map((course) => {
                        const courseKey = getCourseKey(course);
                        const isStarred = starredCodes.includes(courseKey);
                        const courseHref = buildCourseHref(data.roleMode, course);
                        const lastAccessLabel = formatRelativeAccess(
                          course.lastAccessedAt
                        );

                        return (
                          <article
                            key={courseKey}
                            className="group relative flex flex-col justify-between overflow-hidden rounded-[20px] bg-card shadow-[var(--fy-shadow)] transition-transform duration-200 hover:-translate-y-0.5"
                          >
                            <div
                              style={
                                !course.bannerUrl && course.accentColor
                                  ? { backgroundColor: course.accentColor }
                                  : undefined
                              }
                              className={cn(
                                "relative flex h-20 items-start justify-between overflow-hidden p-3.5",
                                course.bannerUrl
                                  ? "bg-muted"
                                  : course.accentColor
                                    ? "text-white"
                                    : course.isTechnicalCore
                                      ? "siga-hero"
                                      : "border-b border-border bg-muted/70 text-foreground"
                              )}
                            >
                              {course.bannerUrl ? (
                                <>
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={course.bannerUrl}
                                    alt=""
                                    referrerPolicy="no-referrer"
                                    className="absolute inset-0 size-full object-cover"
                                  />
                                  <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/35 to-black/60" />
                                </>
                              ) : null}

                              <div className="relative z-10 flex flex-wrap items-center gap-1.5">
                                <span
                                  className={cn(
                                    "rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold tracking-wider",
                                    course.bannerUrl ||
                                      course.isTechnicalCore ||
                                      course.accentColor
                                      ? "bg-black/30 text-white"
                                      : "bg-card text-[var(--fy-text)]"
                                  )}
                                >
                                  {course.subjectCode}
                                </span>
                                {course.liveLinksCount > 0 ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/90 px-2 py-0.5 text-[10px] font-semibold text-white">
                                    <Video
                                      className="size-2.5"
                                      aria-hidden="true"
                                    />
                                    Clases en vivo
                                  </span>
                                ) : null}
                              </div>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  toggleStarCourse(courseKey);
                                }}
                                aria-label={
                                  isStarred
                                    ? "Quitar de destacados"
                                    : "Destacar curso"
                                }
                                className={cn(
                                  "siga-focus relative z-10 cursor-pointer rounded-full p-1.5 transition-colors",
                                  course.bannerUrl ||
                                    course.isTechnicalCore ||
                                    course.accentColor
                                    ? "bg-black/30 text-white hover:bg-black/45"
                                    : "bg-card text-muted-foreground hover:text-foreground"
                                )}
                              >
                                <Star
                                  className={cn(
                                    "size-3.5",
                                    isStarred &&
                                      "fill-amber-400 text-amber-400"
                                  )}
                                  aria-hidden="true"
                                />
                              </button>
                            </div>

                            <Link
                              href={courseHref}
                              className="flex flex-1 flex-col justify-between gap-4 p-5 focus-visible:outline-none"
                            >
                              <div>
                                <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-muted-foreground">
                                  <span>{course.categoryLabel}</span>
                                  {course.sectionLabel ? (
                                    <span>{course.sectionLabel}</span>
                                  ) : null}
                                </div>
                                <h3 className="mt-1 text-[16px] leading-snug font-semibold tracking-[-0.015em] text-foreground transition-colors group-hover:text-[var(--fy-text)]">
                                  {course.subjectName}
                                </h3>
                                <p className="mt-1.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                                  <UserCheck
                                    className="size-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">
                                    {course.teacherName ?? "Docente por asignar"}
                                  </span>
                                </p>
                                {lastAccessLabel ? (
                                  <p className="mt-1 text-[11px] text-muted-foreground">
                                    Última visita: {lastAccessLabel}
                                  </p>
                                ) : null}
                              </div>

                              <div className="space-y-2">
                                <Progress
                                  value={course.progressPercent}
                                  aria-label={`Avance en ${course.subjectName}: ${course.progressPercent}%`}
                                  className="h-1.5"
                                />
                                <div className="flex items-center justify-between text-xs">
                                  <span className="text-[11px] text-muted-foreground tabular-nums">
                                    {course.progressPercent}% completado
                                  </span>
                                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--fy-text)]">
                                    <span>Entrar al aula</span>
                                    <ArrowRight
                                      className="size-3.5 transition-transform group-hover:translate-x-0.5"
                                      aria-hidden="true"
                                    />
                                  </span>
                                </div>
                              </div>
                            </Link>
                          </article>
                        );
                      })}
                    </div>
                  ) : layoutMode === "summary" ? (
                    <div className="space-y-3.5">
                      {filteredCourses.map((course) => {
                        const courseKey = getCourseKey(course);
                        const isStarred = starredCodes.includes(courseKey);
                        const courseHref = buildCourseHref(data.roleMode, course);
                        const lastAccessLabel = formatRelativeAccess(
                          course.lastAccessedAt
                        );

                        return (
                          <article
                            key={courseKey}
                            className="group rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)] transition-colors"
                          >
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                              <Link
                                href={courseHref}
                                style={
                                  !course.bannerUrl && course.accentColor
                                    ? { backgroundColor: course.accentColor }
                                    : undefined
                                }
                                className={cn(
                                  "relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-[16px] text-center font-mono text-xs font-bold shadow-xs",
                                  course.bannerUrl
                                    ? "bg-muted"
                                    : course.accentColor
                                      ? "text-white"
                                      : course.isTechnicalCore
                                        ? "siga-hero"
                                        : "border border-border bg-muted text-[var(--fy-text)]"
                                )}
                              >
                                {course.bannerUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={course.bannerUrl}
                                    alt={course.subjectName}
                                    referrerPolicy="no-referrer"
                                    className="size-full object-cover"
                                  />
                                ) : (
                                  <span>{course.subjectCode}</span>
                                )}
                              </Link>

                              <div className="min-w-0 flex-1 space-y-2.5">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <Badge
                                        variant="secondary"
                                        className="rounded-full bg-[var(--fy-soft)] text-[10px] text-[var(--fy-text)]"
                                      >
                                        {course.categoryLabel}
                                      </Badge>
                                      {course.sectionLabel ? (
                                        <Badge
                                          variant="outline"
                                          className="rounded-full text-[10px]"
                                        >
                                          {course.sectionLabel}
                                        </Badge>
                                      ) : null}
                                      {course.liveLinksCount > 0 ? (
                                        <Badge className="rounded-full bg-emerald-600/90 text-[10px] text-white">
                                          <Video
                                            className="mr-1 size-2.5"
                                            aria-hidden="true"
                                          />
                                          Clases en vivo
                                        </Badge>
                                      ) : null}
                                    </div>
                                    <Link
                                      href={courseHref}
                                      className="mt-1.5 block text-base font-semibold text-foreground transition-colors group-hover:text-[var(--fy-text)]"
                                    >
                                      {course.subjectName}{" "}
                                      <span className="font-normal text-muted-foreground">
                                        ({course.teacherName ?? "Docente por asignar"})
                                      </span>
                                    </Link>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => toggleStarCourse(courseKey)}
                                    aria-label={
                                      isStarred
                                        ? "Quitar de destacados"
                                        : "Destacar curso"
                                    }
                                    className="siga-focus shrink-0 cursor-pointer rounded-full border border-border bg-muted p-1.5 text-muted-foreground hover:text-foreground"
                                  >
                                    <Star
                                      className={cn(
                                        "size-3.5",
                                        isStarred &&
                                          "fill-amber-400 text-amber-400"
                                      )}
                                      aria-hidden="true"
                                    />
                                  </button>
                                </div>

                                {course.coursePurpose ||
                                course.curricularCompetency ||
                                course.professionalCompetency ||
                                course.welcomeMessage ? (
                                  <div className="space-y-2 rounded-[14px] bg-muted/55 p-3.5 text-xs leading-relaxed text-muted-foreground">
                                    {course.coursePurpose ? (
                                      <div>
                                        <p className="font-semibold text-foreground">
                                          Propósito de la asignatura
                                        </p>
                                        <p className="mt-0.5 line-clamp-3 whitespace-pre-line">
                                          {course.coursePurpose}
                                        </p>
                                      </div>
                                    ) : null}
                                    {course.curricularCompetency ? (
                                      <div>
                                        <p className="font-semibold text-foreground">
                                          Competencia de la unidad curricular
                                        </p>
                                        <p className="mt-0.5 line-clamp-2 whitespace-pre-line">
                                          {course.curricularCompetency}
                                        </p>
                                      </div>
                                    ) : null}
                                    {course.professionalCompetency ? (
                                      <div>
                                        <p className="font-semibold text-foreground">
                                          Competencia profesional
                                        </p>
                                        <p className="mt-0.5 line-clamp-2 whitespace-pre-line">
                                          {course.professionalCompetency}
                                        </p>
                                      </div>
                                    ) : null}
                                    {!course.coursePurpose &&
                                    !course.curricularCompetency &&
                                    !course.professionalCompetency &&
                                    course.welcomeMessage ? (
                                      <p className="line-clamp-2">
                                        {course.welcomeMessage}
                                      </p>
                                    ) : null}
                                  </div>
                                ) : null}

                                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                  <div className="flex min-w-[180px] flex-1 items-center gap-3">
                                    <Progress
                                      value={course.progressPercent}
                                      className="h-1.5 max-w-[180px]"
                                    />
                                    <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                                      {course.progressPercent}% completado
                                    </span>
                                    {lastAccessLabel ? (
                                      <span className="hidden text-[11px] text-muted-foreground sm:inline">
                                        · Visita: {lastAccessLabel}
                                      </span>
                                    ) : null}
                                  </div>

                                  <Link
                                    href={courseHref}
                                    className="siga-primary siga-focus inline-flex h-8 items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
                                  >
                                    <span>Entrar al curso</span>
                                    <ArrowRight
                                      className="size-3.5"
                                      aria-hidden="true"
                                    />
                                  </Link>
                                </div>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="divide-y divide-border overflow-hidden rounded-[20px] bg-card shadow-[var(--fy-shadow)]">
                      {filteredCourses.map((course) => {
                        const courseKey = getCourseKey(course);
                        const isStarred = starredCodes.includes(courseKey);
                        const courseHref = buildCourseHref(data.roleMode, course);
                        return (
                          <div
                            key={courseKey}
                            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-muted/40"
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-3">
                              <button
                                type="button"
                                onClick={() => toggleStarCourse(courseKey)}
                                aria-label={
                                  isStarred
                                    ? "Quitar de destacados"
                                    : "Destacar curso"
                                }
                                className="siga-focus cursor-pointer rounded-full p-1 text-muted-foreground hover:text-foreground"
                              >
                                <Star
                                  className={cn(
                                    "size-4",
                                    isStarred &&
                                      "fill-amber-400 text-amber-400"
                                  )}
                                  aria-hidden="true"
                                />
                              </button>
                              <span className="shrink-0 rounded-full bg-[var(--fy-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--fy-text)]">
                                {course.subjectCode}
                              </span>
                              <div className="min-w-0">
                                <Link
                                  href={courseHref}
                                  className="block truncate text-sm font-semibold text-foreground hover:text-[var(--fy-text)]"
                                >
                                  {course.subjectName}
                                </Link>
                                <p className="truncate text-[11px] text-muted-foreground">
                                  {course.teacherName ?? "Docente por asignar"}
                                  {course.sectionLabel
                                    ? ` · ${course.sectionLabel}`
                                    : ""}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-3">
                              <div className="hidden w-28 items-center gap-2 sm:flex">
                                <Progress
                                  value={course.progressPercent}
                                  className="h-1.5"
                                />
                                <span className="text-[11px] text-muted-foreground tabular-nums">
                                  {course.progressPercent}%
                                </span>
                              </div>
                              <Link
                                href={courseHref}
                                className="siga-ghost siga-focus inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold"
                              >
                                <span>Abrir</span>
                                <ArrowRight
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                              </Link>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Columna derecha (4 cols): Línea de Tiempo y acceso a Subsección Tutor IA */}
                <aside className="flex flex-col gap-5 lg:col-span-4">
                  <section
                    aria-label="Línea de tiempo de actividades"
                    className="rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
                      <div className="flex items-center gap-2">
                        <Clock
                          className="size-4 text-[var(--fy-text)]"
                          aria-hidden="true"
                        />
                        <h2 className="text-sm font-semibold text-foreground">
                          Línea de Tiempo
                        </h2>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setTimelineFilter("upcoming")}
                          className={cn(
                            "siga-focus cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                            timelineFilter === "upcoming"
                              ? "bg-[var(--fy-soft)] font-semibold text-[var(--fy-text)]"
                              : "text-muted-foreground hover:bg-muted hover:text-foreground"
                          )}
                        >
                          Pendientes
                        </button>
                        <button
                          type="button"
                          onClick={() => setTimelineFilter("all")}
                          className={cn(
                            "siga-focus cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                            timelineFilter === "all"
                              ? "bg-[var(--fy-soft)] font-semibold text-[var(--fy-text)]"
                              : "text-muted-foreground hover:bg-muted hover:text-foreground"
                          )}
                        >
                          Todas
                        </button>
                      </div>
                    </div>

                    {filteredTimeline.length === 0 ? (
                      <div className="py-7 text-center">
                        <p className="text-xs font-medium text-foreground">
                          Sin actividades pendientes próximas
                        </p>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          Las entregas con fecha aparecerán listadas aquí.
                        </p>
                      </div>
                    ) : (
                      <ul className="mt-3 divide-y divide-border">
                        {filteredTimeline.slice(0, 6).map((ev) => (
                          <li
                            key={ev.id}
                            className="py-2.5 first:pt-1 last:pb-0"
                          >
                            <Link
                              href={`/aula-virtual/${encodeURIComponent(ev.subjectCode)}`}
                              className="group flex items-start justify-between gap-2.5"
                            >
                              <div className="min-w-0">
                                <span className="inline-block rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">
                                  {formatShortDate(ev.scheduledDate)} ·{" "}
                                  {ev.subjectCode}
                                </span>
                                <p className="mt-1 truncate text-xs font-semibold text-foreground transition-colors group-hover:text-[var(--fy-text)]">
                                  {ev.title}
                                </p>
                                <p className="truncate text-[11px] text-muted-foreground">
                                  {ev.subjectName}
                                </p>
                              </div>

                              <Badge
                                variant={ev.isCompleted ? "default" : "outline"}
                                className="shrink-0 rounded-full text-[10px] tabular-nums"
                              >
                                {ev.scoreLabel ?? `${ev.weightPercent}%`}
                              </Badge>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  {/* Tarjeta compacta de salto a la subsección dedicada del Tutor IA */}
                  <section
                    aria-label="Tutor Socrático IA"
                    className="siga-hero relative overflow-hidden rounded-[20px] p-5 text-white shadow-[var(--fy-shadow)]"
                  >
                    <div className="relative z-10 space-y-3">
                      <div className="flex items-center gap-2.5">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white">
                          <Bot className="size-5" aria-hidden="true" />
                        </span>
                        <div>
                          <h2 className="text-sm font-semibold">
                            Tutor Socrático IA
                          </h2>
                          <p className="text-[11px] text-white/80">
                            Espacio dedicado 24/7 para estudiar
                          </p>
                        </div>
                      </div>

                      <p className="text-xs leading-relaxed text-white/85">
                        Conversa en una pantalla amplia sobre las guías de tus
                        materias, recibe pistas paso a paso y entrena antes de
                        cada evaluación.
                      </p>

                      <button
                        type="button"
                        onClick={() => handleSelectSection("tutor")}
                        className="siga-focus inline-flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-white px-4 text-xs font-semibold text-slate-900 transition-transform hover:-translate-y-0.5"
                      >
                        <Sparkles className="size-3.5" aria-hidden="true" />
                        <span>Abrir Tutor Socrático</span>
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </section>
                </aside>
              </div>
            </div>
          </motion.div>
        ) : activeSection === "tutor" ? (
          /* SECCIÓN DEDICADA: TUTOR SOCRÁTICO IA CON ROBOT INTERACTIVO */
          <motion.div
            key="section-tutor"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
          >
            <SocraticTutorView profile={profile} courses={data.courses} />
          </motion.div>
        ) : (
          /* SECCIÓN: LABORATORIOS PRÁCTICOS POR MENCIÓN TÉCNICA */
          <motion.div
            key="section-labs"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="mx-auto max-w-6xl px-4 pt-24 pb-12 sm:px-8"
          >
            <div className="rounded-[26px] bg-muted p-4 sm:p-6">
              <section
                aria-label="Laboratorios prácticos por mención técnica"
                className="rounded-[20px] bg-card p-6 shadow-[var(--fy-shadow)]"
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="flex items-start gap-3.5">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--fy-soft)] text-[var(--fy-text)]">
                      <Cpu className="size-5.5" aria-hidden="true" />
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-xl font-semibold tracking-[-0.025em] text-foreground sm:text-2xl">
                          {data.labShortcut?.title ??
                            "Laboratorios Prácticos de Especialidad"}
                        </h1>
                        {data.mencionName ? (
                          <Badge
                            variant="secondary"
                            className="rounded-full bg-[var(--fy-soft)] text-[var(--fy-text)]"
                          >
                            Mención {data.mencionName}
                          </Badge>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
                        {data.labShortcut?.description ??
                          "Entornos interactivos especializados integrados al Aula Virtual para Telemática, Aduana y Turismo."}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {data.labShortcut ? (
                      <Link
                        href={data.labShortcut.href}
                        className="siga-primary siga-focus inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors"
                      >
                        <Cpu className="size-3.5" aria-hidden="true" />
                        <span>Abrir Laboratorio</span>
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    ) : null}
                    {data.roleMode === "student" ? (
                      <Link
                        href="/estudiante/asignaturas?vista=mapa"
                        className="siga-ghost siga-focus inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors"
                      >
                        <Sparkles className="size-3.5" aria-hidden="true" />
                        <span>Ver Pensum de la Mención</span>
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    ) : null}
                  </div>
                </div>

                {data.labShortcut ? (
                  <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    {data.labShortcut.tools.map((toolName, i) => (
                      <div
                        key={toolName}
                        className="flex flex-col justify-between gap-3 rounded-[16px] bg-muted p-4"
                      >
                        <div className="flex items-center justify-between">
                          <span className="flex size-8 items-center justify-center rounded-xl bg-[var(--fy-soft)] text-[var(--fy-text)]">
                            <FolderKanban
                              className="size-4"
                              aria-hidden="true"
                            />
                          </span>
                          <Badge
                            variant="outline"
                            className="rounded-full border-border bg-card text-[10px]"
                          >
                            Módulo 0{i + 1}
                          </Badge>
                        </div>
                        <div>
                          <h2 className="text-sm font-semibold text-foreground">
                            {toolName}
                          </h2>
                          <p className="mt-1 text-xs text-muted-foreground">
                            Disponible para prácticas guiadas de las asignaturas
                            técnicas de {data.labShortcut?.mencionName}.
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </section>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
