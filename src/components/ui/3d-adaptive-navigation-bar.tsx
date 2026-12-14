"use client";

import * as React from "react";
import { AnimatePresence, motion, useSpring } from "motion/react";
import { cn } from "cn";

export interface AdaptiveNavItem<T extends string = string> {
  label: string;
  id: T;
}

export interface AdaptiveNavigationPillProps<T extends string = string> {
  items?: ReadonlyArray<AdaptiveNavItem<T>>;
  activeId?: T;
  onSelect?: (id: T) => void;
  collapsedWidth?: number;
  expandedWidth?: number;
  className?: string;
}

const DEFAULT_ITEMS: ReadonlyArray<AdaptiveNavItem<string>> = [
  { label: "Bienvenida", id: "overview" },
  { label: "Mis Cursos", id: "courses" },
  { label: "Laboratorios", id: "labs" },
];

/**
 * Cápsula de navegación adaptativa del Aula Virtual — Sistema Sólido S.I.G.A.
 * - Expansión fluida con `useSpring` al pasar el cursor o enfocar con teclado.
 * - Superficie sólida `bg-card` con sombra táctil `var(--fy-pop)` y acento dinámico `--siga-accent` (0 % backdrop-filter).
 */
export function AdaptiveNavigationPill<T extends string = string>({
  items,
  activeId,
  onSelect,
  collapsedWidth = 176,
  expandedWidth = 420,
  className,
}: AdaptiveNavigationPillProps<T>) {
  const navItems = (items ?? DEFAULT_ITEMS) as ReadonlyArray<
    AdaptiveNavItem<T>
  >;
  const [internalActive, setInternalActive] = React.useState<T>(
    () => activeId ?? navItems[0]!.id
  );
  const currentActive = activeId ?? internalActive;

  const [expanded, setExpanded] = React.useState(false);
  const [hovering, setHovering] = React.useState(false);
  const [isTransitioning, setIsTransitioning] = React.useState(false);
  const hoverTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  const pillWidth = useSpring(collapsedWidth, {
    stiffness: 260,
    damping: 28,
    mass: 0.9,
  });

  React.useEffect(() => {
    const targetExpanded =
      typeof window !== "undefined"
        ? Math.min(expandedWidth, Math.max(280, window.innerWidth - 36))
        : expandedWidth;

    if (hovering) {
      setExpanded(true);
      pillWidth.set(targetExpanded);
      if (hoverTimeoutRef.current) {
        clearTimeout(hoverTimeoutRef.current);
      }
    } else {
      hoverTimeoutRef.current = setTimeout(() => {
        setExpanded(false);
        pillWidth.set(collapsedWidth);
      }, 420);
    }

    return () => {
      if (hoverTimeoutRef.current) {
        clearTimeout(hoverTimeoutRef.current);
      }
    };
  }, [collapsedWidth, expandedWidth, hovering, pillWidth]);

  const handleSectionClick = (sectionId: T) => {
    setIsTransitioning(true);
    setInternalActive(sectionId);
    onSelect?.(sectionId);
    setHovering(false);

    setTimeout(() => {
      setIsTransitioning(false);
    }, 320);
  };

  const activeItem =
    navItems.find((item) => item.id === currentActive) ?? navItems[0];

  return (
    <motion.nav
      aria-label="Navegación adaptativa del Aula Virtual"
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocus={() => setHovering(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setHovering(false);
        }
      }}
      style={{ width: pillWidth }}
      className={cn(
        "relative h-[46px] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-full border border-border bg-card text-foreground shadow-[var(--fy-pop)] transition-[transform,border-color,background-color] duration-200 select-none",
        isTransitioning && "scale-[0.99]",
        className
      )}
    >
      <div className="relative z-10 flex h-full w-full items-center justify-center px-2.5">
        {!expanded ? (
          <div className="flex items-center gap-2 px-2">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full bg-[var(--fy-700)] dark:bg-[var(--fy-400)]"
            />
            <AnimatePresence mode="wait">
              {activeItem ? (
                <motion.span
                  key={activeItem.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{
                    duration: 0.22,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="text-[13.5px] font-semibold tracking-[-0.01em] whitespace-nowrap text-foreground"
                >
                  {activeItem.label}
                </motion.span>
              ) : null}
            </AnimatePresence>
          </div>
        ) : (
          <div className="flex w-full items-center justify-evenly gap-1">
            {navItems.map((item, index) => {
              const isActive = item.id === currentActive;

              return (
                <motion.button
                  key={item.id}
                  type="button"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{
                    delay: index * 0.04,
                    duration: 0.18,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  onClick={() => handleSectionClick(item.id)}
                  className={cn(
                    "siga-focus relative cursor-pointer rounded-full px-3.5 py-1.5 text-[13px] tracking-[-0.01em] whitespace-nowrap transition-colors duration-200",
                    isActive
                      ? "siga-primary font-semibold shadow-xs"
                      : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  {item.label}
                </motion.button>
              );
            })}
          </div>
        )}
      </div>
    </motion.nav>
  );
}

export const PillBase: React.FC = () => {
  return <AdaptiveNavigationPill />;
};
