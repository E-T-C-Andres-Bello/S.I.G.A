"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Popover } from "radix-ui";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  ArrowLeftRight,
  Check,
  Loader2,
  LogOut,
  Moon,
  PanelBottom,
  PanelLeft,
  Search,
  Settings,
  Sun,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { NotificationsBellPopover } from "@/components/shared/NotificationsBellPopover";
import { NotificationsProvider } from "@/components/shared/NotificationsProvider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { signOutClientSession } from "@/lib/auth/client";
import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import type { InstitutionalRoleCode } from "@/lib/auth/verification";
import { formatVenezuelanCedulaDisplay } from "@/lib/validators/auth";
import {
  ACCENT_PRESETS,
  AccentThemeProvider,
  useAccentTheme,
} from "./AccentThemeContext";
import { AppAvatar, E_OUT } from "./AppPrimitives";
import { BottomNavDock } from "./BottomNavDock";
import {
  DashboardSidebar,
  getRoleNavItems,
  ROLE_HOME_PATH,
  ROLE_LABELS,
} from "./DashboardSidebar";

export type ShellUserProfile = Pick<
  DashboardUserProfile,
  | "internalUserId"
  | "firstName"
  | "lastName"
  | "cedula"
  | "institutionalEmail"
  | "avatarWebpUrl"
  | "primaryRole"
  | "activeRoles"
  | "accessTier"
  | "unreadNotificationsCount"
  | "currentGradeYear"
>;

export interface DashboardShellProps {
  profile: ShellUserProfile;
  devToolbar?: React.ReactNode;
  children: React.ReactNode;
}

function DashboardShellFrame({
  profile,
  devToolbar = null,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { accent, setAccent, theme, toggleTheme, navLayout, toggleNavLayout } =
    useAccentTheme();

  const [profileMenuOpen, setProfileMenuOpen] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);
  const [switchingRoleCode, setSwitchingRoleCode] =
    React.useState<InstitutionalRoleCode | null>(null);
  const switchLockRef = React.useRef(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [searchOpen, setSearchOpen] = React.useState(false);
  const searchWrapRef = React.useRef<HTMLFormElement | null>(null);
  const mainRef = React.useRef<HTMLElement | null>(null);

  const homeHref = ROLE_HOME_PATH[profile.primaryRole] ?? "/estudiante";
  const fullName = `${profile.firstName} ${profile.lastName}`.trim();
  const isDark = theme === "dark";
  const isDockDesktop = navLayout === "dock";

  const navItems = React.useMemo(() => getRoleNavItems(profile), [profile]);
  const searchResults = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return navItems.slice(0, 6);
    return navItems.filter((item) =>
      `${item.label} ${item.keywords ?? ""}`.toLowerCase().includes(q)
    );
  }, [navItems, searchQuery]);

  React.useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  React.useEffect(() => {
    if (!searchOpen) return;
    const away = (e: PointerEvent) => {
      if (!searchWrapRef.current?.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [searchOpen]);

  const handleSignOut = React.useCallback(async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOutClientSession();
    } finally {
      router.push("/");
      router.refresh();
    }
  }, [router, signingOut]);

  const handleSwitchActiveRole = React.useCallback(
    async (roleCode: InstitutionalRoleCode) => {
      if (roleCode === profile.primaryRole || switchLockRef.current) {
        setProfileMenuOpen(false);
        return;
      }
      switchLockRef.current = true;
      setSwitchingRoleCode(roleCode);
      try {
        const res = await fetch("/api/auth/active-role", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ roleCode }),
        });
        const body = (await res.json()) as {
          ok?: boolean;
          redirectTo?: string;
          error?: string;
        };
        if (!res.ok || !body.ok) {
          toast.error(body.error ?? "No se pudo alternar la vista de rol.");
          return;
        }
        setProfileMenuOpen(false);
        toast.success(
          `Vista activa cambiada a ${ROLE_LABELS[roleCode] ?? roleCode}.`
        );
        router.push(body.redirectTo ?? ROLE_HOME_PATH[roleCode] ?? "/");
        router.refresh();
      } catch {
        toast.error("Error de conexión al cambiar de vista.");
      } finally {
        setSwitchingRoleCode(null);
        switchLockRef.current = false;
      }
    },
    [profile.primaryRole, router]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const first = searchResults[0];
    if (first) {
      setSearchOpen(false);
      setSearchQuery("");
      router.push(first.href);
    }
  };

  return (
    <div className="siga-app-shell relative w-full text-foreground">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-[var(--fy-700)] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Saltar al contenido principal
      </a>

      <div className="mx-auto flex min-h-[100dvh] w-full max-w-[100rem] gap-[14px] p-2.5 sm:p-[14px] lg:h-[100dvh] lg:min-h-0 lg:overflow-hidden">
        {/* Sidebar lateral (escritorio cuando navLayout === "sidebar") con transición fluida */}
        <AnimatePresence initial={false} mode="popLayout">
          {!isDockDesktop ? (
            <DashboardSidebar key="sidebar" profile={profile} />
          ) : null}
        </AnimatePresence>

        {/* Columna principal (Header + Main Canvas) con layout animado al cambiar Sidebar ↔ Dock */}
        <motion.div
          layout
          transition={{ duration: 0.42, ease: E_OUT }}
          className="flex min-w-0 flex-1 flex-col gap-2.5 sm:gap-[14px] lg:min-h-0"
        >
          {/* Barra superior redondeada estilo Fernly */}
          <motion.header
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: E_OUT, delay: 0.05 }}
            className="relative z-30 flex items-center gap-2 rounded-[22px] bg-muted p-2.5 sm:gap-3 sm:rounded-[26px] sm:px-4 sm:py-3"
          >
            {/* Marca compacta en móvil o en escritorio cuando está en modo Dock */}
            <AnimatePresence initial={false}>
              <Link
                href={homeHref}
                title="S.I.G.A. — Inicio"
                className={cn(
                  "siga-focus grid size-11 flex-none place-items-center rounded-full bg-card p-1.5 shadow-[var(--fy-shadow)] transition-opacity hover:opacity-90",
                  isDockDesktop ? "flex" : "flex lg:hidden"
                )}
              >
                <Image
                  src="/images/institucion/logotipo.webp"
                  alt='Escudo E.T.C. "Andrés Bello"'
                  width={28}
                  height={28}
                  className="size-7 rounded-full object-contain"
                />
                <span className="sr-only">S.I.G.A. Inicio</span>
              </Link>
            </AnimatePresence>

            {/* Buscador rápido de módulos */}
            <form
              ref={searchWrapRef}
              role="search"
              onSubmit={handleSearchSubmit}
              className="relative min-w-0 flex-1 sm:max-w-[380px]"
            >
              <label htmlFor="siga-quick-search" className="sr-only">
                Buscar secciones y módulos de S.I.G.A.
              </label>
              <Search
                className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                id="siga-quick-search"
                type="search"
                autoComplete="off"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setSearchQuery("");
                    setSearchOpen(false);
                  }
                }}
                placeholder="Ir a un módulo o sección..."
                className="h-11 w-full rounded-full border-0 bg-card pl-11 pr-9 text-[14.5px] text-foreground shadow-[var(--fy-shadow)] outline-none placeholder:text-[var(--fy-faint)] focus-visible:shadow-[0_0_0_3px_var(--muted),0_0_0_5px_var(--fy-600)] sm:h-12 sm:pl-12 [&::-webkit-search-cancel-button]:hidden"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-3 top-1/2 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              ) : null}

              <AnimatePresence>
                {searchOpen ? (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.14 } }}
                    transition={{ type: "spring", bounce: 0, duration: 0.35 }}
                    className="absolute left-0 right-0 top-[calc(100%+10px)] z-50 rounded-[18px] bg-card p-2 shadow-[var(--fy-pop)]"
                  >
                    {searchResults.length === 0 ? (
                      <p className="px-3 py-4 text-center text-xs text-muted-foreground">
                        No se encontraron secciones para «{searchQuery}».
                      </p>
                    ) : (
                      <ul className="grid gap-0.5">
                        {searchResults.map((item) => {
                          const Icon = item.icon;
                          return (
                            <li key={item.id}>
                              <Link
                                href={item.href}
                                onClick={() => {
                                  setSearchOpen(false);
                                  setSearchQuery("");
                                }}
                                className="siga-focus-in flex items-center gap-3 rounded-[12px] px-3 py-2 text-[13.5px] font-medium text-foreground transition-colors hover:bg-[var(--fy-soft)]"
                              >
                                <Icon
                                  className="size-4 flex-none text-[var(--fy-mark)]"
                                  aria-hidden="true"
                                />
                                <span className="truncate">{item.label}</span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </form>

            {/* Acciones derechas: Conmutador Sidebar/Dock + Tema + Campana + Perfil */}
            <div className="ml-auto flex items-center gap-1.5 sm:gap-2.5">
              {/* Conmutador Sidebar ↔ Dock inferior (solo escritorio lg+) */}
              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                onClick={toggleNavLayout}
                aria-label={
                  isDockDesktop
                    ? "Cambiar navegación a barra lateral"
                    : "Cambiar navegación a dock inferior"
                }
                title={
                  isDockDesktop
                    ? "Cambiar a barra lateral"
                    : "Cambiar a dock inferior"
                }
                className="siga-focus relative hidden size-11 cursor-pointer place-items-center overflow-hidden rounded-full bg-card text-foreground shadow-[var(--fy-shadow)] transition-colors hover:bg-[var(--fy-soft)] lg:grid sm:size-12"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={navLayout}
                    initial={{ y: 8, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -8, opacity: 0 }}
                    transition={{ duration: 0.25, ease: E_OUT }}
                  >
                    {isDockDesktop ? (
                      <PanelLeft className="size-5" strokeWidth={1.8} aria-hidden="true" />
                    ) : (
                      <PanelBottom className="size-5" strokeWidth={1.8} aria-hidden="true" />
                    )}
                  </motion.span>
                </AnimatePresence>
              </motion.button>

              {/* Conmutador Tema Claro / Oscuro */}
              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                onClick={toggleTheme}
                aria-label={isDark ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
                title={isDark ? "Tema claro" : "Tema oscuro"}
                className="siga-focus relative grid size-11 cursor-pointer place-items-center overflow-hidden rounded-full bg-card text-foreground shadow-[var(--fy-shadow)] transition-colors hover:bg-[var(--fy-soft)] sm:size-12"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={theme}
                    initial={{ y: 8, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -8, opacity: 0 }}
                    transition={{ duration: 0.25, ease: E_OUT }}
                  >
                    {isDark ? (
                      <Sun className="size-5" strokeWidth={1.8} aria-hidden="true" />
                    ) : (
                      <Moon className="size-5" strokeWidth={1.8} aria-hidden="true" />
                    )}
                  </motion.span>
                </AnimatePresence>
              </motion.button>

              {/* Notificaciones */}
              <NotificationsBellPopover />

              {/* Perfil de usuario + Popover */}
              <Popover.Root
                open={profileMenuOpen}
                onOpenChange={setProfileMenuOpen}
              >
                <Popover.Trigger asChild>
                  <button
                    type="button"
                    aria-label={`Cuenta y ajustes de ${fullName}`}
                    className="siga-focus flex cursor-pointer items-center gap-3 rounded-full py-0.5 pl-0.5 pr-1.5 text-left transition-opacity hover:opacity-90"
                  >
                    <AppAvatar
                      name={fullName}
                      src={profile.avatarWebpUrl}
                      size={44}
                      ring="var(--card)"
                    />
                    <span className="hidden xl:grid">
                      <span className="max-w-[175px] truncate text-[14.5px] font-semibold leading-tight text-foreground">
                        {fullName}
                      </span>
                      <span className="max-w-[175px] truncate text-[12.5px] text-muted-foreground">
                        {profile.institutionalEmail ??
                          formatVenezuelanCedulaDisplay(profile.cedula)}
                      </span>
                    </span>
                  </button>
                </Popover.Trigger>

                <Popover.Portal>
                  <Popover.Content
                    align="end"
                    sideOffset={10}
                    className="siga-portal z-50 w-72 rounded-[20px] bg-card p-4 text-xs text-foreground shadow-[var(--fy-pop)] outline-none"
                  >
                    <div className="flex items-center gap-3">
                      <AppAvatar
                        name={fullName}
                        src={profile.avatarWebpUrl}
                        size={44}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14.5px] font-semibold leading-snug text-foreground">
                          {fullName}
                        </p>
                        <span className="mt-1 inline-flex rounded-full bg-[var(--fy-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--fy-text)]">
                          {ROLE_LABELS[profile.primaryRole]}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3.5 space-y-1.5 border-t border-border pt-3 text-[12.5px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Cédula</span>
                        <span className="font-medium tabular-nums text-foreground">
                          {formatVenezuelanCedulaDisplay(profile.cedula)}
                        </span>
                      </div>
                      {profile.institutionalEmail ? (
                        <div className="flex items-center justify-between gap-2">
                          <span className="shrink-0 text-muted-foreground">
                            Correo
                          </span>
                          <span className="truncate font-medium text-foreground">
                            {profile.institutionalEmail}
                          </span>
                        </div>
                      ) : null}
                    </div>

                    {profile.activeRoles.length > 1 ? (
                      <div className="mt-3.5 border-t border-border pt-3">
                        <div className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground">
                          <ArrowLeftRight className="size-3.5" aria-hidden="true" />
                          <span>Alternar vista / Rol activo</span>
                        </div>
                        <div className="flex flex-col gap-1">
                          {profile.activeRoles.map((roleItem) => {
                            const isCurrent =
                              roleItem.code === profile.primaryRole;
                            const isLoading = switchingRoleCode === roleItem.code;
                            return (
                              <button
                                key={roleItem.code}
                                type="button"
                                disabled={Boolean(switchingRoleCode)}
                                onClick={() =>
                                  handleSwitchActiveRole(roleItem.code)
                                }
                                className={cn(
                                  "siga-focus flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[12px] font-medium transition-colors",
                                  isCurrent
                                    ? "bg-[var(--fy-soft)] text-[var(--fy-text)]"
                                    : "bg-muted/70 text-foreground hover:bg-muted"
                                )}
                              >
                                <span className="truncate">
                                  {ROLE_LABELS[roleItem.code] ?? roleItem.name}
                                  {roleItem.mencionName
                                    ? ` · ${roleItem.mencionName}`
                                    : ""}
                                </span>
                                {isLoading ? (
                                  <Loader2 className="size-3.5 shrink-0 animate-spin" />
                                ) : isCurrent ? (
                                  <Check className="size-3.5 shrink-0" />
                                ) : null}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    <div className="mt-3.5 border-t border-border pt-3">
                      <div className="mb-2 flex items-center justify-between text-[12px]">
                        <span className="font-medium text-muted-foreground">
                          Color de acento
                        </span>
                        <span className="font-mono text-[11px] uppercase text-[var(--fy-faint)]">
                          {accent}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {ACCENT_PRESETS.map((preset) => {
                          const active =
                            preset.hex.toLowerCase() === accent.toLowerCase();
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => setAccent(preset.hex)}
                              title={preset.label}
                              aria-label={`Acento ${preset.label}`}
                              aria-pressed={active}
                              style={{ backgroundColor: preset.hex }}
                              className={cn(
                                "siga-focus size-6 cursor-pointer rounded-full transition-transform hover:scale-110",
                                active &&
                                  "ring-2 ring-foreground ring-offset-2 ring-offset-card"
                              )}
                            />
                          );
                        })}
                        <label
                          title="Elegir cualquier color personalizado"
                          className="siga-focus relative ml-auto inline-flex h-6 cursor-pointer items-center gap-1 rounded-full bg-muted px-2 text-[11px] font-semibold text-foreground hover:bg-[var(--fy-soft)]"
                        >
                          <span
                            className="size-3 rounded-full"
                            style={{ backgroundColor: accent }}
                            aria-hidden="true"
                          />
                          <span>Otro</span>
                          <input
                            type="color"
                            value={accent}
                            onChange={(e) => setAccent(e.target.value)}
                            aria-label="Selector de color personalizado"
                            className="absolute inset-0 size-full cursor-pointer opacity-0"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="mt-3.5 flex flex-col gap-2">
                      {profile.primaryRole === "estudiante" ? (
                        <Link
                          href="/estudiante/perfil"
                          onClick={() => setProfileMenuOpen(false)}
                          className="siga-focus flex h-10 w-full items-center justify-center gap-2 rounded-full bg-muted text-[13px] font-semibold text-foreground transition-colors hover:bg-[var(--fy-soft)] hover:text-[var(--fy-text)]"
                        >
                          <Settings className="size-4" aria-hidden="true" />
                          <span>Perfil y Apariencia</span>
                        </Link>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => {
                          toggleNavLayout();
                          setProfileMenuOpen(false);
                        }}
                        className="siga-focus hidden h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-muted text-[13px] font-medium text-foreground transition-colors hover:bg-[var(--fy-soft)] hover:text-[var(--fy-text)] lg:flex"
                      >
                        {isDockDesktop ? (
                          <PanelLeft className="size-4" aria-hidden="true" />
                        ) : (
                          <PanelBottom className="size-4" aria-hidden="true" />
                        )}
                        <span>
                          {isDockDesktop
                            ? "Usar barra lateral"
                            : "Usar dock inferior"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={handleSignOut}
                        disabled={signingOut}
                        className="siga-focus flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--fy-rose-bg)] text-[13px] font-semibold text-[var(--fy-rose)] transition-opacity hover:opacity-90 disabled:opacity-60"
                      >
                        {signingOut ? (
                          <Loader2
                            className="size-4 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <LogOut className="size-4" aria-hidden="true" />
                        )}
                        <span>Cerrar sesión</span>
                      </button>
                    </div>
                  </Popover.Content>
                </Popover.Portal>
              </Popover.Root>
            </div>
          </motion.header>

          {/* Lienzo principal redondeado */}
          <main
            ref={mainRef}
            id="main"
            className={cn(
              "siga-scroll min-w-0 flex-1 rounded-[22px] bg-muted px-3 pt-5 outline-none sm:rounded-[26px] sm:px-[22px] sm:pt-6 lg:min-h-0 lg:overflow-y-auto",
              isDockDesktop ? "pb-28 lg:pb-24" : "pb-28 lg:pb-[22px]",
              devToolbar && "pb-36 lg:pb-28"
            )}
          >
            {children}
          </main>
        </motion.div>
      </div>

      {/* Dock inferior flotante (siempre en móvil/tablet; animado en escritorio si navLayout === "dock") */}
      <BottomNavDock profile={profile} showOnDesktop={isDockDesktop} />

      {devToolbar}
      <Toaster position="bottom-right" richColors />
    </div>
  );
}

/**
 * Shell compartido para `(dashboard)`:
 * - Mantiene el Aula Virtual (`/aula-virtual/**`) 100 % independiente e intacta.
 * - Aplica el sistema ligero estilo Fernly al resto de la aplicación con conmutador animado Sidebar ↔ Dock inferior.
 */
export function DashboardShell({
  profile,
  devToolbar = null,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const isStandaloneAulaVirtual =
    pathname === "/aula-virtual" || pathname.startsWith("/aula-virtual/");

  if (isStandaloneAulaVirtual) {
    return (
      <MotionConfig reducedMotion="user">
        <TooltipProvider delayDuration={180}>
          <AccentThemeProvider>
            <NotificationsProvider
              internalUserId={profile.internalUserId}
              initialUnreadCount={profile.unreadNotificationsCount}
            >
              <main
                id="main"
                className="siga-app-shell min-h-screen w-full outline-none"
              >
                {children}
              </main>
              {devToolbar}
              <Toaster position="bottom-right" richColors />
            </NotificationsProvider>
          </AccentThemeProvider>
        </TooltipProvider>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={180}>
        <AccentThemeProvider>
          <NotificationsProvider
            internalUserId={profile.internalUserId}
            initialUnreadCount={profile.unreadNotificationsCount}
          >
            <DashboardShellFrame profile={profile} devToolbar={devToolbar}>
              {children}
            </DashboardShellFrame>
          </NotificationsProvider>
        </AccentThemeProvider>
      </TooltipProvider>
    </MotionConfig>
  );
}
