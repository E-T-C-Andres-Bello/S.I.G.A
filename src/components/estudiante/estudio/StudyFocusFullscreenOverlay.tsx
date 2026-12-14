"use client";

import * as React from "react";
import { motion } from "motion/react";
import {
  CheckCircle2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { cn } from "cn";
import { E_OUT } from "@/components/dashboard/AppPrimitives";
import {
  STUDY_AMBIENT_SOUNDS,
  STUDY_AMBIENT_SOUND_LABELS,
  type StudyAmbientSound,
} from "@/lib/validators/study-zone";

export interface StudyFocusFullscreenOverlayProps {
  open: boolean;
  phase: "focus" | "break";
  secondsLeft: number;
  totalSeconds: number;
  isRunning: boolean;
  subjectLabel: string;
  focusGoal: string;
  ambientSound: StudyAmbientSound;
  volume: number;
  onToggleRun: () => void;
  onReset: () => void;
  onCompleteNow: () => void;
  onSelectAmbient: (sound: StudyAmbientSound) => void;
  onChangeVolume: (vol: number) => void;
  onClose: () => void;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function StudyFocusFullscreenOverlay({
  open,
  phase,
  secondsLeft,
  totalSeconds,
  isRunning,
  subjectLabel,
  focusGoal,
  ambientSound,
  volume,
  onToggleRun,
  onReset,
  onCompleteNow,
  onSelectAmbient,
  onChangeVolume,
  onClose,
}: StudyFocusFullscreenOverlayProps) {
  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (
        e.code === "Space" &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        onToggleRun();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, onToggleRun]);

  if (!open) return null;

  const progress =
    totalSeconds > 0
      ? Math.min(1, Math.max(0, (totalSeconds - secondsLeft) / totalSeconds))
      : 0;
  const radius = 122;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Modo de enfoque inmersivo"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.28, ease: E_OUT }}
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[var(--fy-950)] px-6 py-7 text-white sm:px-10 sm:py-9"
    >
      {/* Barra superior */}
      <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white">
            <span
              className={cn(
                "size-2 rounded-full",
                phase === "focus" ? "bg-emerald-400" : "bg-amber-300"
              )}
            />
            {phase === "focus" ? "Bloque de enfoque" : "Descanso breve"}
          </span>
          <span className="rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white/85">
            {subjectLabel}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="siga-focus inline-flex h-10 items-center gap-2 rounded-full bg-white/12 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/20"
        >
          <Minimize2 className="size-4" aria-hidden="true" />
          <span>Salir (Esc)</span>
        </button>
      </div>

      {/* Centro: Reloj gigante y objetivo */}
      <div className="mx-auto flex w-full max-w-xl flex-col items-center text-center">
        {focusGoal.trim() ? (
          <p className="mb-6 max-w-md text-sm font-medium text-white/75 sm:text-base">
            Meta de esta sesión:{" "}
            <span className="font-semibold text-white">{focusGoal}</span>
          </p>
        ) : (
          <p className="mb-6 text-sm text-white/65">
            Respira profundo y concéntrate en una sola tarea a la vez.
          </p>
        )}

        <div className="relative grid size-[276px] place-items-center sm:size-[300px]">
          <svg
            viewBox="0 0 280 280"
            className="size-full -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="140"
              cy="140"
              r={radius}
              fill="none"
              stroke="rgb(255 255 255 / 0.12)"
              strokeWidth="10"
            />
            <circle
              cx="140"
              cy="140"
              r={radius}
              fill="none"
              stroke="var(--fy-400)"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{ transition: "stroke-dashoffset 0.5s ease" }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[64px] font-semibold leading-none tracking-[-0.04em] tabular-nums sm:text-[74px]">
              {formatClock(secondsLeft)}
            </span>
            <span className="mt-2.5 text-xs font-medium text-white/65">
              {isRunning ? "En curso · Espacio para pausar" : "En pausa · Espacio para iniciar"}
            </span>
          </div>
        </div>

        {/* Controles principales */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onReset}
            aria-label="Reiniciar reloj"
            className="siga-focus grid size-12 place-items-center rounded-full bg-white/12 text-white transition-colors hover:bg-white/20"
          >
            <RotateCcw className="size-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onToggleRun}
            className="siga-focus inline-flex h-12 min-w-[164px] items-center justify-center gap-2 rounded-full bg-white px-7 text-sm font-semibold text-[var(--fy-950)] transition-transform active:scale-[0.98]"
          >
            {isRunning ? (
              <>
                <Pause className="size-4" aria-hidden="true" />
                <span>Pausar</span>
              </>
            ) : (
              <>
                <Play className="size-4" aria-hidden="true" />
                <span>{secondsLeft < totalSeconds ? "Continuar" : "Iniciar"}</span>
              </>
            )}
          </button>

          {phase === "focus" && secondsLeft < totalSeconds ? (
            <button
              type="button"
              onClick={onCompleteNow}
              className="siga-focus inline-flex h-12 items-center gap-2 rounded-full bg-white/12 px-5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
            >
              <CheckCircle2 className="size-4" aria-hidden="true" />
              <span>Registrar sesión</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Pie: Paisajes sonoros 100 % offline */}
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center justify-between gap-3 rounded-[20px] bg-white/8 px-4 py-3 sm:flex-row sm:px-5">
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {STUDY_AMBIENT_SOUNDS.map((sound) => {
            const active = ambientSound === sound;
            return (
              <button
                key={sound}
                type="button"
                onClick={() => onSelectAmbient(sound)}
                className={cn(
                  "siga-focus rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-white text-[var(--fy-950)] font-semibold"
                    : "text-white/75 hover:bg-white/10 hover:text-white"
                )}
              >
                {STUDY_AMBIENT_SOUND_LABELS[sound]}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          {ambientSound === "none" || volume === 0 ? (
            <VolumeX className="size-4 text-white/60" aria-hidden="true" />
          ) : (
            <Volume2 className="size-4 text-white/85" aria-hidden="true" />
          )}
          <input
            type="range"
            aria-label="Volumen del ambiente sonoro"
            min={0}
            max={100}
            value={Math.round(volume * 100)}
            onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
            className="h-1.5 w-24 cursor-pointer accent-white"
          />
        </div>
      </div>
    </motion.div>
  );
}
