"use client";

import * as React from "react";
import {
  BookOpenCheck,
  CalendarCheck2,
  CalendarClock,
  ClipboardList,
  GraduationCap,
} from "lucide-react";
import { cn } from "cn";
import type {
  ControlEstudiosEstructuraData,
  ControlEstudiosInscripcionesData,
  ControlEstudiosNotasData,
} from "@/features/control-estudios/core-schemas";
import type { ControlEstudiosHorariosData } from "@/features/control-estudios/horarios-schemas";
import type { ControlEstudiosRolePermissions } from "@/lib/auth/rbac";
import { ControlEstudiosEstructuraView } from "./ControlEstudiosEstructuraView";
import { ControlEstudiosHorariosView } from "./ControlEstudiosHorariosView";
import { ControlEstudiosInscripcionesView } from "./ControlEstudiosInscripcionesView";
import { ControlEstudiosNotasView } from "./ControlEstudiosNotasView";

type UnifiedSectionKey = "estructura" | "inscripciones" | "notas" | "horarios";

export function ControlEstudiosUnifiedView({
  estructura,
  inscripciones,
  notas,
  horarios,
  initialSection = "estructura",
  permissions,
}: {
  estructura: ControlEstudiosEstructuraData | null;
  inscripciones: ControlEstudiosInscripcionesData | null;
  notas: ControlEstudiosNotasData;
  horarios: ControlEstudiosHorariosData;
  initialSection?: UnifiedSectionKey;
  permissions?: ControlEstudiosRolePermissions;
}) {
  const effectivePermissions: ControlEstudiosRolePermissions = permissions ?? {
    canViewOverview: true,
    canEditStructure: true,
    canEditEnrollments: true,
    canEditGrades: true,
    canReopenMomento: true,
    canEditSchedules: true,
    canManageTramites: true,
    canRevokeQr: true,
    componentScope: null,
  };

  const tabs = React.useMemo(
    () =>
      (
        [
          ...(estructura
            ? [
                {
                  key: "estructura" as const,
                  label: "Períodos y Secciones",
                  icon: CalendarCheck2,
                },
              ]
            : []),
          ...(inscripciones
            ? [
                {
                  key: "inscripciones" as const,
                  label: "Inscripciones y OCR",
                  icon: ClipboardList,
                },
              ]
            : []),
          {
            key: "notas" as const,
            label: "Notas MPPE",
            icon: BookOpenCheck,
          },
          {
            key: "horarios" as const,
            label: "Horarios",
            icon: CalendarClock,
          },
        ] as const
      ),
    [estructura, inscripciones]
  );

  const fallbackSection = tabs[0]?.key ?? "notas";
  const resolvedInitialSection = tabs.some((t) => t.key === initialSection)
    ? initialSection
    : fallbackSection;

  const [section, setSection] =
    React.useState<UnifiedSectionKey>(resolvedInitialSection);

  React.useEffect(() => {
    if (!tabs.some((t) => t.key === section)) {
      setSection(fallbackSection);
    }
  }, [tabs, section, fallbackSection]);

  return (
    <div className="font-hero flex flex-col gap-5 pb-10">
      {/* Cabecera unificada de Control de Estudios y Secretaría */}
      <header className="siga-surface flex flex-col gap-4 rounded-[26px] border p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/12 px-2.5 py-0.5 text-[11px] font-medium text-primary dark:text-[#7dd3fc]">
            <GraduationCap className="size-3.5" />
            Módulo Administrativo Central
          </span>
          <h1 className="mt-1 text-xl font-medium tracking-tight text-foreground sm:text-2xl">
            Control de Estudios y Secretaría
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {notas.activeSchoolYear
              ? `Período vigente: ${notas.activeSchoolYear.name}`
              : "Configura o activa un año escolar para comenzar."}
          </p>
        </div>

        {/* Selector de Secciones (cambio instantáneo en cliente) */}
        <div
          role="tablist"
          aria-label="Secciones de Control de Estudios y Secretaría"
          className="siga-subsurface flex flex-wrap items-center gap-1 rounded-2xl border p-1"
        >
          {tabs.map((item) => {
            const Icon = item.icon;
            const isActive = section === item.key;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSection(item.key)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Contenido de la sección activa */}
      {section === "estructura" && estructura && (
        <ControlEstudiosEstructuraView
          data={estructura}
          embedded
          readOnly={!effectivePermissions.canEditStructure}
        />
      )}
      {section === "inscripciones" && inscripciones && (
        <ControlEstudiosInscripcionesView
          data={inscripciones}
          embedded
          readOnly={!effectivePermissions.canEditEnrollments}
        />
      )}
      {section === "notas" && (
        <ControlEstudiosNotasView
          data={notas}
          embedded
          readOnly={!effectivePermissions.canEditGrades}
          canEmitBoletines={effectivePermissions.canManageTramites}
        />
      )}
      {section === "horarios" && (
        <ControlEstudiosHorariosView
          data={horarios}
          embedded
          readOnly={!effectivePermissions.canEditSchedules}
        />
      )}
    </div>
  );
}

