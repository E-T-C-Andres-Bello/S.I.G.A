import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  Clock,
  Layers,
  UserCheck,
} from "lucide-react";
import { AulaVirtualCourseWorkspace } from "@/components/aula-virtual/AulaVirtualCourseWorkspace";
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
import { getAulaVirtualCourseWorkspaceData } from "@/features/aula-virtual/teacher-course-data";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";

interface AulaVirtualCoursePageProps {
  params: Promise<{
    courseId: string;
  }>;
  searchParams: Promise<{
    asignacion?: string;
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
 * Página de asignatura en el Aula Virtual (`/aula-virtual/[courseId]`),
 * con gestión completa para el docente y lectura/entregas/exámenes para el estudiante.
 */
export default async function AulaVirtualCourseStandalonePage({
  params,
  searchParams,
}: AulaVirtualCoursePageProps) {
  const [profile, resolvedParams, resolvedSearch] = await Promise.all([
    getAuthenticatedDashboardContext(),
    params,
    searchParams,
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
  const workspace = await getAulaVirtualCourseWorkspaceData(
    profile,
    resolvedParams.courseId,
    resolvedSearch.asignacion ?? null
  );

  const returnHref = ROLE_HOME_PATH[profile.primaryRole] ?? "/estudiante";

  return (
    <div className="siga-app-shell min-h-screen w-full bg-background text-foreground transition-colors duration-300">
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
                {workspace?.subjectName ?? cleanCode}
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

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8">
        <div className="space-y-5 rounded-[26px] bg-muted p-4 sm:p-6">
          <section
            style={
              !workspace?.bannerUrl && workspace?.accentColor
                ? { backgroundColor: workspace.accentColor }
                : undefined
            }
            className="siga-hero relative overflow-hidden rounded-[22px] p-6 sm:p-8"
          >
            {workspace?.bannerUrl ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={workspace.bannerUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 size-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/55 to-black/35" />
              </>
            ) : null}
            <div className="relative z-10">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="rounded-full border-white/25 bg-white/15 font-mono text-white">
                  {workspace?.subjectCode ?? cleanCode}
                </Badge>
                {workspace?.mencionName ? (
                  <Badge className="rounded-full border-white/20 bg-black/20 text-white/90">
                    Mención {workspace.mencionName}
                  </Badge>
                ) : null}
                {workspace?.sectionLabel ? (
                  <Badge className="rounded-full border-white/20 bg-white/10 text-white">
                    {workspace.sectionLabel}
                  </Badge>
                ) : null}
              </div>

              <h1 className="mt-3 text-2xl font-semibold tracking-[-0.025em] text-white sm:text-3xl">
                {workspace?.subjectName ?? `Asignatura ${cleanCode}`}
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-white/85 sm:text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <UserCheck className="size-4" aria-hidden="true" />
                  {workspace?.teacherName ?? "Docente titular por asignar"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="size-4" aria-hidden="true" />
                  {workspace?.mode === "teacher"
                    ? "Modo Docente · Edición Habilitada"
                    : workspace?.mode === "supervisor"
                      ? "Supervisión Académica"
                      : "Espacio de Aprendizaje Estudiantil"}
                </span>
              </div>
            </div>
          </section>

          {workspace ? (
            <AulaVirtualCourseWorkspace data={workspace} />
          ) : (
            <section className="rounded-[20px] bg-card p-6 shadow-[var(--fy-shadow)]">
              <Empty className="rounded-[16px] border border-dashed border-border bg-muted/45 py-14">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Layers aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle className="text-base">
                    Asignatura no encontrada en tu asignación o matrícula actual
                  </EmptyTitle>
                  <EmptyDescription className="max-w-lg text-xs sm:text-sm">
                    Verifica desde el panel principal de Mis Cursos que la
                    asignatura corresponda a tu período escolar activo.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
