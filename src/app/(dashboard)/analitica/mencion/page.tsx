import * as React from "react";
import type { Metadata } from "next";
import { MencionCoordinationView } from "@/components/analitica/MencionCoordinationView";
import type { SupervisionMode } from "@/features/menciones/coordinacion-schemas";
import { getMencionCoordinationData } from "@/features/menciones/coordinacion-server";
import {
  getAuthenticatedDashboardContext,
  type DashboardUserProfile,
} from "@/lib/auth/dashboard-session";
import MencionCoordinationLoading from "./loading";

export const metadata: Metadata = {
  title: 'Coordinación de Mención · S.I.G.A. — E.T.C. "Andrés Bello"',
};

function getCaracasTimeContext(): { todayIso: string; greeting: string } {
  const now = new Date();
  const dateFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Caracas",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const hourFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Caracas",
    hour: "numeric",
    hour12: false,
  });

  const hour = Number(hourFormatter.format(now));
  const greeting =
    hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";

  return {
    todayIso: dateFormatter.format(now),
    greeting,
  };
}

async function MencionAsyncContent({
  profile,
  mencionId,
  mode,
  todayIso,
  greeting,
}: {
  profile: DashboardUserProfile;
  mencionId: string | null;
  mode: SupervisionMode;
  todayIso: string;
  greeting: string;
}) {
  const result = await getMencionCoordinationData(profile, mencionId, mode);

  return (
    <MencionCoordinationView
      profile={profile}
      initialData={result.ok ? result.data : null}
      initialError={result.ok ? null : result.message}
      todayIso={todayIso}
      greeting={greeting}
    />
  );
}

export default async function MencionCoordinationPage({
  searchParams,
}: {
  searchParams: Promise<{ mencionId?: string; mode?: string }>;
}) {
  const [profile, resolvedParams] = await Promise.all([
    getAuthenticatedDashboardContext(),
    searchParams,
  ]);
  const { todayIso, greeting } = getCaracasTimeContext();
  const mode: SupervisionMode =
    resolvedParams.mode === "formacion_general" ||
    resolvedParams.mode === "formacion_cientifica_tecnologica"
      ? resolvedParams.mode
      : "mencion";

  return (
    <React.Suspense fallback={<MencionCoordinationLoading />}>
      <MencionAsyncContent
        profile={profile}
        mencionId={resolvedParams.mencionId ?? null}
        mode={mode}
        todayIso={todayIso}
        greeting={greeting}
      />
    </React.Suspense>
  );
}
