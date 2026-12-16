"use client";

import * as React from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";

export type RobotMood =
  | "idle"
  | "typing"
  | "thinking"
  | "happy"
  | "curious"
  | "guardrail"
  | "petted";

interface SocraticRobotMascotProps {
  mood?: RobotMood;
  size?: "md" | "lg";
  onPet?: () => void;
}

/**
 * Mascota Robot Interactiva del Tutor Socrático IA:
 * - Sigue el puntero del ratón con `useMotionValue` + `useSpring` (0 re-renders).
 * - Cambia postura, visor, antena y expresiones según la acción del estudiante.
 */
export function SocraticRobotMascot({
  mood = "idle",
  size = "lg",
  onPet,
}: SocraticRobotMascotProps) {
  const containerRef = React.useRef<HTMLButtonElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const [blinking, setBlinking] = React.useState(false);

  const rawEyeX = useMotionValue(0);
  const rawEyeY = useMotionValue(0);
  const rawHeadX = useMotionValue(0);
  const rawHeadY = useMotionValue(0);
  const rawHeadRot = useMotionValue(0);
  const rawAntennaRot = useMotionValue(0);

  const springCfg = { stiffness: 210, damping: 20, mass: 0.55 };
  const eyeX = useSpring(rawEyeX, springCfg);
  const eyeY = useSpring(rawEyeY, springCfg);
  const headX = useSpring(rawHeadX, springCfg);
  const headY = useSpring(rawHeadY, springCfg);
  const headRot = useSpring(rawHeadRot, { stiffness: 160, damping: 18 });
  const antennaRot = useSpring(rawAntennaRot, { stiffness: 140, damping: 12 });

  // Seguimiento del puntero sin re-renders
  React.useEffect(() => {
    if (prefersReducedMotion) return;

    const handlePointerMove = (e: PointerEvent) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const normX = Math.max(-1, Math.min(1, dx / 280));
      const normY = Math.max(-1, Math.min(1, dy / 240));

      rawEyeX.set(normX * 7.5);
      rawEyeY.set(normY * 5.2);
      rawHeadX.set(normX * 3.5);
      rawHeadY.set(normY * 2.5);
      rawHeadRot.set(normX * 6.5);
      rawAntennaRot.set(-normX * 9);
    };

    const handlePointerLeave = () => {
      rawEyeX.set(0);
      rawEyeY.set(0);
      rawHeadX.set(0);
      rawHeadY.set(0);
      rawHeadRot.set(0);
      rawAntennaRot.set(0);
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("blur", handlePointerLeave);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("blur", handlePointerLeave);
    };
  }, [
    prefersReducedMotion,
    rawAntennaRot,
    rawEyeX,
    rawEyeY,
    rawHeadRot,
    rawHeadX,
    rawHeadY,
  ]);

  // Mirada atenta hacia abajo cuando el estudiante escribe
  React.useEffect(() => {
    if (prefersReducedMotion) return;
    if (mood === "typing") {
      rawEyeY.set(5.5);
      rawHeadY.set(3);
    } else if (mood === "idle") {
      rawHeadY.set(0);
    }
  }, [mood, prefersReducedMotion, rawEyeY, rawHeadY]);

  // Parpadeo natural en reposo / curioso / escribiendo
  React.useEffect(() => {
    if (prefersReducedMotion) return;
    if (mood !== "idle" && mood !== "typing" && mood !== "curious") return;

    let innerTimeout: number | null = null;
    const interval = window.setInterval(() => {
      setBlinking(true);
      innerTimeout = window.setTimeout(() => {
        setBlinking(false);
      }, 150);
    }, 3900);

    return () => {
      window.clearInterval(interval);
      if (innerTimeout !== null) window.clearTimeout(innerTimeout);
    };
  }, [mood, prefersReducedMotion]);

  const isAmberVisor = mood === "guardrail";
  const isThinking = mood === "thinking";
  const isHappy = mood === "happy" || mood === "petted";
  const isCurious = mood === "curious";

  const bodyAnimate = prefersReducedMotion
    ? {}
    : mood === "happy" || mood === "petted"
      ? { y: [0, -8, 0, -4, 0], rotate: [0, -3, 3, 0] }
      : mood === "guardrail"
        ? { x: [0, -6, 6, -4, 4, 0], y: 0 }
        : mood === "thinking"
          ? { y: [0, -4, 0], rotate: [-2.5, 2.5, -2.5] }
          : mood === "curious"
            ? { y: -2, rotate: 6 }
            : mood === "typing"
              ? { y: 3, rotate: 0 }
              : { y: [0, -4, 0], rotate: 0 };

  const bodyTransition =
    mood === "idle" || mood === "thinking"
      ? { duration: 3.2, repeat: Infinity, ease: "easeInOut" as const }
      : { duration: 0.5, ease: "easeOut" as const };

  return (
    <button
      ref={containerRef}
      type="button"
      onClick={onPet}
      aria-label="Tutor Socrático interactivo, haz clic para saludarlo"
      className={cn(
        "siga-focus group relative flex cursor-pointer items-center justify-center rounded-full select-none",
        size === "lg" ? "size-28 sm:size-32" : "size-16"
      )}
    >
      {/* Halo suave tonal detrás del robot */}
      <span
        aria-hidden="true"
        className="absolute inset-2 rounded-full transition-transform duration-300 group-hover:scale-105"
        style={{
          background: isAmberVisor
            ? "radial-gradient(circle, var(--fy-amber-bg) 0%, transparent 72%)"
            : "radial-gradient(circle, var(--fy-soft) 0%, transparent 72%)",
        }}
      />

      <motion.svg
        viewBox="0 0 160 160"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative z-10 size-full overflow-visible"
        animate={bodyAnimate}
        transition={bodyTransition}
      >
        {/* Destellos de alegría al felicitar o acariciar */}
        {isHappy ? (
          <g>
            <motion.path
              d="M26 42 L30 34 L34 42 L42 46 L34 50 L30 58 L26 50 L18 46 Z"
              fill="var(--fy-400)"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: [0.6, 1.15, 0.9], opacity: [0, 1, 0.8] }}
              transition={{ duration: 0.6 }}
            />
            <motion.path
              d="M128 32 L131 26 L134 32 L140 35 L134 38 L131 44 L128 38 L122 35 Z"
              fill="var(--fy-600)"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: [0.6, 1.2, 0.95], opacity: [0, 1, 0.85] }}
              transition={{ duration: 0.7, delay: 0.08 }}
            />
          </g>
        ) : null}

        {/* Sombra proyectada en la base */}
        <ellipse
          cx="80"
          cy="144"
          rx="32"
          ry="6"
          fill="currentColor"
          className="text-foreground/10"
        />

        {/* Cuerpo / Base compacta del robot */}
        <rect
          x="52"
          y="108"
          width="56"
          height="26"
          rx="13"
          fill="var(--card)"
          stroke="var(--border)"
          strokeWidth="3"
        />
        <rect
          x="66"
          y="116"
          width="28"
          height="8"
          rx="4"
          fill="var(--fy-soft)"
        />
        <circle cx="74" cy="120" r="2.2" fill="var(--fy-700)" />
        <circle cx="80" cy="120" r="2.2" fill="var(--fy-600)" />
        <circle cx="86" cy="120" r="2.2" fill="var(--fy-400)" />

        {/* Manitas laterales flotantes */}
        <motion.rect
          x="37"
          y="110"
          width="11"
          height="18"
          rx="5.5"
          fill="var(--card)"
          stroke="var(--border)"
          strokeWidth="3"
          style={{ transformOrigin: "42px 114px" }}
          animate={
            isHappy
              ? { y: [0, -7, 0], rotate: [-14, 10, -14] }
              : isThinking
                ? { y: -3, rotate: 10 }
                : mood === "typing"
                  ? { y: 2, rotate: -6 }
                  : { y: 0, rotate: 0 }
          }
          transition={{ duration: 0.45 }}
        />
        <motion.rect
          x="112"
          y="110"
          width="11"
          height="18"
          rx="5.5"
          fill="var(--card)"
          stroke="var(--border)"
          strokeWidth="3"
          style={{ transformOrigin: "118px 114px" }}
          animate={
            isHappy
              ? { y: [0, -7, 0], rotate: [14, -10, 14] }
              : isThinking
                ? { y: -3, rotate: -10 }
                : mood === "typing"
                  ? { y: 2, rotate: 6 }
                  : { y: 0, rotate: 0 }
          }
          transition={{ duration: 0.45 }}
        />

        {/* Grupo de Cabeza + Antena que sigue sutilmente al ratón */}
        <motion.g
          style={{
            x: headX,
            y: headY,
            rotate: headRot,
            transformOrigin: "80px 80px",
          }}
        >
          {/* Antena */}
          <motion.g
            style={{
              rotate: antennaRot,
              transformOrigin: "80px 44px",
            }}
          >
            <line
              x1="80"
              y1="44"
              x2="80"
              y2="24"
              stroke="var(--border)"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <motion.circle
              cx="80"
              cy="20"
              r="7.5"
              fill={isAmberVisor ? "var(--fy-amber)" : "var(--fy-700)"}
              animate={
                isThinking
                  ? { scale: [1, 1.32, 1], opacity: [0.85, 1, 0.85] }
                  : isHappy
                    ? { scale: [1, 1.25, 1] }
                    : { scale: 1 }
              }
              transition={
                isThinking
                  ? { duration: 0.9, repeat: Infinity }
                  : { duration: 0.4 }
              }
            />
            <circle cx="77.8" cy="17.8" r="2.2" fill="#ffffff" opacity="0.7" />
          </motion.g>

          {/* Orejas / Sensores laterales */}
          <rect
            x="29"
            y="64"
            width="10"
            height="24"
            rx="5"
            fill="var(--fy-700)"
          />
          <rect
            x="121"
            y="64"
            width="10"
            height="24"
            rx="5"
            fill="var(--fy-700)"
          />

          {/* Carcasa exterior de cabeza */}
          <rect
            x="35"
            y="42"
            width="90"
            height="68"
            rx="26"
            fill="var(--card)"
            stroke="var(--border)"
            strokeWidth="3.5"
          />

          {/* Visor oscuro / de alto contraste */}
          <rect
            x="45"
            y="52"
            width="70"
            height="46"
            rx="17"
            fill="#0f172a"
            stroke={isAmberVisor ? "var(--fy-amber)" : "var(--fy-700)"}
            strokeWidth="2.5"
          />

          {/* Brillo diagonal sutil del visor */}
          <path
            d="M52 57 Q66 55 76 57"
            stroke="#ffffff"
            strokeOpacity="0.2"
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          {/* Ojos / Expresiones siguiendo el cursor */}
          <motion.g style={{ x: eyeX, y: eyeY }}>
            {isThinking ? (
              /* Puntos de procesamiento en el visor */
              <g>
                {[0, 1, 2].map((dotIdx) => (
                  <motion.circle
                    key={dotIdx}
                    cx={67 + dotIdx * 13}
                    cy={75}
                    r={4.2}
                    fill="#60a5fa"
                    animate={{ y: [0, -5, 0], opacity: [0.45, 1, 0.45] }}
                    transition={{
                      duration: 0.75,
                      repeat: Infinity,
                      delay: dotIdx * 0.16,
                    }}
                  />
                ))}
              </g>
            ) : isHappy ? (
              /* Ojos felices arqueados (^ ^) */
              <g>
                <path
                  d="M58 76 Q65 66 72 76"
                  stroke="#38bdf8"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  fill="none"
                />
                <path
                  d="M88 76 Q95 66 102 76"
                  stroke="#38bdf8"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  fill="none"
                />
                <path
                  d="M72 84 Q80 90 88 84"
                  stroke="#38bdf8"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  fill="none"
                />
              </g>
            ) : blinking ? (
              /* Parpadeo natural */
              <g>
                <line
                  x1="58"
                  y1="74"
                  x2="71"
                  y2="74"
                  stroke="#60a5fa"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
                <line
                  x1="89"
                  y1="74"
                  x2="102"
                  y2="74"
                  stroke="#60a5fa"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              </g>
            ) : (
              /* Ojos expresivos que miran hacia el puntero */
              <g>
                <rect
                  x="58"
                  y={isCurious ? "65" : "66"}
                  width="12"
                  height={isCurious ? "16" : "15"}
                  rx="6"
                  fill={isAmberVisor ? "#fbbf24" : "#38bdf8"}
                />
                <rect
                  x="90"
                  y={isCurious ? "63" : "66"}
                  width="12"
                  height={isCurious ? "18" : "15"}
                  rx="6"
                  fill={isAmberVisor ? "#fbbf24" : "#38bdf8"}
                />
                {/* Reflejos dentro de las pupilas */}
                <circle cx="62" cy="70" r="2.2" fill="#ffffff" opacity="0.9" />
                <circle cx="94" cy="70" r="2.2" fill="#ffffff" opacity="0.9" />

                {/* Boca sutil según estado */}
                {mood === "typing" ? (
                  <rect
                    x="73"
                    y="85"
                    width="14"
                    height="3.2"
                    rx="1.6"
                    fill="#93c5fd"
                  />
                ) : isAmberVisor ? (
                  <path
                    d="M73 87 Q80 83 87 87"
                    stroke="#fbbf24"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    fill="none"
                  />
                ) : (
                  <path
                    d="M74 85 Q80 88.5 86 85"
                    stroke="#93c5fd"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    fill="none"
                  />
                )}
              </g>
            )}
          </motion.g>
        </motion.g>
      </motion.svg>
    </button>
  );
}

function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}
