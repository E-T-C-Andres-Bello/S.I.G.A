"use client";

import { useMemo, useState } from "react";
import { Search, UserCheck, Users } from "lucide-react";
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
import type { CourseParticipantDto } from "@/features/aula-virtual/teacher-course-types";
import { cn } from "@/lib/utils";

interface CourseParticipantsTabProps {
  participants: CourseParticipantDto[];
  canEdit: boolean;
  totalTrackableItems: number;
  currentUserId: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AB";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

function formatLastAccess(iso: string | null): string {
  if (!iso) return "Sin registro reciente";
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "Sin registro reciente";
  const diffMin = Math.floor((Date.now() - ts) / 60_000);
  if (diffMin < 2) return "En línea ahora";
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `Hace ${diffH} h`;
  return new Intl.DateTimeFormat("es-VE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(ts));
}

export function CourseParticipantsTab({
  participants,
  canEdit,
  totalTrackableItems,
  currentUserId,
}: CourseParticipantsTabProps) {
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "teacher" | "student">("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return participants.filter((p) => {
      if (roleFilter !== "all" && p.courseRole !== roleFilter) return false;
      if (!q) return true;
      return (
        p.fullName.toLowerCase().includes(q) ||
        (canEdit && (p.cedula ?? "").toLowerCase().includes(q))
      );
    });
  }, [canEdit, participants, roleFilter, search]);

  const teacherCount = participants.filter((p) => p.courseRole === "teacher").length;
  const studentCount = participants.filter((p) => p.courseRole === "student").length;

  return (
    <section className="space-y-4 rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
      <div className="flex flex-col justify-between gap-3 border-b border-border pb-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Participantes del Curso
          </h2>
          <p className="text-xs text-muted-foreground">
            {teacherCount} docente titular · {studentCount}{" "}
            {studentCount === 1 ? "estudiante matriculado" : "estudiantes matriculados"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-full border border-border bg-muted p-1">
            {(
              [
                { id: "all", label: `Todos (${participants.length})` },
                { id: "teacher", label: "Docente" },
                { id: "student", label: "Estudiantes" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRoleFilter(opt.id)}
                className={cn(
                  "siga-focus cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors",
                  roleFilter === opt.id
                    ? "siga-primary font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-56">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={canEdit ? "Buscar por nombre o cédula..." : "Buscar compañero..."}
              className="h-9 rounded-full bg-muted pl-8 text-xs"
            />
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <Empty className="rounded-[16px] border border-dashed border-border bg-muted/35 py-10">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Users aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle className="text-sm">
              Sin participantes con ese criterio
            </EmptyTitle>
            <EmptyDescription className="text-xs">
              Ajusta el buscador o el filtro de rol para ver el listado del curso.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-[16px] border border-border">
          {filtered.map((p) => {
            const pct =
              totalTrackableItems > 0
                ? Math.min(
                    100,
                    Math.round((p.completedItemsCount / totalTrackableItems) * 100)
                  )
                : 0;
            const showProgress =
              p.courseRole === "student" &&
              (canEdit || p.userId === currentUserId) &&
              totalTrackableItems > 0;

            return (
              <div
                key={`${p.courseRole}-${p.userId}`}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/35"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {p.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.avatarUrl}
                      alt={p.fullName}
                      referrerPolicy="no-referrer"
                      className="size-10 shrink-0 rounded-full border border-border object-cover"
                    />
                  ) : (
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--fy-soft)] text-xs font-semibold text-[var(--fy-text)]">
                      {getInitials(p.fullName)}
                    </span>
                  )}

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-foreground">
                        {p.fullName}
                      </span>
                      {p.courseRole === "teacher" ? (
                        <Badge className="rounded-full bg-[var(--fy-soft)] text-[10px] text-[var(--fy-text)]">
                          <UserCheck className="mr-1 size-3" aria-hidden="true" />
                          Docente titular
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="rounded-full text-[10px]">
                          Estudiante
                        </Badge>
                      )}
                      {p.userId === currentUserId ? (
                        <Badge variant="secondary" className="rounded-full text-[10px]">
                          Tú
                        </Badge>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Último acceso: {formatLastAccess(p.lastAccessedAt)}
                      {canEdit && p.cedula ? ` · Cédula ${p.cedula}` : ""}
                    </p>
                  </div>
                </div>

                {showProgress ? (
                  <div className="flex w-full items-center gap-2.5 sm:w-48">
                    <Progress value={pct} className="h-1.5" />
                    <span className="shrink-0 text-[11px] font-medium text-muted-foreground tabular-nums">
                      {p.completedItemsCount}/{totalTrackableItems} ({pct}%)
                    </span>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
