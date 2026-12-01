import * as React from "react";
import type { Metadata } from "next";
import { MencionCoordinationView } from "@/components/analitica/MencionCoordinationView";
import { getMencionCoordinationData } from "@/features/menciones/coordinacion-server";
import {
  getAuthenticatedDashboardContext,
  type DashboardUserProfile,
} from "@/lib/auth/dashboard-session";
import MencionCoordinationLoading from "./loading";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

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
  todayIso,
  greeting,
}: {
  profile: DashboardUserProfile;
  mencionId: string | null;
  todayIso: string;
  greeting: string;
}) {
  const result = await getMencionCoordinationData(profile, mencionId);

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
  searchParams: Promise<{ mencionId?: string }>;
}) {
  const [profile, resolvedParams] = await Promise.all([
    getAuthenticatedDashboardContext(),
    searchParams,
  ]);
  const { todayIso, greeting } = getCaracasTimeContext();

  return (
    <React.Suspense fallback={<MencionCoordinationLoading />}>
      <MencionAsyncContent
        profile={profile}
        mencionId={resolvedParams.mencionId ?? null}
        todayIso={todayIso}
        greeting={greeting}
      />
    </React.Suspense>
  );
}
