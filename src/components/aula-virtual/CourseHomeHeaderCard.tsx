"use client";

import { useState } from "react";
import {
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Mail,
  Settings,
  UserCheck,
  Video,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type {
  AulaVirtualCourseWorkspaceData,
  CourseLiveLinkDto,
} from "@/features/aula-virtual/teacher-course-types";

interface CourseHomeHeaderCardProps {
  data: AulaVirtualCourseWorkspaceData;
  onOpenSettings?: () => void;
}

const PLATFORM_LABELS: Record<CourseLiveLinkDto["platform"], string> = {
  google_meet: "Google Meet",
  zoom: "Zoom",
  jitsi: "Jitsi Meet",
  youtube: "YouTube Live",
  other: "Sala Virtual",
};

export function CourseHomeHeaderCard({
  data,
  onOpenSettings,
}: CourseHomeHeaderCardProps) {
  const [showPedagogy, setShowPedagogy] = useState(
    Boolean(
      data.coursePurpose ||
        data.curricularCompetency ||
        data.professionalCompetency
    )
  );

  const hasPedagogy = Boolean(
    data.coursePurpose ||
      data.curricularCompetency ||
      data.professionalCompetency
  );

  return (
    <section className="space-y-4 rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
      {/* Banner personalizado del docente (si existe) */}
      {data.bannerUrl ? (
        <div className="relative h-44 overflow-hidden rounded-[16px] border border-border bg-muted sm:h-56">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={data.bannerUrl}
            alt={`Portada de ${data.subjectName}`}
            referrerPolicy="no-referrer"
            className="size-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-3 p-4 text-white sm:p-5">
            <div>
              <p className="font-mono text-[11px] font-semibold tracking-wider text-white/80">
                {data.subjectCode}
                {data.sectionLabel ? ` · ${data.sectionLabel}` : ""}
              </p>
              <h2 className="mt-0.5 text-lg font-semibold sm:text-xl">
                {data.subjectName}
              </h2>
            </div>
            {data.canEdit && onOpenSettings ? (
              <Button
                type="button"
                size="sm"
                onClick={onOpenSettings}
                className="h-8 rounded-full border border-white/25 bg-black/45 px-3.5 text-xs font-medium text-white hover:bg-black/65"
              >
                <Settings className="mr-1.5 size-3.5" aria-hidden="true" />
                Editar portada y ficha
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Ficha del Facilitador y Clases Online en Vivo */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-3 rounded-[16px] border border-border bg-muted/40 p-4 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[var(--fy-soft)] text-[var(--fy-text)]">
                <UserCheck className="size-4" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  {data.teacherName ?? "Docente titular por asignar"}
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Facilitador de la asignatura
                </p>
              </div>
            </div>

            {!data.bannerUrl && data.canEdit && onOpenSettings ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onOpenSettings}
                className="h-8 rounded-full text-xs"
              >
                <Settings className="mr-1.5 size-3.5" aria-hidden="true" />
                Personalizar ficha
              </Button>
            ) : null}
          </div>

          <p className="text-xs leading-relaxed whitespace-pre-line text-foreground">
            {data.facilitatorBio || data.welcomeMessage}
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            {data.facilitatorEmail ? (
              <a
                href={`mailto:${data.facilitatorEmail}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
              >
                <Mail className="size-3 text-[var(--fy-text)]" aria-hidden="true" />
                <span>{data.facilitatorEmail}</span>
              </a>
            ) : null}
            {data.facilitatorContactUrl ? (
              <a
                href={data.facilitatorContactUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-[11px] font-medium text-[var(--fy-text)] transition-colors hover:bg-muted"
              >
                <ExternalLink className="size-3" aria-hidden="true" />
                <span>Canal de atención</span>
              </a>
            ) : null}
            {data.scheduleNotes ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--fy-soft)] px-3 py-1 text-[11px] font-medium text-[var(--fy-text)]">
                <Calendar className="size-3" aria-hidden="true" />
                <span>{data.scheduleNotes}</span>
              </span>
            ) : null}
          </div>
        </div>

        {/* Enlaces de Clases Online en Vivo */}
        <div className="space-y-3 rounded-[16px] border border-border bg-muted/40 p-4 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Video
                className="size-4 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <h3 className="text-sm font-semibold text-foreground">
                Clases Online en Vivo
              </h3>
            </div>
            <Badge variant="outline" className="rounded-full text-[10px] tabular-nums">
              {data.liveLinks.length}
            </Badge>
          </div>

          {data.liveLinks.length === 0 ? (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {data.canEdit
                ? "Agrega salas recurrentes de Google Meet, Zoom o Jitsi desde Configuración para que tus estudiantes entren en un clic."
                : "Tu docente no ha registrado enlaces de encuentros sincrónicos en este momento."}
            </p>
          ) : (
            <div className="space-y-2">
              {data.liveLinks.map((link) => (
                <a
                  key={link.id}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2.5 transition-colors hover:border-[var(--fy-text)]"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-foreground group-hover:text-[var(--fy-text)]">
                        {link.title}
                      </span>
                      <Badge
                        variant="secondary"
                        className="rounded-full bg-[var(--fy-soft)] text-[10px] text-[var(--fy-text)]"
                      >
                        {PLATFORM_LABELS[link.platform]}
                      </Badge>
                    </div>
                    {link.scheduleLabel || link.sectionHint ? (
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {[link.sectionHint, link.scheduleLabel]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    ) : null}
                  </div>
                  <span className="siga-primary inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-semibold">
                    Unirse
                    <ExternalLink className="size-3" aria-hidden="true" />
                  </span>
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Propósito y Competencias de la Unidad Curricular */}
      {hasPedagogy ? (
        <div className="rounded-[16px] border border-border bg-muted/30">
          <button
            type="button"
            onClick={() => setShowPedagogy((prev) => !prev)}
            className="siga-focus flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left"
          >
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-foreground">
              <BookOpen className="size-4 text-[var(--fy-text)]" aria-hidden="true" />
              Propósito de la asignatura y competencias
            </span>
            {showPedagogy ? (
              <ChevronUp className="size-4 text-muted-foreground" aria-hidden="true" />
            ) : (
              <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
            )}
          </button>

          {showPedagogy ? (
            <div className="grid grid-cols-1 gap-3 border-t border-border p-4 md:grid-cols-3">
              {data.coursePurpose ? (
                <div className="rounded-xl bg-card p-3.5 shadow-2xs">
                  <h4 className="text-xs font-semibold text-foreground">
                    Propósito de la asignatura
                  </h4>
                  <p className="mt-1.5 text-xs leading-relaxed whitespace-pre-line text-muted-foreground">
                    {data.coursePurpose}
                  </p>
                </div>
              ) : null}
              {data.curricularCompetency ? (
                <div className="rounded-xl bg-card p-3.5 shadow-2xs">
                  <h4 className="text-xs font-semibold text-foreground">
                    Competencia de la unidad curricular
                  </h4>
                  <p className="mt-1.5 text-xs leading-relaxed whitespace-pre-line text-muted-foreground">
                    {data.curricularCompetency}
                  </p>
                </div>
              ) : null}
              {data.professionalCompetency ? (
                <div className="rounded-xl bg-card p-3.5 shadow-2xs">
                  <h4 className="text-xs font-semibold text-foreground">
                    Competencia profesional
                  </h4>
                  <p className="mt-1.5 text-xs leading-relaxed whitespace-pre-line text-muted-foreground">
                    {data.professionalCompetency}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
