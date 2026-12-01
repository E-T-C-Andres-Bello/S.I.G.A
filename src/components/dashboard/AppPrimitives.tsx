"use client";

import * as React from "react";
import Link from "next/link";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  type Variants,
} from "motion/react";
import {
  ArrowUpRight,
  Check,
  ChevronUp,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";

/* ------------------------------------------------------------------ curves */

export const E_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const E_P4: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const E_IN: [number, number, number, number] = [0.4, 0, 1, 1];
export const E_INOUT: [number, number, number, number] = [0.65, 0, 0.35, 1];

export const viewV: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.07, delayChildren: 0.08 } },
  exit: { opacity: 0, y: 14, transition: { duration: 0.2, ease: E_IN } },
};

export const cardV: Variants = {
  hidden: { opacity: 0, y: 32, scale: 0.985 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.78, ease: E_OUT },
  },
};

export const fileV: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: E_OUT } },
};

export const rowV: Variants = {
  hidden: { opacity: 0, x: 18 },
  show: (i: number) => ({
    opacity: 1,
    x: 0,
    transition: { duration: 0.5, ease: E_OUT, delay: 0.35 + i * 0.045 },
  }),
};

const MotionStaggerContext = React.createContext(false);

/**
 * Contenedor orquestador estilo Fernly: propaga `staggerChildren` a todas las
 * `AppCard`, `AppStatCard`, `AppPillBarsChart`, `AppGradeCurveChart` y `AppSwirlCard`
 * hijas para que entren en cascada suave al cargar la vista.
 */
export function AppViewMotion({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <MotionStaggerContext value={true}>
      <motion.div
        variants={viewV}
        initial="hidden"
        animate="show"
        exit="exit"
        className={className}
      >
        {children}
      </motion.div>
    </MotionStaggerContext>
  );
}

/* ----------------------------------------------------------------- helpers */

export function getNameInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "AB"
  );
}

const fmtInt = (n: number) => Math.round(n).toLocaleString("es-VE");
const fmtDec = (n: number) =>
  n.toLocaleString("es-VE", {
    minimumFractionDigits: n % 1 === 0 ? 0 : 1,
    maximumFractionDigits: 1,
  });

export function useCountUp(
  to: number,
  { duration = 1.25, delay = 0.25 }: { duration?: number; delay?: number } = {}
): number {
  const reduce = useReducedMotion();
  const [v, setV] = React.useState(reduce ? to : 0);
  const cur = React.useRef(reduce ? to : 0);
  const first = React.useRef(true);

  React.useEffect(() => {
    if (reduce) {
      cur.current = to;
      setV(to);
      return;
    }
    const ctrl = animate(cur.current, to, {
      duration,
      delay: first.current ? delay : 0,
      ease: E_OUT,
      onUpdate: (x) => {
        cur.current = x;
        setV(x);
      },
    });
    first.current = false;
    return () => ctrl.stop();
  }, [to, reduce, duration, delay]);

  return v;
}

export function CountUp({
  value,
  prefix = "",
  suffix = "",
  decimals = false,
  duration = 1.2,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: boolean;
  duration?: number;
}) {
  const v = useCountUp(value, { duration });
  return (
    <>
      {prefix}
      {decimals ? fmtDec(v) : fmtInt(v)}
      {suffix}
    </>
  );
}

/* ------------------------------------------------------------------- atoms */

export function AppAvatar({
  name,
  src,
  tint = "var(--fy-soft)",
  size = 42,
  ring,
  className,
}: {
  name: string;
  src?: string | null;
  tint?: string;
  size?: number;
  ring?: string;
  className?: string;
}) {
  const isCustomHex = tint.startsWith("#");
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative grid flex-none place-items-center overflow-hidden rounded-full font-semibold tracking-[0.02em]",
        isCustomHex
          ? "text-[rgb(19_26_21/0.82)]"
          : "text-[var(--fy-text)]",
        className
      )}
      style={{
        width: size,
        height: size,
        background: tint,
        fontSize: Math.round(size * 0.32),
        boxShadow: ring ? `0 0 0 2px ${ring}` : undefined,
      }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={name}
          className="size-full object-cover"
        />
      ) : (
        getNameInitials(name)
      )}
    </span>
  );
}

/** Botón píldora magnético fiel a Fernly (soporta `onClick` o `href`). */
export function AppMagneticButton({
  children,
  className = "",
  variant = "primary",
  onClick,
  href,
  label,
  disabled,
  type = "button",
}: {
  children: React.ReactNode;
  className?: string;
  variant?: "primary" | "ghost";
  onClick?: () => void;
  href?: string;
  label?: string;
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  const reduce = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const x = useSpring(mx, { stiffness: 260, damping: 26, mass: 0.6 });
  const y = useSpring(my, { stiffness: 260, damping: 26, mass: 0.6 });

  const handleMove = (e: React.PointerEvent<HTMLElement>) => {
    if (reduce || disabled || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    mx.set((e.clientX - r.left - r.width / 2) * 0.24);
    my.set((e.clientY - r.top - r.height / 2) * 0.28);
  };

  const handleLeave = () => {
    mx.set(0);
    my.set(0);
  };

  const sharedClass = cn(
    "siga-focus inline-flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 text-[14.5px] font-medium transition-[background-color,box-shadow,color] duration-200 disabled:pointer-events-none disabled:opacity-55 sm:h-12 sm:px-6 sm:text-[15px]",
    variant === "primary" ? "siga-primary" : "siga-ghost",
    className
  );

  if (href) {
    return (
      <motion.div
        style={{ x, y }}
        onPointerMove={handleMove}
        onPointerLeave={handleLeave}
        className="inline-flex"
      >
        <Link href={href} aria-label={label} className={cn(sharedClass, "w-full")}>
          {children}
        </Link>
      </motion.div>
    );
  }

  return (
    <motion.button
      type={type}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      style={{ x, y }}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={sharedClass}
    >
      {children}
    </motion.button>
  );
}

/** Título con entrada por carácter fiel a Fernly (`RiseTitle`), respetando `reducedMotion`. */
export function RiseTitle({
  text,
  id,
  className,
}: {
  text: string;
  id?: string;
  className?: string;
}) {
  const reduce = useReducedMotion();
  if (reduce) {
    return (
      <h1
        id={id}
        className={cn(
          "text-[28px] font-semibold leading-[1.12] tracking-[-0.035em] sm:text-[34px] xl:text-[38px]",
          className
        )}
      >
        {text}
      </h1>
    );
  }

  const words = text.split(" ");
  let n = 0;

  return (
    <h1
      id={id}
      aria-label={text}
      className={cn(
        "text-[28px] font-semibold leading-[1.12] tracking-[-0.035em] sm:text-[34px] xl:text-[38px]",
        className
      )}
    >
      {words.map((w, wi) => (
        <span key={`${w}-${wi}`}>
          {wi > 0 ? " " : null}
          <span
            aria-hidden="true"
            className="-mb-[0.08em] inline-block overflow-hidden pb-[0.08em] align-top"
          >
            {[...w].map((c, ci) => {
              const idx = n++;
              return (
                <motion.span
                  key={`${ci}-${c}`}
                  className="inline-block"
                  initial={{ y: "115%" }}
                  animate={{ y: "0%" }}
                  transition={{
                    duration: 0.78,
                    ease: E_P4,
                    delay: 0.04 + Math.min(idx, 24) * 0.02,
                  }}
                >
                  {c}
                </motion.span>
              );
            })}
          </span>
        </span>
      ))}
    </h1>
  );
}

export function AppViewHead({
  title,
  sub,
  id,
  badge,
  children,
  className,
}: {
  title: string;
  sub?: React.ReactNode;
  id?: string;
  badge?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 px-1 sm:mb-6 sm:px-0",
        className
      )}
    >
      <div className="min-w-0">
        {badge ? <div className="mb-2">{badge}</div> : null}
        <RiseTitle text={title} id={id} />
        {sub ? (
          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: E_OUT, delay: 0.08 }}
            className="mt-1.5 text-[14px] text-muted-foreground sm:text-[15px]"
          >
            {sub}
          </motion.p>
        ) : null}
      </div>
      {children ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: E_OUT, delay: 0.12 }}
          className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto"
        >
          {children}
        </motion.div>
      ) : null}
    </div>
  );
}

export function AppCard({
  children,
  className = "",
  area,
  label,
  lift,
  as = "section",
  id,
}: {
  children: React.ReactNode;
  className?: string;
  area?: string;
  label?: string;
  lift?: boolean;
  as?: "section" | "article" | "div";
  id?: string;
}) {
  const insideStagger = React.use(MotionStaggerContext);
  const Comp =
    as === "article"
      ? motion.article
      : as === "div"
        ? motion.div
        : motion.section;
  return (
    <Comp
      id={id}
      variants={cardV}
      initial={insideStagger ? undefined : "hidden"}
      animate={insideStagger ? undefined : "show"}
      aria-label={label}
      whileHover={lift ? { y: -4, transition: { duration: 0.4, ease: E_OUT } } : undefined}
      style={area ? { gridArea: area } : undefined}
      className={cn(
        "relative min-w-0 overflow-hidden rounded-[20px] bg-card p-[18px] shadow-[var(--fy-shadow)] sm:p-5",
        className
      )}
    >
      {children}
    </Comp>
  );
}

export function AppCardTitle({
  children,
  id,
  className,
}: {
  children: React.ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <h2
      id={id}
      className={cn(
        "text-[17px] font-semibold tracking-[-0.02em] text-foreground sm:text-[18px]",
        className
      )}
    >
      {children}
    </h2>
  );
}

export function AppSwirlCard({
  children,
  className,
  area,
  label,
}: {
  children: React.ReactNode;
  className?: string;
  area?: string;
  label?: string;
}) {
  const insideStagger = React.use(MotionStaggerContext);
  return (
    <motion.section
      variants={cardV}
      initial={insideStagger ? undefined : "hidden"}
      animate={insideStagger ? undefined : "show"}
      whileHover={{ y: -3, transition: { duration: 0.4, ease: E_OUT } }}
      style={area ? { gridArea: area } : undefined}
      aria-label={label}
      className={cn(
        "siga-swirl flex flex-col rounded-[20px] p-[18px] shadow-[var(--fy-shadow)] sm:p-5",
        className
      )}
    >
      {children}
    </motion.section>
  );
}

export function AppChip({
  children,
  onClick,
  href,
  icon: Icon,
  className,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  href?: string;
  icon?: LucideIcon;
  className?: string;
}) {
  const cls = cn(
    "siga-chip siga-focus inline-flex h-9 flex-none cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13.5px] font-medium transition-colors",
    className
  );
  if (href) {
    return (
      <Link href={href} className={cls}>
        {Icon ? <Icon className="size-[15px]" strokeWidth={2} aria-hidden="true" /> : null}
        {children}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={cls}>
      {Icon ? <Icon className="size-[15px]" strokeWidth={2} aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export function AppSegmented<T extends string>({
  options,
  value,
  onChange,
  label,
  id,
  className,
}: {
  options: { id: T; label: string; icon?: LucideIcon; count?: number }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  id: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "siga-noscroll relative inline-flex max-w-full gap-0.5 overflow-x-auto rounded-full bg-card p-[5px] shadow-[var(--fy-shadow)]",
        className
      )}
    >
      {options.map((o) => {
        const on = o.id === value;
        const Icon = o.icon;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.id)}
            className={cn(
              "siga-focus-in relative inline-flex h-10 flex-none cursor-pointer items-center gap-2 whitespace-nowrap rounded-full px-4 text-[13.5px] font-medium transition-colors duration-200 sm:px-[18px] sm:text-sm",
              on
                ? "text-[#f4f8fc]"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {on ? (
              <motion.span
                layoutId={`${id}-pill`}
                className="siga-primary absolute inset-0 rounded-full"
                transition={{ type: "spring", bounce: 0, duration: 0.45 }}
              />
            ) : null}
            {Icon ? (
              <Icon className="relative size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
            ) : null}
            <span className="relative">{o.label}</span>
            {typeof o.count === "number" ? (
              <span
                className={cn(
                  "relative rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none",
                  on
                    ? "bg-white/20 text-white"
                    : "bg-muted text-muted-foreground"
                )}
              >
                {o.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/* ----------------------------------------------------------- KPI & charts */

export function AppStatCard({
  title,
  value,
  decimals = false,
  suffix = "",
  fallbackText = "—",
  note,
  trendBadge,
  trendPositive,
  hero = false,
  area,
  href,
  onOpen,
  actionLabel,
  className,
}: {
  title: string;
  value: number | null;
  decimals?: boolean;
  suffix?: string;
  fallbackText?: string;
  note: string;
  trendBadge?: string;
  trendPositive?: boolean;
  hero?: boolean;
  area?: string;
  href?: string;
  onOpen?: () => void;
  actionLabel?: string;
  className?: string;
}) {
  const arrowBtnClass = cn(
    "siga-focus relative z-[1] grid size-[32px] flex-none cursor-pointer place-items-center rounded-full transition-[transform,background-color,color] duration-300 [transition-timing-function:cubic-bezier(.22,1,.36,1)] hover:rotate-45 sm:size-[38px]",
    hero
      ? "bg-[#f2f7fc] text-[var(--fy-950)] hover:bg-[var(--fy-400)] hover:text-white"
      : "shadow-[inset_0_0_0_1.5px_currentColor] hover:bg-foreground hover:text-card"
  );

  return (
    <AppCard
      as="article"
      area={area}
      lift
      className={cn(
        "flex min-h-[150px] flex-col xl:min-h-[164px]",
        hero ? "siga-hero" : "",
        className
      )}
    >
      <div className="relative z-[1] flex items-start justify-between gap-2.5">
        <h2 className="text-[14.5px] font-medium tracking-[-0.015em] sm:text-[16px]">
          {title}
        </h2>
        {href ? (
          <Link
            href={href}
            aria-label={actionLabel ?? `Abrir ${title}`}
            className={arrowBtnClass}
          >
            <ArrowUpRight className="size-4 sm:size-5" aria-hidden="true" />
          </Link>
        ) : onOpen ? (
          <button
            type="button"
            onClick={onOpen}
            aria-label={actionLabel ?? `Abrir ${title}`}
            className={arrowBtnClass}
          >
            <ArrowUpRight className="size-4 sm:size-5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <p className="relative z-[1] mb-2 mt-auto pt-3 text-[38px] font-semibold leading-none tracking-[-0.04em] tabular-nums sm:text-[46px]">
        {value !== null ? (
          <CountUp value={value} decimals={decimals} suffix={suffix} />
        ) : (
          fallbackText
        )}
      </p>

      <p
        className={cn(
          "relative z-[1] flex flex-wrap items-center gap-2 text-[12px] sm:text-[13px]",
          hero
            ? "text-white/80"
            : trendPositive === true
              ? "text-[var(--fy-text)]"
              : "text-muted-foreground"
        )}
      >
        {trendBadge ? (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-[6px] px-1.5 py-0.5 text-[10.5px] font-semibold leading-4",
              hero
                ? "bg-white/15 text-white"
                : trendPositive === false
                  ? "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]"
                  : "shadow-[inset_0_0_0_1px_currentColor]"
            )}
          >
            {trendPositive ? (
              <ChevronUp className="size-2.5" strokeWidth={2.6} aria-hidden="true" />
            ) : null}
            {trendBadge}
          </span>
        ) : null}
        <span className="truncate">{note}</span>
      </p>
    </AppCard>
  );
}

export interface PillBarDatum {
  key: string;
  short: string;
  fullLabel: string;
  /** Porcentaje visual de altura (12–100). */
  heightPct: number;
  /** Texto mostrado en el tooltip flotante (ej. "18.5 / 20" o "Pendiente"). */
  tooltipText: string;
  kind: "plan" | "mid" | "light" | "dark";
}

export function AppPillBarsChart({
  title,
  subtitle,
  items,
  area,
  headerAction,
  emptyMessage = "Sin registros suficientes en este período.",
  className,
}: {
  title: string;
  subtitle?: string;
  items: PillBarDatum[];
  area?: string;
  headerAction?: React.ReactNode;
  emptyMessage?: string;
  className?: string;
}) {
  const insideStagger = React.use(MotionStaggerContext);
  const cardRef = React.useRef<HTMLElement | null>(null);
  const barRefs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const tipRef = React.useRef<HTMLDivElement | null>(null);
  const [sel, setSel] = React.useState(0);
  const [pos, setPos] = React.useState({ x: 0, y: 0 });
  const [ready, setReady] = React.useState(false);
  const id = React.useId();

  const safeSel = items.length > 0 ? Math.min(sel, items.length - 1) : 0;

  React.useLayoutEffect(() => {
    const place = () => {
      const c = cardRef.current;
      const b = barRefs.current[safeSel];
      const t = tipRef.current;
      if (!c || !b || !t) return;
      const cr = c.getBoundingClientRect();
      const br = b.getBoundingClientRect();
      const rawX = br.left + br.width / 2 - cr.left - t.offsetWidth / 2;
      const clampedX = Math.max(8, Math.min(cr.width - t.offsetWidth - 8, rawX));
      setPos({
        x: clampedX,
        y: br.top - cr.top - t.offsetHeight - 12,
      });
    };
    place();
    const c = cardRef.current;
    if (!c) return;
    const ro = new ResizeObserver(place);
    ro.observe(c);
    return () => ro.disconnect();
  }, [safeSel, ready, items]);

  React.useEffect(() => {
    const t = window.setTimeout(() => setReady(true), 520);
    return () => window.clearTimeout(t);
  }, []);

  const activeBar = items[safeSel];
  const isSparse = items.length > 0 && items.length < 5;

  return (
    <motion.section
      ref={(el: HTMLElement | null) => {
        cardRef.current = el;
      }}
      variants={cardV}
      initial={insideStagger ? undefined : "hidden"}
      animate={insideStagger ? undefined : "show"}
      whileHover={{ y: -3, transition: { duration: 0.4, ease: E_OUT } }}
      style={area ? { gridArea: area } : undefined}
      aria-labelledby={`${id}-h`}
      className={cn(
        "relative flex min-w-0 flex-col rounded-[20px] bg-card p-[18px] shadow-[var(--fy-shadow)] sm:p-5",
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <AppCardTitle id={`${id}-h`}>{title}</AppCardTitle>
          {subtitle ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        {headerAction}
      </div>

      {items.length === 0 ? (
        <div className="mt-4 flex min-h-[164px] flex-1 items-center justify-center rounded-[14px] bg-muted p-4 text-center text-sm text-muted-foreground">
          {emptyMessage}
        </div>
      ) : (
        <>
          <ol
            className={cn(
              "mt-9 grid min-h-[168px] flex-1 gap-2.5 sm:gap-3 xl:min-h-[154px]",
              isSparse && "mx-auto w-full max-w-[380px] justify-center"
            )}
            style={{
              gridTemplateColumns: isSparse
                ? `repeat(${items.length}, minmax(44px, 68px))`
                : `repeat(${items.length}, minmax(0, 1fr))`,
            }}
          >
            {items.map((bar, i) => (
              <li
                key={bar.key}
                className="grid min-w-0 grid-rows-[1fr_auto] items-end gap-2.5"
              >
                <button
                  ref={(el) => {
                    barRefs.current[i] = el;
                  }}
                  type="button"
                  aria-label={`${bar.fullLabel}: ${bar.tooltipText}`}
                  aria-pressed={safeSel === i}
                  onPointerEnter={() => setSel(i)}
                  onFocus={() => setSel(i)}
                  onClick={() => setSel(i)}
                  style={{ height: `${Math.max(18, Math.min(100, bar.heightPct))}%` }}
                  className="siga-focus relative mx-auto min-h-10 w-full max-w-[46px] cursor-pointer self-end overflow-hidden rounded-full [-webkit-tap-highlight-color:transparent]"
                >
                  <motion.span
                    key={`${bar.key}-${bar.heightPct}`}
                    initial={{ y: "101%" }}
                    animate={{ y: "0%" }}
                    transition={{
                      duration: 0.85,
                      ease: E_P4,
                      delay: 0.2 + i * 0.06,
                    }}
                    className={cn(
                      "absolute inset-0 rounded-[inherit] transition-[filter] hover:brightness-110",
                      bar.kind === "plan"
                        ? "siga-hatch"
                        : bar.kind === "mid"
                          ? "bg-[var(--fy-700)]"
                          : bar.kind === "light"
                            ? "bg-[var(--fy-400)]"
                            : "bg-[var(--fy-strong)]"
                    )}
                  />
                </button>
                <span
                  aria-hidden="true"
                  title={bar.fullLabel}
                  className={cn(
                    "truncate text-center text-xs sm:text-[13px]",
                    safeSel === i
                      ? "font-semibold text-foreground"
                      : "text-[var(--fy-faint)]"
                  )}
                >
                  {bar.short}
                </span>
              </li>
            ))}
          </ol>

          {activeBar ? (
            <motion.div
              ref={tipRef}
              aria-hidden="true"
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{
                x: pos.x,
                y: pos.y,
                opacity: ready ? 1 : 0,
                scale: ready ? 1 : 0.85,
              }}
              transition={{
                x: { duration: 0.4, ease: E_OUT },
                y: { duration: 0.4, ease: E_OUT },
                opacity: { duration: 0.25 },
                scale: { type: "spring", bounce: 0, duration: 0.4 },
              }}
              className="siga-stem pointer-events-none absolute left-0 top-0 z-[2] max-w-[230px] truncate rounded-[8px] bg-card px-2.5 py-1 text-[11.5px] font-semibold text-foreground shadow-[0_0_0_1px_var(--border),0_6px_16px_-8px_rgb(15_23_42/0.35)]"
            >
              {activeBar.tooltipText}
            </motion.div>
          ) : null}
        </>
      )}
    </motion.section>
  );
}

export interface GradeCurvePoint {
  label: string;
  subtitle?: string;
  value: number;
}

function buildSmoothCurvePath(pts: [number, number][]): string {
  const n = pts.length;
  if (n < 2) return "";
  const at = (i: number) => pts[Math.max(0, Math.min(n - 1, i))];
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const k = 0.18;
    const c1x = p1[0] + (p2[0] - p0[0]) * k;
    const c1y = p1[1] + (p2[1] - p0[1]) * k;
    const c2x = p2[0] - (p3[0] - p1[0]) * k;
    const c2y = p2[1] - (p3[1] - p1[1]) * k;
    d += `C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

/**
 * Curva suave de rendimiento MPPE (escala 0–20) heredada del diseño anterior,
 * reescrita en SVG ligero sin bucles RAF continuos y 100 % adaptada al motor `--siga-accent`.
 */
export function AppGradeCurveChart({
  title,
  subtitle,
  points,
  headerAction,
  emptyMessage = "Cuando se publiquen calificaciones numéricas aparecerá tu evolución aquí.",
  className,
}: {
  title: string;
  subtitle?: string;
  points: GradeCurvePoint[];
  headerAction?: React.ReactNode;
  emptyMessage?: string;
  className?: string;
}) {
  const insideStagger = React.use(MotionStaggerContext);
  const reduce = useReducedMotion();
  const [hoverIdx, setHoverIdx] = React.useState<number | null>(null);
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");

  const W = 560;
  const H = 180;
  const padL = 22;
  const padR = 40;
  const padT = 20;
  const padB = 26;
  const ticks = [0, 10, 15, 20];

  const Y = (v: number) =>
    padT + (1 - Math.max(0, Math.min(20, v)) / 20) * (H - padT - padB);

  const normalizedPoints = React.useMemo<GradeCurvePoint[]>(() => {
    if (points.length === 1) {
      return [
        { label: "Base", subtitle: "Inicio del lapso", value: points[0].value },
        points[0],
      ];
    }
    return points;
  }, [points]);

  const coords = React.useMemo<[number, number][]>(() => {
    const n = normalizedPoints.length;
    if (n < 2) return [];
    const spanX = W - padL - padR;
    return normalizedPoints.map((pt, i) => [
      padL + (i / (n - 1)) * spanX,
      Y(pt.value),
    ]);
  }, [normalizedPoints]);

  const lineD = buildSmoothCurvePath(coords);
  const areaD =
    coords.length >= 2
      ? `${lineD}L${coords[coords.length - 1][0].toFixed(1)},${(H - padB).toFixed(1)}L${coords[0][0].toFixed(1)},${(H - padB).toFixed(1)}Z`
      : "";

  const activeIdx =
    hoverIdx !== null && hoverIdx < normalizedPoints.length
      ? hoverIdx
      : normalizedPoints.length - 1;
  const activePt = normalizedPoints[activeIdx];
  const activeCoord = coords[activeIdx];

  return (
    <motion.section
      variants={cardV}
      initial={insideStagger ? undefined : "hidden"}
      animate={insideStagger ? undefined : "show"}
      whileHover={{ y: -3, transition: { duration: 0.4, ease: E_OUT } }}
      className={cn(
        "relative flex min-w-0 flex-col rounded-[20px] bg-card p-[18px] shadow-[var(--fy-shadow)] sm:p-5",
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <AppCardTitle>{title}</AppCardTitle>
          {subtitle ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        {headerAction}
      </div>

      {points.length === 0 ? (
        <div className="mt-4 flex min-h-[160px] flex-1 items-center justify-center rounded-[14px] bg-muted p-4 text-center text-sm text-muted-foreground">
          {emptyMessage}
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] bg-muted px-3 py-2 text-xs">
            <span className="truncate font-medium text-foreground">
              {activePt?.subtitle ?? activePt?.label}
            </span>
            <span className="shrink-0 rounded-full bg-[var(--fy-soft)] px-2.5 py-0.5 font-semibold tabular-nums text-[var(--fy-text)]">
              {activePt ? `${fmtDec(activePt.value)} / 20 pts` : "—"}
            </span>
          </div>

          <div className="relative overflow-hidden rounded-[14px] bg-muted px-2 pt-2 pb-1">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="h-[176px] w-full overflow-visible"
              role="img"
              aria-label={title}
            >
              <defs>
                <linearGradient id={`${uid}-line`} x1="0" x2="1" y1="0" y2="0">
                  <stop offset="0%" style={{ stopColor: "var(--fy-400)" }} />
                  <stop offset="100%" style={{ stopColor: "var(--fy-700)" }} />
                </linearGradient>
                <linearGradient id={`${uid}-area`} x1="0" x2="0" y1="0" y2="1">
                  <stop
                    offset="0%"
                    style={{ stopColor: "var(--fy-700)", stopOpacity: 0.24 }}
                  />
                  <stop
                    offset="100%"
                    style={{ stopColor: "var(--fy-700)", stopOpacity: 0 }}
                  />
                </linearGradient>
              </defs>

              {ticks.map((v) => (
                <g key={v}>
                  <line
                    x1={padL}
                    x2={W - padR}
                    y1={Y(v)}
                    y2={Y(v)}
                    stroke={v === 10 ? "var(--fy-600)" : "var(--border)"}
                    strokeOpacity={v === 10 ? 0.55 : 0.85}
                    strokeDasharray={v === 10 ? "4 4" : undefined}
                    strokeWidth={1}
                  />
                  <text
                    x={W - 4}
                    y={Y(v) + 3}
                    textAnchor="end"
                    fontSize={10.5}
                    fill="var(--fy-faint)"
                  >
                    {v}pt
                  </text>
                </g>
              ))}

              <path d={areaD} fill={`url(#${uid}-area)`} />

              <motion.path
                d={lineD}
                pathLength={1}
                fill="none"
                stroke={`url(#${uid}-line)`}
                strokeWidth={3}
                strokeLinecap="round"
                initial={reduce ? { pathLength: 1 } : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 1.05, ease: E_OUT, delay: 0.2 }}
              />

              {activeCoord ? (
                <line
                  x1={activeCoord[0]}
                  x2={activeCoord[0]}
                  y1={padT}
                  y2={H - padB}
                  stroke="var(--fy-600)"
                  strokeOpacity={0.35}
                  strokeDasharray="3 3"
                  strokeWidth={1}
                />
              ) : null}

              {coords.map(([cx, cy], idx) => {
                const isSelected = idx === activeIdx;
                return (
                  <g key={`${normalizedPoints[idx]?.label}-${idx}`}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 5.5 : 3.8}
                      fill={isSelected ? "var(--fy-700)" : "var(--card)"}
                      stroke="var(--fy-700)"
                      strokeWidth={2.2}
                      className="cursor-pointer transition-all"
                      onPointerEnter={() => setHoverIdx(idx)}
                      onClick={() => setHoverIdx(idx)}
                    />
                    <text
                      x={cx}
                      y={H - 6}
                      textAnchor="middle"
                      fontSize={10.5}
                      fontWeight={isSelected ? 600 : 500}
                      fill={isSelected ? "var(--foreground)" : "var(--fy-faint)"}
                    >
                      {normalizedPoints[idx]?.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}
    </motion.section>
  );
}

export function AppProgressGauge({
  completed,
  inProgress,
  pending,
  centerLabel,
  legend = {
    completed: "Completado",
    inProgress: "En curso",
    pending: "Pendiente",
  },
}: {
  completed: number;
  inProgress: number;
  pending: number;
  centerLabel: string;
  legend?: { completed: string; inProgress: string; pending: string };
}) {
  const raw = React.useId();
  const pid = `siga-hatch-${raw.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const total = Math.max(0, completed + inProgress + pending);
  const share = (n: number) => (total > 0 ? (n / total) * 100 : 0);
  const pct = useCountUp(Math.round(share(completed)), {
    duration: 1.2,
    delay: 0.35,
  });

  const segments = [
    { k: "completed" as const, len: share(completed) },
    { k: "inProgress" as const, len: share(inProgress) },
    { k: "pending" as const, len: share(pending) },
  ];

  let offset = 0;
  const computed = segments.map((s) => {
    const out = { ...s, off: -offset };
    offset += s.len;
    return out;
  });

  const strokes = {
    completed: "var(--fy-700)",
    inProgress: "var(--fy-strong)",
    pending: `url(#${pid})`,
  };

  const D = "M32 120a98 98 0 0 1 196 0";

  return (
    <div className="flex flex-1 flex-col">
      <div className="relative mx-auto mt-3 grid w-full max-w-[270px] flex-1 place-items-end">
        <svg
          viewBox="0 0 260 142"
          className="h-auto w-full overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <pattern
              id={pid}
              patternUnits="userSpaceOnUse"
              width="8"
              height="8"
            >
              <rect width="8" height="8" style={{ fill: "var(--card)" }} />
              <path
                d="M-2 2l4-4M0 8l8-8M6 10l4-4"
                style={{ stroke: "var(--fy-hatch)", strokeWidth: 2 }}
              />
            </pattern>
          </defs>
          <path
            d={D}
            pathLength={100}
            fill="none"
            strokeWidth={42}
            strokeLinecap="round"
            style={{ stroke: "var(--muted)" }}
          />
          {[...computed].reverse().map((s, i) => (
            <motion.path
              key={s.k}
              d={D}
              pathLength={100}
              fill="none"
              strokeWidth={42}
              strokeLinecap="round"
              style={{ stroke: strokes[s.k] }}
              initial={{ strokeDasharray: "0 100", strokeDashoffset: 0, opacity: 0 }}
              animate={{
                strokeDasharray: `${s.len} 100`,
                strokeDashoffset: s.off,
                opacity: s.len < 0.5 ? 0 : 1,
              }}
              transition={{
                duration: 1.15,
                ease: E_INOUT,
                delay: 0.3 + (2 - i) * 0.08,
              }}
            />
          ))}
        </svg>
        <p className="absolute inset-x-0 bottom-0 grid justify-items-center">
          <span className="text-[40px] font-semibold leading-none tracking-[-0.05em] tabular-nums xl:text-[46px]">
            {Math.round(pct)}%
          </span>
          <span className="mt-1 text-[12.5px] text-muted-foreground">
            {centerLabel}
          </span>
        </p>
      </div>

      <ul className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-2 text-[12.5px] text-muted-foreground">
        <li className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="size-3.5 rounded-full bg-[var(--fy-700)]"
          />
          {legend.completed}
        </li>
        <li className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="size-3.5 rounded-full bg-[var(--fy-strong)]"
          />
          {legend.inProgress}
        </li>
        <li className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="siga-sw-hatch size-3.5 rounded-full"
          />
          {legend.pending}
        </li>
      </ul>
    </div>
  );
}

/* ----------------------------------------------------- settings primitives */

export interface AppRadioOption<T extends string> {
  id: T;
  label: string;
  hex?: string;
  icon?: LucideIcon;
}

export function AppRadios<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly AppRadioOption<T>[];
  value: string;
  onChange: (v: T) => void;
}) {
  const gid = React.useId();
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const idx = options.findIndex(
    (o) => o.id.toLowerCase() === value.toLowerCase()
  );

  const onKey = (e: React.KeyboardEvent<HTMLButtonElement>, i: number) => {
    const steps: Record<string, number> = {
      ArrowRight: 1,
      ArrowDown: 1,
      ArrowLeft: -1,
      ArrowUp: -1,
    };
    const n = steps[e.key];
    const j =
      n !== undefined
        ? (i + n + options.length) % options.length
        : e.key === "Home"
          ? 0
          : e.key === "End"
            ? options.length - 1
            : -1;
    if (j < 0) return;
    e.preventDefault();
    onChange(options[j].id);
    refs.current[j]?.focus();
  };

  return (
    <div>
      <p id={gid} className="text-[13.5px] font-semibold text-muted-foreground">
        {label}
      </p>
      <div
        role="radiogroup"
        aria-labelledby={gid}
        className="mt-3 flex flex-wrap gap-2.5"
      >
        {options.map((o, i) => {
          const on = i === idx;
          const Icon = o.icon;
          return (
            <button
              key={o.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on || (idx < 0 && i === 0) ? 0 : -1}
              onClick={() => onChange(o.id)}
              onKeyDown={(e) => onKey(e, i)}
              className={cn(
                "siga-focus inline-flex h-11 cursor-pointer items-center gap-2.5 rounded-full text-[14px] font-medium transition-[background-color,box-shadow,color] duration-200",
                o.hex || Icon ? "pl-2 pr-4" : "px-5",
                on
                  ? "bg-[var(--fy-soft)] text-foreground shadow-[inset_0_0_0_2px_var(--fy-600)]"
                  : "bg-muted text-muted-foreground shadow-[inset_0_0_0_1.5px_var(--border)] hover:text-foreground"
              )}
            >
              {o.hex ? (
                <span
                  className="relative grid size-7 flex-none place-items-center rounded-full text-white"
                  style={{ background: o.hex }}
                >
                  <AnimatePresence initial={false}>
                    {on ? (
                      <motion.span
                        key="c"
                        initial={{ opacity: 0, scale: 0.7 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.7 }}
                        transition={{ duration: 0.3, ease: E_OUT }}
                        className="grid"
                      >
                        <Check className="size-4" strokeWidth={2.6} aria-hidden="true" />
                      </motion.span>
                    ) : null}
                  </AnimatePresence>
                </span>
              ) : Icon ? (
                <span
                  className={cn(
                    "grid size-7 flex-none place-items-center rounded-full transition-colors duration-200",
                    on ? "siga-primary" : "bg-card"
                  )}
                >
                  <Icon className="size-4" strokeWidth={2} aria-hidden="true" />
                </span>
              ) : null}
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function AppSwitch({
  on,
  label,
  desc,
  onToggle,
}: {
  on: boolean;
  label: string;
  desc: string;
  onToggle: () => void;
}) {
  const id = React.useId();
  return (
    <div className="flex items-center justify-between gap-4 py-3.5 first:pt-1 last:pb-1">
      <div className="min-w-0">
        <p id={`${id}-t`} className="text-[14.5px] font-semibold text-foreground">
          {label}
        </p>
        <p id={`${id}-d`} className="mt-0.5 text-[13px] text-muted-foreground">
          {desc}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby={`${id}-t`}
        aria-describedby={`${id}-d`}
        onClick={onToggle}
        className={cn(
          "siga-focus relative h-8 w-[52px] flex-none cursor-pointer rounded-full transition-[background-color,box-shadow] duration-200",
          on
            ? "bg-[var(--fy-700)]"
            : "bg-[var(--border)] shadow-[inset_0_0_0_1.5px_var(--fy-hatch)]"
        )}
      >
        <motion.span
          aria-hidden="true"
          className="absolute left-1 top-1 size-6 rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.25)]"
          initial={false}
          animate={{ x: on ? 20 : 0 }}
          transition={{ duration: 0.3, ease: E_OUT }}
        />
      </button>
    </div>
  );
}
