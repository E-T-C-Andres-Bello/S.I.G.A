// Service Worker liviano de S.I.G.A. con aislamiento estricto K12.
// Solo se registra en producción para evitar colisiones con el entorno local de desarrollo.

const STATIC_CACHE = "siga-static-v1";
const OFFLINE_PAGES_CACHE = "siga-offline-pages-v1";

const SAFE_OFFLINE_PAGE_PATHS = new Set([
  "/estudiante/estudio",
  "/estudiante/cartelera",
  "/docente/asistencia",
]);

const FORBIDDEN_PREFIXES = [
  "/api/",
  "/control-estudios/orientacion",
  "/login",
  "/sentry-test",
  "/evaluar-pasantia",
];

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== STATIC_CACHE && k !== OFFLINE_PAGES_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SIGA_CLEAR_USER_CACHES") {
    event.waitUntil(caches.delete(OFFLINE_PAGES_CACHE));
  }
});

function isForbiddenPath(pathname) {
  return FORBIDDEN_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix)
  );
}

function isImmutableStaticAsset(pathname) {
  return (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/images/") ||
    pathname.startsWith("/fonts/")
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/_next/webpack-hmr")) return;
  if (url.searchParams.has("_rsc")) return;
  if (isForbiddenPath(url.pathname)) return;

  // Estáticos inmutables: Cache-First
  if (isImmutableStaticAsset(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok && response.type === "basic") {
            const copy = response.clone();
            void caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
    return;
  }

  // Documentos de rutas offline-first seguras: Network-First con respaldo en caché
  if (
    request.mode === "navigate" &&
    SAFE_OFFLINE_PAGE_PATHS.has(url.pathname)
  ) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && response.status === 200) {
            const copy = response.clone();
            void caches
              .open(OFFLINE_PAGES_CACHE)
              .then((cache) => cache.put(url.pathname, copy));
          }
          return response;
        })
        .catch(async () => {
          const direct = await caches.match(request);
          if (direct) return direct;
          const byPath = await caches.match(url.pathname);
          if (byPath) return byPath;
          return new Response(
            "<!doctype html><html lang='es'><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>Sin conexión · S.I.G.A.</title><body style='font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;background:#f7fafb;color:#0f172a;margin:0;padding:24px;text-align:center'><div><h1 style='font-size:1.25rem;margin-bottom:8px'>Estás sin conexión</h1><p style='font-size:.9rem;color:#475569;max-width:340px'>Vuelve a abrir esta sección cuando recuperes señal para actualizar la copia local del dispositivo.</p></div></body></html>",
            {
              status: 503,
              headers: { "Content-Type": "text/html; charset=utf-8" },
            }
          );
        })
    );
  }
});
