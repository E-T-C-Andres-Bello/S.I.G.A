import * as React from "react";
import type { Metadata } from "next";
import { AnaliticaDashboardView } from "@/components/analitica/AnaliticaDashboardView";
import { getInstitutionalAnalyticsData } from "@/features/analitica/server";
import {
  getAuthenticatedDashboardContext,
  type DashboardUserProfile,
} from "@/lib/auth/dashboard-session";
import AnaliticaLoading from "./loading";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Dirección y Analítica · S.I.G.A. — E.T.C. "Andrés Bello"',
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

async function AnaliticaAsyncContent({
  profile,
  todayIso,
  greeting,
}: {
  profile: DashboardUserProfile;
  todayIso: string;
  greeting: string;
}) {
  const analyticsResult = await getInstitutionalAnalyticsData(profile);

  return (
    <AnaliticaDashboardView
      profile={profile}
      initialData={analyticsResult.ok ? analyticsResult.data : null}
      initialError={analyticsResult.ok ? null : analyticsResult.message}
      todayIso={todayIso}
      greeting={greeting}
    />
  );
}

export default async function AnaliticaHomePage() {
  const profile = await getAuthenticatedDashboardContext();
  const { todayIso, greeting } = getCaracasTimeContext();

  return (
    <React.Suspense fallback={<AnaliticaLoading />}>
      <AnaliticaAsyncContent
        profile={profile}
        todayIso={todayIso}
        greeting={greeting}
      />
    </React.Suspense>
  );
}
