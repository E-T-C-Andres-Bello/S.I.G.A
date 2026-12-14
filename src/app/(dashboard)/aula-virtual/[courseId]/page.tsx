import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Clock,
  Layers,
  UserCheck,
} from "lucide-react";
import {
  ROLE_HOME_PATH,
  ROLE_LABELS,
} from "@/components/dashboard/DashboardSidebar";
import { Badge } from "@/components/ui/badge";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { getAulaVirtualCampusData } from "@/features/aula-virtual/aula-virtual-data";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";

interface AulaVirtualCoursePageProps {
  params: Promise<{
    courseId: string;
  }>;
}

export async function generateMetadata({
  params,
}: AulaVirtualCoursePageProps): Promise<Metadata> {
  const { courseId } = await params;
  const code = decodeURIComponent(courseId).trim().toUpperCase();
  return {
    title: `${code || "Curso"} · Aula Virtual · S.I.G.A.`,
  };
}

/**
 * Página propia de la asignatura en el Aula Virtual (`/aula-virtual/[courseId]`),
 * construida con el sistema sólido de 3 superficies y motor de acento dinámico de S.I.G.A.
 */
export default async function AulaVirtualCourseStandalonePage({
  params,
}: AulaVirtualCoursePageProps) {
  const [profile, resolvedParams] = await Promise.all([
    getAuthenticatedDashboardContext(),
    params,
  ]);

  if (!canRoleAccessDashboardPath(profile.primaryRole, "/aula-virtual")) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  if (
    profile.primaryRole === "estudiante" &&
    profile.accessTier !== "verified_workspace"
  ) {
    redirect("/estudiante");
  }

  const cleanCode = decodeURIComponent(resolvedParams.courseId)
    .trim()
    .toUpperCase();
  const campusData = await getAulaVirtualCampusData(profile);
  const course =
    campusData.courses.find(
      (c) =>
        c.subjectCode.toUpperCase() === cleanCode ||
        c.virtualCourseId === resolvedParams.courseId ||
        c.curriculumSubjectId === resolvedParams.courseId
    ) ?? null;

  const returnHref = ROLE_HOME_PATH[profile.primaryRole] ?? "/estudiante";

  return (
    <div className="siga-app-shell min-h-screen w-full bg-background text-foreground transition-colors duration-300">
      {/* Barra superior sólida de la página de curso */}
      <header className="sticky top-0 z-40 px-4 pt-3 sm:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 rounded-full border border-border bg-card px-3 py-2 shadow-[var(--fy-shadow)] sm:px-4">
          <div className="flex items-center gap-3">
            <Link
              href="/aula-virtual?seccion=courses"
              className="siga-ghost siga-focus inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              <span>Volver a Mis Cursos</span>
            </Link>

            <div className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex">
              <span className="flex size-5 items-center justify-center rounded-full bg-white p-0.5 shadow-2xs">
                <Image
                  src="/images/institucion/logotipo.webp"
                  alt='Escudo E.T.C. "Andrés Bello"'
                  width={16}
                  height={16}
                  className="size-4 rounded-full object-contain"
                />
              </span>
              <span>Aula Virtual</span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-foreground">
                {course?.subjectName ?? cleanCode}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle className="siga-focus size-9 cursor-pointer border-border bg-muted text-foreground hover:bg-card" />
            <Link
              href={returnHref}
              className="siga-focus inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-muted px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-card"
            >
              <span className="hidden sm:inline">
                S.I.G.A. ({ROLE_LABELS[profile.primaryRole]})
              </span>
              <span className="sm:hidden">S.I.G.A.</span>
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      {/* Cuerpo de la página propia de la asignatura */}
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8">
        <div className="space-y-5 rounded-[26px] bg-muted p-4 sm:p-6">
          {/* Cabecera del Curso con acento dinámico */}
          <section className="siga-hero overflow-hidden rounded-[22px] p-6 sm:p-8">
            <div className="relative z-10">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="rounded-full border-white/25 bg-white/15 font-mono text-white">
                  {course?.subjectCode ?? cleanCode}
                </Badge>
                {course?.categoryLabel ? (
                  <Badge className="rounded-full border-white/20 bg-black/20 text-white/90">
                    {course.categoryLabel}
                  </Badge>
                ) : null}
                {course?.sectionLabel ? (
                  <Badge className="rounded-full border-white/20 bg-white/10 text-white">
                    {course.sectionLabel}
                  </Badge>
                ) : null}
              </div>

              <h1 className="mt-3 text-2xl font-semibold tracking-[-0.025em] text-white sm:text-3xl">
                {course?.subjectName ?? `Asignatura ${cleanCode}`}
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-white/85 sm:text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <UserCheck className="size-4" aria-hidden="true" />
                  {course?.teacherName ?? "Docente titular por asignar"}
                </span>
                {course?.scheduleSummary ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="size-4" aria-hidden="true" />
                    {course.scheduleSummary}
                  </span>
                ) : null}
              </div>
            </div>
          </section>

          {/* Estructura base del curso (Índice izquierdo + Lienzo de Unidades) */}
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
            <aside className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)] lg:col-span-3">
              <span className="block border-b border-border pb-2.5 text-xs font-semibold text-foreground">
                Índice del Curso
              </span>
              <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
                <li className="rounded-xl bg-[var(--fy-soft)] px-3 py-2 font-semibold text-[var(--fy-text)]">
                  Presentación de la Materia
                </li>
                <li className="rounded-xl px-3 py-2">Unidad I · I Momento</li>
                <li className="rounded-xl px-3 py-2">Unidad II · II Momento</li>
                <li className="rounded-xl px-3 py-2">
                  Unidad III · III Momento
                </li>
                <li className="rounded-xl px-3 py-2">Recursos y Entregas</li>
              </ul>
            </aside>

            <section className="rounded-[20px] bg-card p-6 shadow-[var(--fy-shadow)] lg:col-span-9">
              <Empty className="rounded-[16px] border border-dashed border-border bg-muted/45 py-14">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Layers aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle className="text-base">
                    Espacio de asignatura listo ({course?.subjectName ?? cleanCode})
                  </EmptyTitle>
                  <EmptyDescription>
                    Este es el espacio individual de la asignatura dentro del
                    Aula Virtual. Aquí se publicarán las unidades de
                    aprendizaje, guías descargables, buzón de entregas y
                    actividades del docente.
                  </EmptyDescription>
                </EmptyHeader>
                {profile.primaryRole === "estudiante" && course ? (
                  <Link
                    href={`/estudiante/asignaturas/${encodeURIComponent(course.subjectCode)}`}
                    className="siga-ghost siga-focus mt-2 inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors"
                  >
                    <BookOpen className="size-3.5" aria-hidden="true" />
                    <span>Consultar notas y evaluaciones de esta materia</span>
                  </Link>
                ) : null}
              </Empty>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
