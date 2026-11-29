"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Popover } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BookOpen,
  Briefcase,
  CheckCheck,
  FileText,
  GraduationCap,
  HeartHandshake,
  Loader2,
  UserX,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import {
  formatRelativeNotificationTime,
  NOTIFICATION_CATEGORY_META,
  type NotificationCategory,
  type NotificationItem,
} from "@/features/notificaciones/notification-meta";
import { useNotifications } from "./NotificationsProvider";

export const NOTIFICATION_CATEGORY_ICONS: Record<
  NotificationCategory,
  LucideIcon
> = {
  academic_grade: GraduationCap,
  lms_task: BookOpen,
  request_status: FileText,
  pasantias: Briefcase,
  teacher_absence: UserX,
  sla_alert: AlertTriangle,
  early_risk: HeartHandshake,
};

export interface NotificationsBellPopoverProps {
  /** Disparador personalizado (si se omite, renderiza el botón circular de campana del encabezado). */
  trigger?: React.ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  onNavigate?: () => void;
}

/**
 * Campana interactiva con bandeja flotante estilo Fernly (`Tray`),
 * sin glassmorphism y con punto indicador animado de avisos sin leer.
 */
export function NotificationsBellPopover({
  trigger,
  side = "bottom",
  align = "end",
  sideOffset = 10,
  onNavigate,
}: NotificationsBellPopoverProps) {
  const router = useRouter();
  const {
    notifications,
    unreadCount,
    loading,
    busyAll,
    markAsRead,
    markAllAsRead,
    ensureLoaded,
  } = useNotifications();

  const [open, setOpen] = React.useState(false);
  const [filterMode, setFilterMode] = React.useState<"all" | "unread">("all");

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      setOpen(nextOpen);
      if (nextOpen) {
        ensureLoaded();
      }
    },
    [ensureLoaded]
  );

  const visibleItems = React.useMemo(() => {
    const base =
      filterMode === "unread"
        ? notifications.filter((n) => !n.isRead)
        : notifications;
    return base.slice(0, 6);
  }, [filterMode, notifications]);

  const handleOpenItem = async (item: NotificationItem) => {
    if (!item.isRead) {
      void markAsRead(item.id, true);
    }
    setOpen(false);
    onNavigate?.();
    if (item.actionUrl) {
      router.push(item.actionUrl);
    } else {
      router.push("/notificaciones");
    }
  };

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger asChild>
        {trigger ?? (
          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            aria-label={
              unreadCount > 0
                ? `Notificaciones, ${unreadCount} sin leer`
                : "Notificaciones"
            }
            className="siga-focus relative grid size-11 cursor-pointer place-items-center rounded-full bg-card text-foreground shadow-[var(--fy-shadow)] transition-colors hover:bg-[var(--fy-soft)] sm:size-12"
          >
            <Bell className="size-5" strokeWidth={1.8} aria-hidden="true" />
            <AnimatePresence>
              {unreadCount > 0 ? (
                <motion.span
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0 }}
                  aria-hidden="true"
                  className="absolute right-[11px] top-[10px] size-2 rounded-full bg-[var(--fy-rose)] shadow-[0_0_0_2px_var(--card)] sm:right-[13px] sm:top-3"
                />
              ) : null}
            </AnimatePresence>
          </motion.button>
        )}
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          side={side}
          align={align}
          sideOffset={sideOffset}
          collisionPadding={12}
          className="siga-portal z-50 w-[min(92vw,376px)] rounded-[20px] bg-card p-4 text-foreground shadow-[var(--fy-pop)] outline-none"
        >
          {/* Cabecera */}
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <p className="text-[15px] font-semibold text-foreground">
                Notificaciones
              </p>
              {unreadCount > 0 ? (
                <span className="rounded-full bg-[var(--fy-soft)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--fy-text)]">
                  {unreadCount} {unreadCount === 1 ? "nueva" : "nuevas"}
                </span>
              ) : null}
            </div>

            {unreadCount > 0 ? (
              <button
                type="button"
                disabled={busyAll}
                onClick={() => void markAllAsRead()}
                className="siga-focus inline-flex cursor-pointer items-center gap-1 rounded-md text-[13px] font-semibold text-[var(--fy-text)] hover:underline hover:underline-offset-[3px] disabled:opacity-50"
              >
                {busyAll ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCheck className="size-3.5" aria-hidden="true" />
                )}
                <span>Marcar leídas</span>
              </button>
            ) : null}
          </div>

          {/* Filtro compacto */}
          <div className="mb-3 flex items-center gap-1 rounded-full bg-muted p-1">
            <button
              type="button"
              onClick={() => setFilterMode("all")}
              className={cn(
                "flex-1 cursor-pointer rounded-full py-1.5 text-xs font-medium transition-colors",
                filterMode === "all"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Todas ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode("unread")}
              className={cn(
                "flex-1 cursor-pointer rounded-full py-1.5 text-xs font-medium transition-colors",
                filterMode === "unread"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Sin leer ({unreadCount})
            </button>
          </div>

          {/* Lista */}
          <div className="siga-scroll max-h-[340px] space-y-1 overflow-y-auto pr-0.5">
            {loading && notifications.length === 0 ? (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                <span>Cargando avisos…</span>
              </div>
            ) : visibleItems.length === 0 ? (
              <div className="rounded-[14px] bg-muted px-4 py-8 text-center">
                <p className="text-[13.5px] font-semibold text-foreground">
                  {filterMode === "unread"
                    ? "Todo al día"
                    : "Sin avisos recientes"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {filterMode === "unread"
                    ? "No tienes notificaciones pendientes por revisar."
                    : "Aquí aparecerán tus calificaciones, trámites y avisos escolares."}
                </p>
              </div>
            ) : (
              visibleItems.map((item) => {
                const Icon =
                  NOTIFICATION_CATEGORY_ICONS[item.category] ?? Bell;
                const meta = NOTIFICATION_CATEGORY_META[item.category];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleOpenItem(item)}
                    className={cn(
                      "siga-focus group flex w-full cursor-pointer items-start gap-3 rounded-[14px] p-2.5 text-left transition-colors hover:bg-muted",
                      !item.isRead && "bg-[var(--fy-soft)]"
                    )}
                  >
                    <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-card text-[var(--fy-text)] shadow-xs">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-[13.5px] font-semibold text-foreground">
                          {item.title}
                        </span>
                        <span className="shrink-0 text-[11px] text-[var(--fy-faint)]">
                          {formatRelativeNotificationTime(item.createdAt)}
                        </span>
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-[12.5px] leading-snug text-muted-foreground">
                        {item.body}
                      </span>
                      <span className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--fy-text)]">
                        <span>{meta?.label ?? "Aviso"}</span>
                        {!item.isRead ? (
                          <span
                            aria-hidden="true"
                            className="size-1.5 rounded-full bg-[var(--fy-700)]"
                          />
                        ) : null}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {/* Pie */}
          <div className="mt-3 border-t border-border pt-2.5">
            <Link
              href="/notificaciones"
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
              className="siga-focus flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-muted text-[13px] font-semibold text-foreground transition-colors hover:bg-[var(--fy-soft)] hover:text-[var(--fy-text)]"
            >
              <span>Ver centro de notificaciones</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
