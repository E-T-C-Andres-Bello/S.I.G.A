"use client";

import Link from "next/link";
import { ArrowUpRight, Flame, Layers, ListTodo, Timer } from "lucide-react";
import { AppCard, AppCardTitle } from "@/components/dashboard/AppPrimitives";
import type { StudyHomePulseData } from "@/lib/validators/study-zone";

export function StudyHomePulseCard({ pulse }: { pulse: StudyHomePulseData }) {
  return (
    <AppCard className="flex flex-col justify-between gap-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <AppCardTitle>Zona de Estudio Offline</AppCardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Pomodoro, flashcards SM-2 y apuntes Cornell disponibles sin internet
          </p>
        </div>
        <Link
          href="/estudiante/estudio"
          className="siga-focus inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[var(--fy-soft)] px-3.5 text-xs font-semibold text-[var(--fy-text)] transition-opacity hover:opacity-85"
        >
          <span>Abrir</span>
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-[14px] bg-muted px-3 py-2.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <Flame className="size-3.5 text-[var(--fy-mark)]" aria-hidden="true" />
            Racha
          </span>
          <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
            {pulse.currentStreakDays}{" "}
            <span className="text-xs font-medium text-muted-foreground">
              {pulse.currentStreakDays === 1 ? "día" : "días"}
            </span>
          </p>
        </div>

        <div className="rounded-[14px] bg-muted px-3 py-2.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <Timer className="size-3.5 text-[var(--fy-mark)]" aria-hidden="true" />
            Semana
          </span>
          <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
            {pulse.weeklyMinutes}{" "}
            <span className="text-xs font-medium text-muted-foreground">min</span>
          </p>
        </div>

        <div className="rounded-[14px] bg-muted px-3 py-2.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <Layers className="size-3.5 text-[var(--fy-mark)]" aria-hidden="true" />
            Repasar hoy
          </span>
          <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
            {pulse.dueFlashcardsCount}
          </p>
        </div>

        <div className="rounded-[14px] bg-muted px-3 py-2.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <ListTodo
              className="size-3.5 text-[var(--fy-mark)]"
              aria-hidden="true"
            />
            Pendientes
          </span>
          <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
            {pulse.pendingTasksCount}
          </p>
        </div>
      </div>
    </AppCard>
  );
}
