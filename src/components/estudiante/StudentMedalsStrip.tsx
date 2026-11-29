"use client";

import * as React from "react";
import { motion } from "motion/react";
import {
  Award,
  CalendarCheck,
  Lock,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { cn } from "cn";
import { rowV } from "@/components/dashboard/AppPrimitives";
import { Progress } from "@/components/ui/progress";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { StudentMedal } from "@/features/estudiante/medals";

export interface StudentMedalsStripProps {
  medals: StudentMedal[];
  /** Cuando se muestra incrustado dentro de una `AppCard` del dashboard (formato filas compactas estilo Fernly). */
  embedded?: boolean;
}

const MEDAL_ICON_BY_ID: Record<string, typeof Award> = {
  "asistencia-ejemplar": CalendarCheck,
  "cuadro-honor": Award,
  "invicto-lapso": Sparkles,
  "avance-lapso": TrendingUp,
  "workspace-verificado": ShieldCheck,
};

/**
 * Franja de logros académicos reales calculados a partir de calificaciones,
 * asistencia y verificación institucional.
 */
export function StudentMedalsStrip({
  medals,
  embedded = false,
}: StudentMedalsStripProps) {
  const unlockedCount = medals.filter((m) => m.unlocked).length;

  if (embedded) {
    return (
      <div className="min-w-0 w-full">
        <div className="mb-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="truncate">Insignias oficiales del momento</span>
          <span className="shrink-0 rounded-full bg-[var(--fy-soft)] px-2.5 py-0.5 font-semibold tabular-nums text-[var(--fy-text)]">
            {unlockedCount} / {medals.length}
          </span>
        </div>

        <ul className="flex min-w-0 flex-col gap-2.5">
          {medals.map((medal, idx) => {
            const Icon = MEDAL_ICON_BY_ID[medal.id] ?? Award;
            return (
              <Tooltip key={medal.id}>
                <TooltipTrigger asChild>
                  <motion.li
                    custom={idx}
                    variants={rowV}
                    initial="hidden"
                    animate="show"
                    className="flex w-full min-w-0 items-center gap-3 overflow-hidden rounded-[14px] bg-muted/75 px-3 py-2.5 transition-colors hover:bg-muted"
                  >
                    <span
                      className={cn(
                        "grid size-9 shrink-0 place-items-center rounded-full",
                        medal.unlocked
                          ? "siga-primary text-white"
                          : "bg-card text-muted-foreground shadow-xs"
                      )}
                    >
                      {medal.unlocked ? (
                        <Icon className="size-4" aria-hidden="true" />
                      ) : (
                        <Lock className="size-3.5" aria-hidden="true" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1 overflow-hidden">
                      <p className="truncate text-[13.5px] font-semibold leading-tight text-foreground">
                        {medal.title}
                      </p>
                      <p className="mt-0.5 truncate text-[12px] text-[var(--fy-faint)]">
                        {medal.progressLabel} ·{" "}
                        <span className="text-muted-foreground">
                          {medal.description}
                        </span>
                      </p>
                    </div>

                    <span
                      className={cn(
                        "shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-medium shadow-[inset_0_0_0_1px_currentColor]",
                        medal.unlocked
                          ? "bg-[var(--fy-soft)] text-[var(--fy-text)]"
                          : "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]"
                      )}
                    >
                      {medal.unlocked ? "Obtenida" : `${medal.progressPercent}%`}
                    </span>
                  </motion.li>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-60">
                  {medal.description} ({medal.progressLabel})
                </TooltipContent>
              </Tooltip>
            );
          })}
        </ul>
      </div>
    );
  }

  return (
    <section
      aria-label="Medallas de desempeño y puntualidad"
      className="rounded-[20px] bg-card p-[18px] shadow-[var(--fy-shadow)] sm:p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-foreground">
            Medallas de Desempeño y Puntualidad
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Insignias desbloqueadas automáticamente según tu asistencia y
            rendimiento oficial del momento.
          </p>
        </div>
        <span className="rounded-full bg-[var(--fy-soft)] px-3 py-1 text-xs font-semibold tabular-nums text-[var(--fy-text)]">
          {unlockedCount} / {medals.length} desbloqueadas
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {medals.map((medal) => {
          const Icon = MEDAL_ICON_BY_ID[medal.id] ?? Award;

          return (
            <Tooltip key={medal.id}>
              <TooltipTrigger asChild>
                <div
                  className={cn(
                    "flex flex-col justify-between gap-2.5 rounded-[14px] p-3.5 transition-colors",
                    medal.unlocked
                      ? "bg-[var(--fy-soft)]"
                      : "bg-muted opacity-85"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-full",
                        medal.unlocked
                          ? "siga-primary text-white"
                          : "bg-card text-muted-foreground"
                      )}
                    >
                      {medal.unlocked ? (
                        <Icon className="size-4" aria-hidden="true" />
                      ) : (
                        <Lock className="size-3.5" aria-hidden="true" />
                      )}
                    </span>

                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
                        medal.unlocked
                          ? "bg-card text-[var(--fy-text)]"
                          : "bg-card text-muted-foreground"
                      )}
                    >
                      {medal.unlocked ? "Obtenida" : "En progreso"}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-[13px] font-semibold leading-snug text-foreground">
                      {medal.title}
                    </h3>
                    <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-muted-foreground">
                      {medal.description}
                    </p>
                  </div>

                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px] tabular-nums text-muted-foreground">
                      <span>Progreso</span>
                      <span className="font-semibold text-foreground">
                        {medal.progressLabel}
                      </span>
                    </div>
                    <Progress
                      value={medal.progressPercent}
                      aria-label={`Progreso de medalla ${medal.title}: ${medal.progressPercent}%`}
                      className="h-1.5"
                    />
                  </div>
                </div>
              </TooltipTrigger>
              <TooltipContent side="top" className="max-w-56">
                {medal.description}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>
    </section>
  );
}
