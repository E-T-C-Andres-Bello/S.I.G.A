"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { cn } from "cn";

export interface WrittenStroke {
  id: string;
  d: string;
  delay: number;
  duration: number;
  strokeWidth: number;
  opacity?: number;
}

export interface WrittenDockTransform {
  dx: number;
  dy: number;
  scale: number;
}

const EASE_AIR: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Trazos caligráficos escritos a mano para "SIGA" (viewBox 0 0 380 148)
 * más la rúbrica sutil sobre el subtítulo institucional.
 */
export const SIGA_WRITTEN_STROKES: WrittenStroke[] = [
  {
    id: "S",
    d: "M 88 28 C 78 14, 38 14, 30 34 C 24 50, 88 54, 86 76 C 84 96, 42 100, 24 84",
    delay: 0.06,
    duration: 0.42,
    strokeWidth: 7.4,
  },
  {
    id: "I-top",
    d: "M 122 24 C 134 22, 148 22, 160 23",
    delay: 0.44,
    duration: 0.14,
    strokeWidth: 6.4,
  },
  {
    id: "I-stem",
    d: "M 142 24 C 139 48, 136 72, 134 92",
    delay: 0.54,
    duration: 0.18,
    strokeWidth: 7.4,
  },
  {
    id: "I-base",
    d: "M 116 93 C 128 92, 144 92, 156 91",
    delay: 0.68,
    duration: 0.14,
    strokeWidth: 6.4,
  },
  {
    id: "G",
    d: "M 252 30 C 238 14, 194 18, 184 56 C 176 86, 206 100, 238 92 C 252 88, 258 76, 258 60 L 226 60",
    delay: 0.78,
    duration: 0.42,
    strokeWidth: 7.4,
  },
  {
    id: "A-peak",
    d: "M 280 93 C 292 66, 306 38, 318 20 C 328 40, 338 68, 352 93",
    delay: 1.12,
    duration: 0.3,
    strokeWidth: 7.4,
  },
  {
    id: "A-bar",
    d: "M 294 67 C 314 64, 334 62, 358 60",
    delay: 1.36,
    duration: 0.16,
    strokeWidth: 6.6,
  },
  {
    id: "flourish",
    d: "M 46 108 C 138 103, 246 103, 336 107",
    delay: 1.38,
    duration: 0.24,
    strokeWidth: 2.2,
    opacity: 0.72,
  },
];

/**
 * Calcula el desplazamiento y la escala exactos desde el centro del viewport
 * para que el logo escrito grande aterrice píxel por píxel sobre el logo del header.
 */
export function computeWrittenDockTransform(
  viewportW: number,
  viewportH: number,
  introWidth: number,
  headerRect: { left: number; top: number; width: number; height: number }
): WrittenDockTransform {
  const safeIntroW = Math.max(1, introWidth);
  const centerX = viewportW * 0.5;
  const centerY = viewportH * 0.5;
  const targetCenterX = headerRect.left + headerRect.width * 0.5;
  const targetCenterY = headerRect.top + headerRect.height * 0.5;

  return {
    dx: targetCenterX - centerX,
    dy: targetCenterY - centerY,
    scale: Math.max(0.05, headerRect.width / safeIntroW),
  };
}

export interface SigaWrittenLogoProps {
  animated?: boolean;
  className?: string;
  subtitle?: string;
}

/**
 * Logotipo escrito caligráfico único de S.I.G.A. + "E.T.C. Andrés Bello".
 * Se reutiliza idéntico en la apertura, el encabezado y el cierre del footer.
 */
export function SigaWrittenLogo({
  animated = false,
  className,
  subtitle = "E.T.C. Andrés Bello",
}: SigaWrittenLogoProps) {
  return (
    <svg
      viewBox="0 0 380 148"
      fill="none"
      role="img"
      aria-hidden="true"
      className={cn(
        "block h-auto w-full overflow-visible drop-shadow-[0_6px_18px_rgba(2,6,23,0.28)]",
        className
      )}
    >
      {SIGA_WRITTEN_STROKES.map((stroke) => {
        const targetOpacity = stroke.opacity ?? 1;
        if (!animated) {
          return (
            <path
              key={stroke.id}
              d={stroke.d}
              stroke="currentColor"
              strokeWidth={stroke.strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity={targetOpacity}
            />
          );
        }

        return (
          <motion.path
            key={stroke.id}
            d={stroke.d}
            stroke="currentColor"
            strokeWidth={stroke.strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: targetOpacity }}
            transition={{
              pathLength: {
                delay: stroke.delay,
                duration: stroke.duration,
                ease: EASE_AIR,
              },
              opacity: {
                delay: stroke.delay,
                duration: Math.min(0.22, stroke.duration),
                ease: "easeOut",
              },
            }}
          />
        );
      })}

      {animated ? (
        <motion.text
          x="190"
          y="135"
          textAnchor="middle"
          fill="currentColor"
          fillOpacity="0.92"
          fontSize="23"
          fontWeight="500"
          letterSpacing="0.14em"
          style={{ fontFamily: "var(--font-hero), Inter, sans-serif" }}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.32, duration: 0.36, ease: EASE_AIR }}
        >
          {subtitle}
        </motion.text>
      ) : (
        <text
          x="190"
          y="135"
          textAnchor="middle"
          fill="currentColor"
          fillOpacity="0.92"
          fontSize="23"
          fontWeight="500"
          letterSpacing="0.14em"
          style={{ fontFamily: "var(--font-hero), Inter, sans-serif" }}
        >
          {subtitle}
        </text>
      )}
    </svg>
  );
}

export interface SigaWrittenIntroProps {
  headerTargetRef: React.RefObject<HTMLElement | null>;
  onHeaderDock: () => void;
  onComplete: (early?: boolean) => void;
}

/**
 * Secuencia de apertura: dibuja el logo escrito "SIGA / E.T.C. Andrés Bello" en grande
 * al centro del cielo y lo traslada exactamente al centro del encabezado.
 */
export function SigaWrittenIntro({
  headerTargetRef,
  onHeaderDock,
  onComplete,
}: SigaWrittenIntroProps) {
  const logoWrapRef = useRef<HTMLDivElement>(null);
  const dockedRef = useRef(false);
  const finishedRef = useRef(false);
  const callbacksRef = useRef({ onHeaderDock, onComplete });
  const [flyTarget, setFlyTarget] = useState<WrittenDockTransform | null>(null);
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    callbacksRef.current = { onHeaderDock, onComplete };
  }, [onHeaderDock, onComplete]);

  useEffect(() => {
    const fireDock = () => {
      if (dockedRef.current) return;
      dockedRef.current = true;
      callbacksRef.current.onHeaderDock();
    };

    const fireComplete = (early = false) => {
      fireDock();
      if (finishedRef.current) return;
      finishedRef.current = true;
      callbacksRef.current.onComplete(early);
    };

    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      const rmTimer = window.setTimeout(() => fireComplete(true), 0);
      return () => window.clearTimeout(rmTimer);
    }

    const onScroll = () => {
      if (window.scrollY > 56) {
        fireComplete(true);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    const flyTimer = window.setTimeout(() => {
      if (finishedRef.current) return;
      const targetEl = headerTargetRef.current;
      const introEl = logoWrapRef.current;
      const vpW = window.innerWidth;
      const vpH = window.innerHeight;
      const introWidth = introEl
        ? introEl.getBoundingClientRect().width
        : Math.min(500, Math.max(270, vpW * 0.72));
      const headerRect = targetEl
        ? targetEl.getBoundingClientRect()
        : {
            left: vpW * 0.5 - 75,
            top: 20,
            width: Math.min(150, Math.max(132, vpW * 0.36)),
            height: 58,
          };

      setFlyTarget(
        computeWrittenDockTransform(vpW, vpH, introWidth, headerRect)
      );
    }, 1700);

    const dockTimer = window.setTimeout(() => {
      if (finishedRef.current) return;
      fireDock();
      setFadingOut(true);
    }, 2460);

    const doneTimer = window.setTimeout(() => {
      fireComplete(false);
    }, 2620);

    const failSafeTimer = window.setTimeout(() => {
      fireComplete(false);
    }, 2950);

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(flyTimer);
      window.clearTimeout(dockTimer);
      window.clearTimeout(doneTimer);
      window.clearTimeout(failSafeTimer);
    };
  }, [headerTargetRef]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[35] flex items-center justify-center overflow-hidden"
    >
      <motion.div
        ref={logoWrapRef}
        initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
        animate={
          flyTarget
            ? {
                x: flyTarget.dx,
                y: flyTarget.dy,
                scale: flyTarget.scale,
                opacity: fadingOut ? 0 : 1,
              }
            : { x: 0, y: 0, scale: 1, opacity: 1 }
        }
        transition={
          fadingOut
            ? { opacity: { duration: 0.12, ease: "easeOut" } }
            : flyTarget
              ? { duration: 0.78, ease: EASE_AIR }
              : { duration: 0 }
        }
        className="w-[clamp(270px,72vw,500px)] text-white will-change-transform"
        style={{ transformOrigin: "center center" }}
      >
        <SigaWrittenLogo animated />
      </motion.div>
    </div>
  );
}
