"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  Ellipsis,
  GraduationCap,
  Loader2,
  LogOut,
  PanelLeft,
  X,
} from "lucide-react";
import { cn } from "cn";
import { useNotifications } from "@/components/shared/NotificationsProvider";
import { signOutClientSession } from "@/lib/auth/client";
import { useAccentTheme } from "./AccentThemeContext";
import {
  canProfileAccessAulaVirtual,
  getRoleNavItems,
  isNavItemActive,
  ROLE_HOME_PATH,
  type NavProfileInput,
} from "./DashboardSidebar";

export interface BottomNavDockProps {
  profile: NavProfileInput;
  /** Cuando es true, el dock se muestra también en escritorio (`lg+`). En móvil/tablet siempre se muestra. */
  showOnDesktop: boolean;
}

/**
 * Pares de gradiente 45° derivados dinámicamente de `--siga-accent` con `color-mix()`
 * para que cada píldora del dock tenga riqueza cromática y se adapte a cualquier color elegido.
 */
const DOCK_GRADIENTS: readonly { from: string; to: string }[] = [
  {
    from: "var(--fy-600)",
    to: "var(--fy-950)",
  },
  {
    from: "color-mix(in oklab, var(--siga-accent) 72%, #38bdf8)",
    to: "var(--fy-800)",
  },
  {
    from: "color-mix(in oklab, var(--siga-accent) 68%, #818cf8)",
    to: "color-mix(in oklab, var(--siga-accent) 88%, #1e1b4b)",
  },
  {
    from: "color-mix(in oklab, var(--siga-accent) 65%, #14b8a6)",
    to: "var(--fy-800)",
  },
  {
    from: "color-mix(in oklab, var(--siga-accent) 68%, #f59e0b)",
    to: "var(--fy-800)",
  },
  {
    from: "color-mix(in oklab, var(--siga-accent) 70%, #ec4899)",
    to: "var(--fy-950)",
  },
] as const;

const AULA_GRADIENT = {
  from: "var(--fy-400)",
  to: "var(--fy-950)",
};

const MORE_GRADIENT = {
  from: "var(--fy-700)",
  to: "var(--fy-950)",
};

/**
 * Dock inferior flotante con píldoras circulares expansibles con gradiente:
 * - Escritorio (modo Dock): círculos de 56px que se expanden suavemente a 168px en hover/focus
 *   revelando gradiente 45°, halo suave inferior y etiqueta, manteniendo el ítem activo señalado.
 * - Móvil/tablet (<1024px): la ruta activa permanece expandida en píldora gradiente y las demás
 *   se mantienen circulares compactas para uso táctil inmediato.
 */
export function BottomNavDock({ profile, showOnDesktop }: BottomNavDockProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { unreadCount } = useNotifications();
  const { setNavLayout } = useAccentTheme();

  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);
  const moreRef = React.useRef<HTMLButtonElement | null>(null);
  const sheetRef = React.useRef<HTMLDivElement | null>(null);
  const sheetId = React.useId();

  const homeHref = ROLE_HOME_PATH[profile.primaryRole] ?? "/estudiante";
  const canAccessAula = canProfileAccessAulaVirtual(profile);
  const allItems = React.useMemo(() => getRoleNavItems(profile), [profile]);

  const activeItemId = React.useMemo(() => {
    const found = allItems.find((item) =>
      isNavItemActive(item, pathname, allItems, homeHref)
    );
    return found?.id ?? null;
  }, [allItems, homeHref, pathname]);

  const mobileMain = React.useMemo(() => allItems.slice(0, 3), [allItems]);
  const mobileOverflow = React.useMemo(() => allItems.slice(3), [allItems]);

  const desktopMain = React.useMemo(
    () => allItems.filter((i) => i.group === "menu").slice(0, 5),
    [allItems]
  );
  const desktopOverflow = React.useMemo(() => {
    const mainIds = new Set(desktopMain.map((i) => i.id));
    return allItems.filter((i) => !mainIds.has(i.id));
  }, [allItems, desktopMain]);

  React.useEffect(() => {
    if (!sheetOpen) return;
    sheetRef.current?.querySelector<HTMLElement>("[data-dock-sheet-item]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSheetOpen(false);
        moreRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sheetOpen]);

  const closeSheet = () => {
    setSheetOpen(false);
    moreRef.current?.focus();
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOutClientSession();
    } finally {
      setSheetOpen(false);
      router.push("/");
      router.refresh();
    }
  };

  const mobileMoreOn =
    activeItemId !== null && !mobileMain.some((item) => item.id === activeItemId);
  const desktopMoreOn =
    activeItemId !== null && !desktopMain.some((item) => item.id === activeItemId);

  const renderOverflowSheet = (
    overflowItems: typeof allItems,
    isDesktop: boolean
  ) => (
    <>
      <AnimatePresence>
        {sheetOpen ? (
          <motion.button
            key="dock-scrim"
            type="button"
            tabIndex={-1}
            aria-label="Cerrar más opciones"
            onClick={closeSheet}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[39] cursor-default bg-[rgb(13_20_32/0.3)]"
          />
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {sheetOpen ? (
          <motion.div
            key="dock-sheet"
            ref={sheetRef}
            id={sheetId}
            role="dialog"
            aria-modal="true"
            aria-label="Más secciones"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{
              opacity: 0,
              y: 10,
              scale: 0.98,
              transition: { duration: 0.16 },
            }}
            transition={{ type: "spring", bounce: 0, duration: 0.42 }}
            className="siga-portal fixed inset-x-4 bottom-[calc(92px+env(safe-area-inset-bottom))] z-[41] mx-auto max-w-[380px] origin-bottom rounded-[22px] bg-card p-3 shadow-[var(--fy-pop)]"
          >
            <div className="flex items-center justify-between px-2.5 pb-1.5 pt-1">
              <p className="text-[15px] font-semibold text-foreground">
                Más secciones
              </p>
              <button
                type="button"
                onClick={closeSheet}
                aria-label="Cerrar"
                className="siga-focus grid size-9 cursor-pointer place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-[18px]" aria-hidden="true" />
              </button>
            </div>

            <ul className="mt-1 grid gap-0.5">
              {overflowItems.map((item) => {
                const active = item.id === activeItemId;
                const Icon = item.icon;
                return (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      data-dock-sheet-item
                      aria-current={active ? "page" : undefined}
                      onClick={() => setSheetOpen(false)}
                      className={cn(
                        "siga-focus-in flex h-11 w-full items-center gap-3 rounded-[14px] px-3 text-left text-[14.5px] transition-colors",
                        active
                          ? "bg-[var(--fy-soft)] font-semibold text-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      <Icon
                        className={cn(
                          "size-5 flex-none",
                          active ? "text-[var(--fy-mark)]" : ""
                        )}
                        strokeWidth={1.8}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                      {item.id === "notificaciones" && unreadCount > 0 ? (
                        <span className="ml-auto rounded-md bg-[var(--fy-950)] px-2 py-0.5 text-[10.5px] font-semibold text-[#f0f7f2]">
                          {unreadCount > 99 ? "99+" : unreadCount}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}

              {canAccessAula && !isDesktop ? (
                <li>
                  <Link
                    href="/aula-virtual"
                    data-dock-sheet-item
                    onClick={() => setSheetOpen(false)}
                    className="siga-focus-in mt-1 flex h-11 w-full items-center gap-3 rounded-[14px] bg-[var(--fy-soft)] px-3 text-left text-[14.5px] font-semibold text-[var(--fy-text)] transition-opacity hover:opacity-90"
                  >
                    <GraduationCap
                      className="size-5 flex-none"
                      strokeWidth={1.9}
                      aria-hidden="true"
                    />
                    <span>Abrir Aula Virtual</span>
                  </Link>
                </li>
              ) : null}
            </ul>

            <div className="mt-2 flex flex-col gap-1 border-t border-border pt-2">
              {isDesktop ? (
                <button
                  type="button"
                  onClick={() => {
                    setSheetOpen(false);
                    setNavLayout("sidebar");
                  }}
                  className="siga-focus-in flex h-10 w-full cursor-pointer items-center gap-3 rounded-[12px] px-3 text-left text-[14px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <PanelLeft className="size-4 flex-none" aria-hidden="true" />
                  <span>Cambiar a barra lateral</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="siga-focus-in flex h-10 w-full cursor-pointer items-center gap-3 rounded-[12px] px-3 text-left text-[14px] font-medium text-[var(--fy-rose)] transition-colors hover:bg-[var(--fy-rose-bg)] disabled:opacity-60"
              >
                {signingOut ? (
                  <Loader2
                    className="size-4 flex-none animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <LogOut className="size-4 flex-none" aria-hidden="true" />
                )}
                <span>Cerrar sesión</span>
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );

  return (
    <>
      {/* 1. Dock móvil / tablet (<1024px) — píldora activa expandida con gradiente + íconos circulares */}
      <div className="lg:hidden">
        {renderOverflowSheet(mobileOverflow, false)}
        <nav
          aria-label="Navegación principal móvil"
          className="pointer-events-none fixed inset-x-0 bottom-3.5 z-40 flex justify-center px-3 pb-[env(safe-area-inset-bottom)]"
        >
          <ul className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-border bg-muted/95 p-2 shadow-[var(--fy-pop)]">
            {mobileMain.map((item, idx) => {
              const on = item.id === activeItemId;
              const Icon = item.icon;
              const grad = DOCK_GRADIENTS[idx % DOCK_GRADIENTS.length];
              return (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    aria-current={on ? "page" : undefined}
                    aria-label={item.label}
                    style={
                      {
                        "--gradient-from": grad.from,
                        "--gradient-to": grad.to,
                      } as React.CSSProperties
                    }
                    className={cn(
                      "siga-focus group relative flex h-[50px] cursor-pointer items-center justify-center rounded-full bg-card transition-all duration-500",
                      on
                        ? "w-[136px] shadow-none"
                        : "w-[50px] shadow-[var(--fy-shadow)]"
                    )}
                  >
                    {/* Fondo gradiente 45° */}
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute inset-0 rounded-full bg-[linear-gradient(45deg,var(--gradient-from),var(--gradient-to))] transition-opacity duration-500",
                        on ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                      )}
                    />
                    {/* Halo difuso inferior */}
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute inset-x-1 top-[8px] -z-10 h-full rounded-full bg-[linear-gradient(45deg,var(--gradient-from),var(--gradient-to))] blur-[14px] transition-opacity duration-500",
                        on ? "opacity-45" : "opacity-0 group-hover:opacity-45"
                      )}
                    />

                    {/* Contenido: ícono en reposo, ícono+título cuando está activo */}
                    {on ? (
                      <span className="relative z-10 flex items-center gap-2 px-3.5 text-[12px] font-semibold uppercase tracking-wider text-white">
                        <Icon className="size-4 flex-none" strokeWidth={2.2} aria-hidden="true" />
                        <span className="truncate">
                          {item.shortLabel ?? item.label}
                        </span>
                      </span>
                    ) : (
                      <span className="relative z-10 text-muted-foreground transition-colors group-hover:text-white">
                        <Icon className="size-5" strokeWidth={1.9} aria-hidden="true" />
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}

            <li>
              <button
                ref={moreRef}
                type="button"
                aria-haspopup="dialog"
                aria-expanded={sheetOpen}
                aria-controls={sheetOpen ? sheetId : undefined}
                aria-label="Más secciones"
                onClick={() => setSheetOpen((o) => !o)}
                style={
                  {
                    "--gradient-from": MORE_GRADIENT.from,
                    "--gradient-to": MORE_GRADIENT.to,
                  } as React.CSSProperties
                }
                className={cn(
                  "siga-focus group relative flex h-[50px] cursor-pointer items-center justify-center rounded-full bg-card transition-all duration-500",
                  mobileMoreOn || sheetOpen
                    ? "w-[110px] shadow-none"
                    : "w-[50px] shadow-[var(--fy-shadow)]"
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute inset-0 rounded-full bg-[linear-gradient(45deg,var(--gradient-from),var(--gradient-to))] transition-opacity duration-500",
                    mobileMoreOn || sheetOpen
                      ? "opacity-100"
                      : "opacity-0 group-hover:opacity-100"
                  )}
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute inset-x-1 top-[8px] -z-10 h-full rounded-full bg-[linear-gradient(45deg,var(--gradient-from),var(--gradient-to))] blur-[14px] transition-opacity duration-500",
                    mobileMoreOn || sheetOpen
                      ? "opacity-45"
                      : "opacity-0 group-hover:opacity-45"
                  )}
                />

                {mobileMoreOn || sheetOpen ? (
                  <span className="relative z-10 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider text-white">
                    <Ellipsis className="size-4" strokeWidth={2.2} aria-hidden="true" />
                    <span>Más</span>
                  </span>
                ) : (
                  <span className="relative z-10 text-muted-foreground transition-colors group-hover:text-white">
                    <Ellipsis className="size-5" strokeWidth={1.9} aria-hidden="true" />
                  </span>
                )}

                {unreadCount > 0 ? (
                  <span className="absolute -right-0.5 -top-0.5 z-20 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--fy-rose)] px-1 text-[9.5px] font-bold leading-none text-white shadow-[0_0_0_2px_var(--card)]">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                ) : null}
              </button>
            </li>
          </ul>
        </nav>
      </div>

      {/* 2. Dock de escritorio (`>=1024px`) — GradientMenu con píldoras expansibles al hover/focus */}
      <AnimatePresence>
        {showOnDesktop ? (
          <motion.div
            key="siga-desktop-dock"
            initial={{ opacity: 0, y: 36, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 36, scale: 0.94 }}
            transition={{ type: "spring", bounce: 0, duration: 0.45 }}
            className="hidden lg:block"
          >
            {renderOverflowSheet(desktopOverflow, true)}
            <nav
              aria-label="Dock de navegación inferior"
              className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center px-6"
            >
              <ul className="pointer-events-auto flex items-center gap-3.5 rounded-full border border-border bg-muted/95 px-3 py-2 shadow-[var(--fy-pop)]">
                {desktopMain.map((item, idx) => {
                  const on = item.id === activeItemId;
                  const Icon = item.icon;
                  const grad = DOCK_GRADIENTS[idx % DOCK_GRADIENTS.length];
                  return (
                    <li key={item.id}>
                      <Link
                        href={item.href}
                        aria-current={on ? "page" : undefined}
                        aria-label={item.label}
                        style={
                          {
                            "--gradient-from": grad.from,
                            "--gradient-to": grad.to,
                          } as React.CSSProperties
                        }
                        className={cn(
                          "siga-focus group relative flex h-[56px] w-[56px] cursor-pointer items-center justify-center rounded-full bg-card shadow-[var(--fy-shadow)] transition-all duration-500 hover:w-[168px] hover:shadow-none focus-visible:w-[168px] focus-visible:shadow-none",
                          on &&
                            "shadow-[inset_0_0_0_2px_var(--fy-600),var(--fy-shadow)]"
                        )}
                      >
                        {/* Fondo gradiente 45° en hover/focus */}
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 rounded-full bg-[linear-gradient(45deg,var(--gradient-from),var(--gradient-to))] opacity-0 transition-opacity duration-500 group-hover:opacity-100 group-focus-visible:opacity-100"
                        />
                        {/* Halo difuso inferior en hover/focus */}
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 top-[10px] -z-10 h-full rounded-full bg-[linear-gradient(45deg,var(--gradient-from),var(--gradient-to))] opacity-0 blur-[15px] transition-opacity duration-500 group-hover:opacity-50 group-focus-visible:opacity-50"
                        />

                        {/* Ícono en reposo (desaparece con scale-0 al expandir) */}
                        <span
                          className={cn(
                            "relative z-10 flex flex-col items-center justify-center transition-transform duration-500 delay-0 group-hover:scale-0 group-focus-visible:scale-0",
                            on ? "text-[var(--fy-mark)]" : "text-muted-foreground"
                          )}
                        >
                          <Icon className="size-[22px]" strokeWidth={on ? 2.15 : 1.85} aria-hidden="true" />
                          {on ? (
                            <span
                              aria-hidden="true"
                              className="mt-1 size-1.5 rounded-full bg-[var(--fy-700)]"
                            />
                          ) : null}
                        </span>

                        {/* Título que emerge al expandir */}
                        <span className="pointer-events-none absolute z-10 max-w-[144px] truncate px-3 text-[13px] font-semibold uppercase tracking-wide text-white transition-transform duration-500 scale-0 delay-150 group-hover:scale-100 group-focus-visible:scale-100">
                          {item.shortLabel ?? item.label}
                        </span>
                      </Link>
                    </li>
                  );
                })}

                {canAccessAula ? (
                  <>
                    <li aria-hidden="true" className="h-7 w-px bg-border" />
                    <li>
                      <Link
                        href="/aula-virtual"
                        aria-label="Abrir Aula Virtual"
                        style={
                          {
                            "--gradient-from": AULA_GRADIENT.from,
                            "--gradient-to": AULA_GRADIENT.to,
                          } as React.CSSProperties
                        }
                        className="siga-focus group relative flex h-[56px] w-[56px] cursor-pointer items-center justify-center rounded-full bg-[var(--fy-soft)] shadow-[var(--fy-shadow)] transition-all duration-500 hover:w-[176px] hover:shadow-none focus-visible:w-[176px] focus-visible:shadow-none"
                      >
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 rounded-full bg-[linear-gradient(45deg,var(--gradient-from),var(--gradient-to))] opacity-0 transition-opacity duration-500 group-hover:opacity-100 group-focus-visible:opacity-100"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 top-[10px] -z-10 h-full rounded-full bg-[linear-gradient(45deg,var(--gradient-from),var(--gradient-to))] opacity-0 blur-[15px] transition-opacity duration-500 group-hover:opacity-50 group-focus-visible:opacity-50"
                        />
                        <span className="relative z-10 text-[var(--fy-text)] transition-transform duration-500 delay-0 group-hover:scale-0 group-focus-visible:scale-0">
                          <GraduationCap className="size-[22px]" strokeWidth={2} aria-hidden="true" />
                        </span>
                        <span className="pointer-events-none absolute z-10 whitespace-nowrap px-3 text-[13px] font-semibold uppercase tracking-wide text-white transition-transform duration-500 scale-0 delay-150 group-hover:scale-100 group-focus-visible:scale-100">
                          Aula Virtual
                        </span>
                      </Link>
                    </li>
                  </>
                ) : null}

                <li aria-hidden="true" className="h-7 w-px bg-border" />

                <li>
                  <button
                    ref={moreRef}
                    type="button"
                    aria-haspopup="dialog"
                    aria-expanded={sheetOpen}
                    aria-controls={sheetOpen ? sheetId : undefined}
                    aria-label="Más secciones y opciones"
                    onClick={() => setSheetOpen((o) => !o)}
                    style={
                      {
                        "--gradient-from": MORE_GRADIENT.from,
                        "--gradient-to": MORE_GRADIENT.to,
                      } as React.CSSProperties
                    }
                    className={cn(
                      "siga-focus group relative flex h-[56px] w-[56px] cursor-pointer items-center justify-center rounded-full bg-card shadow-[var(--fy-shadow)] transition-all duration-500 hover:w-[136px] hover:shadow-none focus-visible:w-[136px] focus-visible:shadow-none",
                      (desktopMoreOn || sheetOpen) &&
                        "shadow-[inset_0_0_0_2px_var(--fy-600),var(--fy-shadow)]"
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute inset-0 rounded-full bg-[linear-gradient(45deg,var(--gradient-from),var(--gradient-to))] transition-opacity duration-500",
                        sheetOpen
                          ? "opacity-100"
                          : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
                      )}
                    />
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute inset-x-0 top-[10px] -z-10 h-full rounded-full bg-[linear-gradient(45deg,var(--gradient-from),var(--gradient-to))] blur-[15px] transition-opacity duration-500",
                        sheetOpen
                          ? "opacity-45"
                          : "opacity-0 group-hover:opacity-50 group-focus-visible:opacity-50"
                      )}
                    />

                    <span
                      className={cn(
                        "relative z-10 transition-transform duration-500 delay-0 group-hover:scale-0 group-focus-visible:scale-0",
                        sheetOpen
                          ? "scale-0"
                          : desktopMoreOn
                            ? "text-[var(--fy-mark)]"
                            : "text-muted-foreground"
                      )}
                    >
                      <Ellipsis className="size-[22px]" strokeWidth={2} aria-hidden="true" />
                    </span>

                    <span
                      className={cn(
                        "pointer-events-none absolute z-10 whitespace-nowrap text-[13px] font-semibold uppercase tracking-wide text-white transition-transform duration-500 delay-150 group-hover:scale-100 group-focus-visible:scale-100",
                        sheetOpen ? "scale-100" : "scale-0"
                      )}
                    >
                      Más
                    </span>

                    {unreadCount > 0 ? (
                      <span className="absolute -right-0.5 -top-0.5 z-20 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--fy-rose)] px-1 text-[10px] font-bold leading-none text-white shadow-[0_0_0_2px_var(--card)]">
                        {unreadCount > 9 ? "9+" : unreadCount}
                      </span>
                    ) : null}
                  </button>
                </li>
              </ul>
            </nav>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
