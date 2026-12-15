"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useAnimate, useReducedMotion } from "motion/react";
import {
  BarChart3,
  Bell,
  BookOpenCheck,
  Brain,
  BriefcaseBusiness,
  Building2,
  CalendarCheck2,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  Compass,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  GraduationCap,
  Home,
  Layers,
  Megaphone,
  Palette,
  Projector,
  Settings,
  ShieldCheck,
  SquarePen,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import { useNotifications } from "@/components/shared/NotificationsProvider";
import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import { E_INOUT, E_OUT } from "./AppPrimitives";

export interface SidebarNavItem {
  id: string;
  label: string;
  shortLabel?: string;
  href: string;
  icon: LucideIcon;
  group: "menu" | "general";
  keywords?: string;
}

export const ROLE_HOME_PATH: Record<DashboardUserProfile["primaryRole"], string> = {
  estudiante: "/estudiante",
  docente: "/docente",
  coordinador_cultura: "/cartelera/gestion",
  coordinador_mencion: "/analitica/mencion",
  coordinador_formacion_general: "/analitica/mencion",
  coordinador_formacion_cientifica: "/analitica/mencion",
  coordinador_pasantias: "/pasantias",
  orientacion: "/control-estudios/orientacion",
  control_estudios: "/control-estudios",
  subdirector_tecnico: "/analitica/mencion",
  subdirector_academico: "/analitica",
  direccion: "/analitica",
};

export const ROLE_LABELS: Record<DashboardUserProfile["primaryRole"], string> = {
  estudiante: "Estudiante",
  docente: "Docente",
  coordinador_cultura: "Coord. Cultura",
  coordinador_mencion: "Coord. Mención",
  coordinador_formacion_general: "Coord. Form. General",
  coordinador_formacion_cientifica: "Coord. Científica y Tec.",
  coordinador_pasantias: "Coord. Pasantías",
  orientacion: "Orientación",
  control_estudios: "Control de Estudios",
  subdirector_tecnico: "Subdir. Técnica",
  subdirector_academico: "Subdir. Académica",
  direccion: "Dirección",
};

export type NavProfileInput = Pick<
  DashboardUserProfile,
  "primaryRole" | "accessTier" | "currentGradeYear"
>;

export function canProfileAccessAulaVirtual(profile: NavProfileInput): boolean {
  if (profile.accessTier !== "verified_workspace") return false;
  return (
    profile.primaryRole === "estudiante" ||
    profile.primaryRole === "docente" ||
    profile.primaryRole === "coordinador_mencion" ||
    profile.primaryRole === "coordinador_formacion_cientifica" ||
    profile.primaryRole === "coordinador_formacion_general" ||
    profile.primaryRole === "subdirector_tecnico" ||
    profile.primaryRole === "subdirector_academico" ||
    profile.primaryRole === "direccion"
  );
}

export function getRoleNavItems(profile: NavProfileInput): SidebarNavItem[] {
  const homeHref = ROLE_HOME_PATH[profile.primaryRole] ?? "/estudiante";
  const isVerifiedWorkspace = profile.accessTier === "verified_workspace";

  const items: SidebarNavItem[] = [
    {
      id: "home",
      label: "Inicio",
      shortLabel: "Inicio",
      href: homeHref,
      icon: Home,
      group: "menu",
      keywords: "resumen dashboard panel principal inicio",
    },
    {
      id: "cartelera",
      label: "Cartelera",
      shortLabel: "Cartelera",
      href: "/estudiante/cartelera",
      icon: Megaphone,
      group: "menu",
      keywords: "anuncios comunicados noticias avisos plantel",
    },
  ];

  const canManageBulletin =
    isVerifiedWorkspace && profile.primaryRole !== "estudiante" && profile.primaryRole !== "docente";

  if (canManageBulletin && profile.primaryRole !== "coordinador_cultura") {
    items.push({
      id: "gestion-cartelera",
      label: "Gestionar Cartelera",
      shortLabel: "Editorial",
      href: "/cartelera/gestion",
      icon: SquarePen,
      group: "menu",
      keywords: "publicar editar comunicados cartelera estudio",
    });
  }

  if (profile.primaryRole === "estudiante" && isVerifiedWorkspace) {
    items.push(
      {
        id: "resumen-academico",
        label: "Resumen Académico",
        shortLabel: "Notas",
        href: "/estudiante/historial",
        icon: BookOpenCheck,
        group: "menu",
        keywords: "notas calificaciones boletin historial materias asignaturas",
      },
      {
        id: "asistencia",
        label: "Asistencia",
        shortLabel: "Asistencia",
        href: "/estudiante/asistencia",
        icon: CalendarCheck2,
        group: "menu",
        keywords: "inasistencias pases asistencia calendario clases",
      },
      {
        id: "zona-estudio",
        label: "Zona de Estudio",
        shortLabel: "Estudio",
        href: "/estudiante/estudio",
        icon: Brain,
        group: "menu",
        keywords: "estudio pomodoro flashcards agenda apuntes cornell offline repaso quiz",
      },
      {
        id: "tramites",
        label: "Trámites",
        shortLabel: "Trámites",
        href: "/estudiante/tramites",
        icon: FileText,
        group: "menu",
        keywords: "constancias solvencias solicitudes documentos qr",
      },
      {
        id: "portafolio",
        label: "Portafolio y CV",
        shortLabel: "Portafolio",
        href: "/estudiante/portafolio",
        icon: BriefcaseBusiness,
        group: "menu",
        keywords: "curriculum hoja de vida proyectos logros tecnico",
      }
    );

    if ((profile.currentGradeYear ?? 0) >= 1 && (profile.currentGradeYear ?? 0) <= 5) {
      items.push({
        id: "proyectos-pest",
        label: "Proyectos PEST",
        shortLabel: "Proyectos",
        href: "/estudiante/proyectos",
        icon: FolderKanban,
        group: "menu",
        keywords: "proyecto socioproductivo pest foda bitacora feria equipo",
      });
    }

    if ((profile.currentGradeYear ?? 0) >= 5) {
      items.push({
        id: "pasantias",
        label: "Pasantías",
        shortLabel: "Pasantías",
        href: "/pasantias",
        icon: Building2,
        group: "menu",
        keywords: "empresas bitacora informe tutor pasantia sexto año",
      });
    }
  }

  if (profile.primaryRole === "docente" && isVerifiedWorkspace) {
    items.push(
      {
        id: "planificacion",
        label: "Planificación",
        shortLabel: "Planes",
        href: "/docente/planificacion",
        icon: ClipboardCheck,
        group: "menu",
        keywords: "plan de evaluacion cortes rubricas estrategias",
      },
      {
        id: "asistencia",
        label: "Asistencia y Diario",
        shortLabel: "Asistencia",
        href: "/docente/asistencia",
        icon: CalendarCheck2,
        group: "menu",
        keywords: "pase de lista diario de clases inasistencias",
      },
      {
        id: "notas",
        label: "Calificaciones",
        shortLabel: "Notas",
        href: "/docente/notas",
        icon: FileSpreadsheet,
        group: "menu",
        keywords: "cargar notas evaluar momentos escala 1-20",
      },
      {
        id: "audiovisual",
        label: "Equipos Audiovisuales",
        shortLabel: "Audiovisual",
        href: "/docente/audiovisual",
        icon: Projector,
        group: "menu",
        keywords: "videobeam laptop equipos audiovisual reservas aula",
      },
      {
        id: "pasantias-tutor",
        label: "Pasantías",
        shortLabel: "Pasantías",
        href: "/pasantias/tutor",
        icon: Building2,
        group: "menu",
        keywords: "tutorias pasantes bitacoras informes empresas",
      },
      {
        id: "proyectos-tutor",
        label: "Proyectos PEST",
        shortLabel: "Proyectos",
        href: "/docente/proyectos",
        icon: FolderKanban,
        group: "menu",
        keywords: "tutoria proyectos socioproductivos pest rubrica bitacora feria",
      }
    );
  }

  if (isVerifiedWorkspace) {
    const role = profile.primaryRole;

    if (role === "direccion") {
      items.push(
        {
          id: "control-estudios",
          label: "Control de Estudios",
          shortLabel: "Control",
          href: "/control-estudios",
          icon: ClipboardList,
          group: "menu",
          keywords: "secretaria matricula inscripciones notas",
        },
        {
          id: "control-estudios-gestion",
          label: "Gestión y Secretaría",
          shortLabel: "Secretaría",
          href: "/control-estudios/gestion",
          icon: ClipboardCheck,
          group: "menu",
          keywords: "estructura secciones periodos inscripciones notas",
        },
        {
          id: "control-estudios-horarios",
          label: "Horarios Escolares",
          shortLabel: "Horarios",
          href: "/control-estudios/horarios",
          icon: CalendarClock,
          group: "menu",
          keywords: "horarios bloques secciones aulas profesores",
        },
        {
          id: "control-estudios-tramites",
          label: "Trámites y Constancias",
          shortLabel: "Trámites",
          href: "/control-estudios/tramites",
          icon: FileText,
          group: "menu",
          keywords: "solicitudes constancias qr solvencias",
        },
        {
          id: "coord-mencion",
          label: "Supervisión Pedagógica",
          shortLabel: "Supervisión",
          href: "/analitica/mencion",
          icon: Layers,
          group: "menu",
          keywords: "supervision mencion formacion general cientifica sustituciones",
        },
        {
          id: "proyectos-coordinacion",
          label: "Feria y Proyectos",
          shortLabel: "Feria PEST",
          href: "/proyectos/coordinacion",
          icon: FolderKanban,
          group: "menu",
          keywords: "feria socioproductiva proyectos pest coordinacion",
        },
        {
          id: "pasantias-coord",
          label: "Pasantías 6.º Año",
          shortLabel: "Pasantías",
          href: "/pasantias",
          icon: BriefcaseBusiness,
          group: "menu",
          keywords: "pasantias empresas matchmaking magic link",
        },
        {
          id: "orientacion",
          label: "Orientación (Resguardo)",
          shortLabel: "Orientación",
          href: "/control-estudios/orientacion",
          icon: Compass,
          group: "menu",
          keywords: "psicopedagogia bienestar expedientes casos",
        },
        {
          id: "roles-auditoria",
          label: "Personal y Roles",
          shortLabel: "Personal",
          href: "/analitica/roles",
          icon: ShieldCheck,
          group: "menu",
          keywords: "personal docentes administrativos roles permisos auditoria bitacora",
        }
      );
    } else if (role === "subdirector_academico") {
      items.push(
        {
          id: "coord-mencion",
          label: "Supervisión Pedagógica",
          shortLabel: "Supervisión",
          href: "/analitica/mencion",
          icon: Layers,
          group: "menu",
          keywords: "supervision planes evaluacion ausencias general cientifica mencion",
        },
        {
          id: "proyectos-coordinacion",
          label: "Feria y Proyectos PEST",
          shortLabel: "Feria PEST",
          href: "/proyectos/coordinacion",
          icon: FolderKanban,
          group: "menu",
          keywords: "feria socioproductiva proyectos pest rubrica jurados",
        },
        {
          id: "control-estudios-gestion",
          label: "Notas MPPE y Consulta",
          shortLabel: "Notas MPPE",
          href: "/control-estudios/gestion?tab=notas",
          icon: FileSpreadsheet,
          group: "menu",
          keywords: "notas mppe reapertura momentos estructura inscripciones",
        },
        {
          id: "control-estudios-horarios",
          label: "Horarios Escolares",
          shortLabel: "Horarios",
          href: "/control-estudios/horarios",
          icon: CalendarClock,
          group: "menu",
          keywords: "horarios bloques secciones profesores",
        },
        {
          id: "control-estudios-tramites",
          label: "Trámites (Consulta)",
          shortLabel: "Trámites",
          href: "/control-estudios/tramites",
          icon: FileText,
          group: "menu",
          keywords: "consulta cola tramites constancias",
        },
        {
          id: "pasantias-coord",
          label: "Pasantías (Consulta)",
          shortLabel: "Pasantías",
          href: "/pasantias",
          icon: BriefcaseBusiness,
          group: "menu",
          keywords: "pasantias consulta avance sexto año",
        },
        {
          id: "roles-auditoria",
          label: "Auditoría Académica",
          shortLabel: "Auditoría",
          href: "/analitica/roles",
          icon: ShieldCheck,
          group: "menu",
          keywords: "auditoria bitacora calificaciones integridad",
        }
      );
    } else if (role === "subdirector_tecnico") {
      items.push(
        {
          id: "pasantias-coord",
          label: "Pasantías 6.º Año",
          shortLabel: "Pasantías",
          href: "/pasantias",
          icon: BriefcaseBusiness,
          group: "menu",
          keywords: "pasantias empresas matchmaking magic link 1440 horas",
        },
        {
          id: "proyectos-coordinacion",
          label: "Feria y Proyectos PEST",
          shortLabel: "Feria PEST",
          href: "/proyectos/coordinacion",
          icon: FolderKanban,
          group: "menu",
          keywords: "feria socioproductiva proyectos pest menciones",
        },
        {
          id: "analitica",
          label: "Analítica Técnica",
          shortLabel: "Analítica",
          href: "/analitica",
          icon: BarChart3,
          group: "menu",
          keywords: "indicadores bi menciones rendimiento tecnico sexto año",
        },
        {
          id: "control-estudios-horarios",
          label: "Horarios Técnicos",
          shortLabel: "Horarios",
          href: "/control-estudios/horarios",
          icon: CalendarClock,
          group: "menu",
          keywords: "horarios laboratorios talleres docentes",
        },
        {
          id: "control-estudios-gestion",
          label: "Consulta Académica",
          shortLabel: "Consulta",
          href: "/control-estudios/gestion",
          icon: ClipboardList,
          group: "menu",
          keywords: "secciones notas tecnicas matricula",
        }
      );
    } else if (role === "control_estudios") {
      items.push(
        {
          id: "control-estudios-gestion",
          label: "Gestión y Secretaría",
          shortLabel: "Secretaría",
          href: "/control-estudios/gestion",
          icon: ClipboardList,
          group: "menu",
          keywords: "estructura secciones periodos inscripciones notas mppe boletines",
        },
        {
          id: "control-estudios-horarios",
          label: "Horarios Escolares",
          shortLabel: "Horarios",
          href: "/control-estudios/horarios",
          icon: CalendarClock,
          group: "menu",
          keywords: "horarios bloques secciones aulas profesores turno integral",
        },
        {
          id: "control-estudios-tramites",
          label: "Trámites y Constancias",
          shortLabel: "Trámites",
          href: "/control-estudios/tramites",
          icon: FileText,
          group: "menu",
          keywords: "solicitudes emitir constancias qr aranceles solvencias",
        },
        {
          id: "analitica",
          label: "Analítica y CDCE",
          shortLabel: "Analítica",
          href: "/analitica",
          icon: BarChart3,
          group: "menu",
          keywords: "indicadores sla cdce zona educativa materias filtro",
        },
        {
          id: "roles-auditoria",
          label: "Auditoría de Notas",
          shortLabel: "Auditoría",
          href: "/analitica/roles",
          icon: ShieldCheck,
          group: "menu",
          keywords: "auditoria bitacora calificaciones integridad",
        },
        {
          id: "proyectos-coordinacion",
          label: "Feria PEST (Consulta)",
          shortLabel: "Feria PEST",
          href: "/proyectos/coordinacion",
          icon: FolderKanban,
          group: "menu",
          keywords: "consulta proyectos pest",
        },
        {
          id: "pasantias-coord",
          label: "Pasantías (Egreso)",
          shortLabel: "Pasantías",
          href: "/pasantias",
          icon: BriefcaseBusiness,
          group: "menu",
          keywords: "consulta solvencia pasantias sexto año",
        }
      );
    } else if (role === "orientacion") {
      items.push({
        id: "analitica",
        label: "Alerta Temprana",
        shortLabel: "Riesgo",
        href: "/analitica",
        icon: BarChart3,
        group: "menu",
        keywords: "alerta temprana riesgo desercion inasistencias derivacion",
      });
    } else if (role === "coordinador_pasantias") {
      items.push(
        {
          id: "analitica",
          label: "Analítica 6.º Año",
          shortLabel: "Analítica",
          href: "/analitica",
          icon: BarChart3,
          group: "menu",
          keywords: "cohorte sexto año rendimiento asistencia riesgo",
        },
        {
          id: "proyectos-coordinacion",
          label: "Feria PEST 5.º Año",
          shortLabel: "Feria PEST",
          href: "/proyectos/coordinacion",
          icon: FolderKanban,
          group: "menu",
          keywords: "proyectos pest quinto año perfiles",
        }
      );
    } else if (role === "coordinador_formacion_cientifica") {
      items.push(
        {
          id: "proyectos-coordinacion",
          label: "Feria y Proyectos PEST",
          shortLabel: "Feria PEST",
          href: "/proyectos/coordinacion",
          icon: FolderKanban,
          group: "menu",
          keywords: "feria socioproductiva proyectos pest rubrica jurados",
        },
        {
          id: "analitica",
          label: "Analítica Científica",
          shortLabel: "Analítica",
          href: "/analitica",
          icon: BarChart3,
          group: "menu",
          keywords: "indicadores bi formacion cientifica tecnologica sla",
        },
        {
          id: "control-estudios-gestion",
          label: "Notas Científicas",
          shortLabel: "Notas",
          href: "/control-estudios/gestion?tab=notas",
          icon: FileSpreadsheet,
          group: "menu",
          keywords: "consulta notas asignaturas cientificas",
        },
        {
          id: "control-estudios-horarios",
          label: "Horarios del Área",
          shortLabel: "Horarios",
          href: "/control-estudios/horarios",
          icon: CalendarClock,
          group: "menu",
          keywords: "horarios bloques secciones laboratorios",
        },
        {
          id: "pasantias-coord",
          label: "Pasantías (Consulta)",
          shortLabel: "Pasantías",
          href: "/pasantias",
          icon: BriefcaseBusiness,
          group: "menu",
          keywords: "articulacion practicas profesionales sexto año",
        }
      );
    } else if (role === "coordinador_formacion_general") {
      items.push(
        {
          id: "analitica",
          label: "Analítica Form. General",
          shortLabel: "Analítica",
          href: "/analitica",
          icon: BarChart3,
          group: "menu",
          keywords: "materias filtro formacion general matematica lengua sla",
        },
        {
          id: "control-estudios-gestion",
          label: "Notas Form. General",
          shortLabel: "Notas",
          href: "/control-estudios/gestion?tab=notas",
          icon: FileSpreadsheet,
          group: "menu",
          keywords: "consulta notas formacion general",
        },
        {
          id: "control-estudios-horarios",
          label: "Horarios del Área",
          shortLabel: "Horarios",
          href: "/control-estudios/horarios",
          icon: CalendarClock,
          group: "menu",
          keywords: "horarios bloques secciones formacion general",
        }
      );
    } else if (role === "coordinador_mencion") {
      items.push(
        {
          id: "proyectos-coordinacion",
          label: "Feria PEST Mención",
          shortLabel: "Feria PEST",
          href: "/proyectos/coordinacion",
          icon: FolderKanban,
          group: "menu",
          keywords: "feria socioproductiva proyectos pest mencion",
        },
        {
          id: "analitica",
          label: "Analítica Mención",
          shortLabel: "Analítica",
          href: "/analitica",
          icon: BarChart3,
          group: "menu",
          keywords: "indicadores bi sla mencion riesgo rendimiento",
        },
        {
          id: "control-estudios-horarios",
          label: "Horarios Mención",
          shortLabel: "Horarios",
          href: "/control-estudios/horarios",
          icon: CalendarClock,
          group: "menu",
          keywords: "horarios secciones docentes mencion",
        },
        {
          id: "pasantias-coord",
          label: "Pasantías Mención",
          shortLabel: "Pasantías",
          href: "/pasantias",
          icon: BriefcaseBusiness,
          group: "menu",
          keywords: "pasantias estudiantes sexto año mencion",
        }
      );
    } else if (role === "coordinador_cultura") {
      items.push({
        id: "proyectos-coordinacion",
        label: "Feria PEST (Logística)",
        shortLabel: "Feria PEST",
        href: "/proyectos/coordinacion",
        icon: Palette,
        group: "menu",
        keywords: "feria socioproductiva stands actos cultura eventos",
      });
    }
  }

  // Grupo General
  items.push({
    id: "notificaciones",
    label: "Avisos",
    shortLabel: "Avisos",
    href: "/notificaciones",
    icon: Bell,
    group: "general",
    keywords: "notificaciones bandeja alertas mensajes",
  });

  if (profile.primaryRole === "estudiante") {
    items.push({
      id: "perfil",
      label: "Perfil y Apariencia",
      shortLabel: "Perfil",
      href: "/estudiante/perfil",
      icon: Settings,
      group: "general",
      keywords: "configuracion apariencia color tema dock barra seguridad",
    });
  }

  return items;
}

export function isNavItemActive(
  item: SidebarNavItem,
  pathname: string,
  allItems: SidebarNavItem[],
  homeHref: string
): boolean {
  if (item.href === homeHref) {
    return pathname === item.href;
  }
  const hasMoreSpecificSibling = allItems.some(
    (other) =>
      other.href !== item.href &&
      other.href.startsWith(`${item.href}/`) &&
      (pathname === other.href || pathname.startsWith(`${other.href}/`))
  );
  return (
    !hasMoreSpecificSibling &&
    (pathname === item.href || pathname.startsWith(`${item.href}/`))
  );
}

export interface DashboardSidebarProps {
  profile: NavProfileInput;
  className?: string;
}

/**
 * Barra lateral fija estilo Fernly:
 * - Superficie sólida `bg-muted` con `rounded-[26px]` (cero curvas SVG ni blur).
 * - Riel indicador activo animado en el borde izquierdo.
 * - Tarjeta inferior `.siga-swirl` para acceso directo al Aula Virtual.
 */
export function DashboardSidebar({
  profile,
  className,
}: DashboardSidebarProps) {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const { unreadCount } = useNotifications();
  const [scope, animateRail] = useAnimate<HTMLSpanElement>();
  const itemRefs = React.useRef<Record<string, HTMLAnchorElement | null>>({});
  const lastY = React.useRef<number | null>(null);

  const homeHref = ROLE_HOME_PATH[profile.primaryRole] ?? "/estudiante";
  const canAccessAula = canProfileAccessAulaVirtual(profile);
  const navItems = React.useMemo(() => getRoleNavItems(profile), [profile]);
  const menuItems = React.useMemo(
    () => navItems.filter((item) => item.group === "menu"),
    [navItems]
  );
  const generalItems = React.useMemo(
    () => navItems.filter((item) => item.group === "general"),
    [navItems]
  );

  const activeItemId = React.useMemo(() => {
    const found = navItems.find((item) =>
      isNavItemActive(item, pathname, navItems, homeHref)
    );
    return found?.id ?? null;
  }, [homeHref, navItems, pathname]);

  React.useLayoutEffect(() => {
    const rail = scope.current;
    if (!rail) return;
    const el = activeItemId ? itemRefs.current[activeItemId] : null;
    if (!el) {
      animateRail(rail, { opacity: 0 }, { duration: 0.15 });
      return;
    }
    const y = el.offsetTop + (el.offsetHeight - 36) / 2;
    if (lastY.current === null || reduce) {
      animateRail(rail, { y, opacity: 1 }, { duration: 0 });
      if (lastY.current === null && !reduce) {
        animateRail(
          rail,
          { scaleY: [0, 1] },
          { duration: 0.5, delay: 0.25, ease: E_OUT }
        );
      }
    } else {
      animateRail(rail, { y, opacity: 1 }, { duration: 0.45, ease: E_INOUT });
    }
    lastY.current = y;
  }, [activeItemId, animateRail, reduce, scope]);

  const groups = [
    { id: "menu", label: "Menú", items: menuItems },
    { id: "general", label: "General", items: generalItems },
  ].filter((g) => g.items.length > 0);

  return (
    <motion.aside
      key="siga-desktop-sidebar"
      aria-label="Navegación principal S.I.G.A."
      initial={{ opacity: 0, x: -24, width: 0 }}
      animate={{ opacity: 1, x: 0, width: "var(--siga-sidebar-w)" }}
      exit={{ opacity: 0, x: -24, width: 0 }}
      transition={{ duration: 0.42, ease: E_OUT }}
      className={cn(
        "siga-scroll hidden h-full flex-none flex-col overflow-x-hidden overflow-y-auto overscroll-contain rounded-[26px] bg-muted pb-[18px] pt-[22px] [--siga-sidebar-w:228px] lg:flex xl:[--siga-sidebar-w:252px]",
        className
      )}
    >
      <div className="flex w-[228px] flex-1 flex-col xl:w-[252px]">
        {/* Marca institucional */}
        <Link
          href={homeHref}
          className="siga-focus mx-3 flex items-center gap-3 rounded-2xl px-3.5 py-1.5 transition-opacity hover:opacity-90"
        >
          <span className="grid size-10 flex-none place-items-center rounded-2xl bg-card p-1.5 shadow-[var(--fy-shadow)]">
            <Image
              src="/images/institucion/logotipo.webp"
              alt='Escudo E.T.C. "Andrés Bello"'
              width={28}
              height={28}
              className="size-7 rounded-full object-contain"
            />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[20px] font-semibold leading-tight tracking-[-0.03em] text-foreground">
              S.I.G.A.
            </span>
            <span className="block truncate text-[12px] font-medium text-muted-foreground">
              {ROLE_LABELS[profile.primaryRole]}
            </span>
          </span>
        </Link>

        {/* Grupos de navegación con riel activo vertical */}
        <div className="relative mt-7">
          <span
            ref={scope}
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 z-[1] h-9 w-[5px] origin-center rounded-r-md bg-[var(--fy-700)] opacity-0"
          />

          {groups.map((g, gi) => (
            <nav
              key={g.id}
              aria-labelledby={`siga-nav-${g.id}`}
              className={gi ? "mt-5" : ""}
            >
              <p
                id={`siga-nav-${g.id}`}
                className="px-7 pb-2.5 text-[11.5px] font-medium uppercase tracking-[0.06em] text-[var(--fy-faint)]"
              >
                {g.label}
              </p>
              <ul>
                {g.items.map((item) => {
                  const active = item.id === activeItemId;
                  const Icon = item.icon;
                  return (
                    <li key={item.id}>
                      <Link
                        ref={(el) => {
                          itemRefs.current[item.id] = el;
                        }}
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "siga-focus-in relative flex w-full items-center gap-3.5 px-7 py-2.5 text-left text-[15px] transition-colors duration-200",
                          active
                            ? "font-semibold text-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <Icon
                          className={cn(
                            "size-[20px] flex-none transition-colors",
                            active ? "text-[var(--fy-mark)]" : ""
                          )}
                          strokeWidth={active ? 2 : 1.75}
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.label}</span>
                        {item.id === "notificaciones" && unreadCount > 0 ? (
                          <motion.span
                            key={unreadCount}
                            initial={{ scale: 0.7 }}
                            animate={{ scale: 1 }}
                            transition={{
                              type: "spring",
                              bounce: 0,
                              duration: 0.4,
                            }}
                            className="ml-auto rounded-md bg-[var(--fy-950)] px-[7px] py-0.5 text-[10.5px] font-semibold text-[#f0f7f2]"
                          >
                            {unreadCount > 99 ? "99+" : unreadCount}
                          </motion.span>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          ))}
        </div>

        {/* Tarjeta inferior Swirl — Acceso directo al Aula Virtual */}
        {canAccessAula ? (
          <div className="siga-swirl mx-[18px] mt-auto pt-[18px] rounded-[20px] px-4 pb-4">
            <span className="grid size-[28px] place-items-center rounded-full bg-[#eef4fb] text-[#09152a]">
              <GraduationCap className="size-[15px]" strokeWidth={2.2} aria-hidden="true" />
            </span>
            <p className="mt-3 max-w-[10em] text-[18px] font-semibold leading-[1.18] tracking-[-0.02em]">
              Aula Virtual Bellista
            </p>
            <p className="mt-1.5 text-[12px] leading-snug text-white/75">
              Cursos, guías, laboratorios y Tutor IA en un solo campus.
            </p>
            <Link
              href="/aula-virtual"
              className="mt-4 block w-full rounded-full bg-[var(--fy-800)] px-3 py-2.5 text-center text-[13.5px] font-semibold text-white transition-colors hover:bg-[var(--fy-700)] focus-visible:outline-none focus-visible:shadow-[0_0_0_2px_#eef4fb]"
            >
              Abrir Aula Virtual
            </Link>
          </div>
        ) : null}
      </div>
    </motion.aside>
  );
}
