const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();
const sentryActive =
  Boolean(dsn) &&
  (process.env.NODE_ENV === "production" ||
    process.env.NEXT_PUBLIC_SENTRY_DEV_ENABLED === "1");

let routerTransitionCapture: ((href: string, navigationType: string) => void) | null =
  null;

if (sentryActive && dsn) {
  void Promise.all([
    import("@sentry/nextjs"),
    import("@/lib/analytics/sentry-scrub"),
  ]).then(([Sentry, scrub]) => {
    Sentry.init({
      dsn,
      enabled: true,
      environment: scrub.getSentryEnvironment(),
      dataCollection: scrub.SIGA_DATA_COLLECTION,
      tunnel: true,
      tracesSampleRate: scrub.getSentryTracesSampleRate(),
      beforeSend: scrub.scrubSentryEvent,
      beforeBreadcrumb: scrub.scrubSentryBreadcrumb,
    });
    routerTransitionCapture = Sentry.captureRouterTransitionStart;
  });
}

export function onRouterTransitionStart(
  href: string,
  navigationType: string
): void {
  routerTransitionCapture?.(href, navigationType);
}
