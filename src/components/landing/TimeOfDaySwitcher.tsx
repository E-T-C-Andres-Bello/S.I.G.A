"use client";

import React, { useCallback, useRef } from "react";
import { motion } from "motion/react";
import { MoonStar, Sun, Sunrise, Sunset } from "lucide-react";
import { cn } from "cn";
import {
  TIME_OF_DAY_CONFIG,
  TIME_OF_DAY_ORDER,
  type TimeOfDay,
} from "./time-of-day";

const TOD_ICONS: Record<TimeOfDay, React.ComponentType<{ className?: string }>> = {
  amanecer: Sunrise,
  dia: Sun,
  tarde: Sunset,
  noche: MoonStar,
};

export interface TimeOfDaySwitcherProps {
  value: TimeOfDay;
  onChange: (next: TimeOfDay) => void;
}

/**
 * Selector lateral derecho estilo Air (Amanecer · Día · Tarde · Noche)
 * con píldora activa animada mediante spring, navegación por teclado
 * y etiqueta flotante al pasar el cursor.
 */
export function TimeOfDaySwitcher({
  value,
  onChange,
}: TimeOfDaySwitcherProps) {
  const buttonsRef = useRef<(HTMLButtonElement | null)[]>([]);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const idx = TIME_OF_DAY_ORDER.indexOf(value);
      if (idx < 0) return;

      let nextIdx: number | null = null;
      if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        nextIdx = (idx + 1) % TIME_OF_DAY_ORDER.length;
      } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        nextIdx =
          (idx - 1 + TIME_OF_DAY_ORDER.length) % TIME_OF_DAY_ORDER.length;
      } else if (event.key === "Home") {
        nextIdx = 0;
      } else if (event.key === "End") {
        nextIdx = TIME_OF_DAY_ORDER.length - 1;
      }

      if (nextIdx !== null) {
        event.preventDefault();
        const nextTod = TIME_OF_DAY_ORDER[nextIdx];
        onChange(nextTod);
        buttonsRef.current[nextIdx]?.focus();
      }
    },
    [onChange, value]
  );

  return (
    <aside
      aria-label="Selector de ambiente del cielo"
      className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-40 -translate-x-1/2 xl:top-1/2 xl:right-4 xl:bottom-auto xl:left-auto xl:translate-x-0 xl:-translate-y-1/2"
    >
      <div
        role="radiogroup"
        aria-label="Cambiar momento del día"
        onKeyDown={handleKeyDown}
        className="flex flex-row items-center gap-1 rounded-2xl border border-white/25 bg-[#091229]/55 p-1.5 shadow-[0_14px_38px_-12px_rgba(2,6,23,0.6)] backdrop-blur-xl transition-colors xl:flex-col xl:bg-[#091229]/40"
      >
        {TIME_OF_DAY_ORDER.map((tod, idx) => {
          const Icon = TOD_ICONS[tod];
          const config = TIME_OF_DAY_CONFIG[tod];
          const active = value === tod;

          return (
            <button
              key={tod}
              ref={(el) => {
                buttonsRef.current[idx] = el;
              }}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={`${config.label} — ${config.shortDesc}`}
              tabIndex={active ? 0 : -1}
              onClick={() => onChange(tod)}
              className={cn(
                "group relative flex size-9 cursor-pointer items-center justify-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
                active
                  ? "text-[#091229]"
                  : "text-white/78 hover:text-white"
              )}
            >
              {active ? (
                <motion.span
                  layoutId="siga-tod-thumb"
                  transition={{
                    type: "spring",
                    stiffness: 420,
                    damping: 32,
                  }}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-xl bg-white shadow-[0_6px_18px_-4px_rgba(2,6,23,0.45)]"
                />
              ) : null}

              <Icon
                className="relative z-10 size-4 transition-transform duration-200 group-hover:scale-110"
                aria-hidden="true"
              />

              {/* Etiqueta flotante a la izquierda en escritorio (hover/teclado) */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-full mr-3 hidden -translate-y-1/2 translate-x-1.5 items-center gap-1.5 rounded-full border border-white/20 bg-[#071128]/88 px-3 py-1 text-[11px] font-medium whitespace-nowrap text-white opacity-0 shadow-lg backdrop-blur-md transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 xl:inline-flex"
              >
                <span>{config.label}</span>
              </span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
