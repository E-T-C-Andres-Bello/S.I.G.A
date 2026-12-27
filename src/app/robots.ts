import type { MetadataRoute } from "next";

const DEFAULT_BASE_URL = "https://siga.etcandresbello.org";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL?.trim() || DEFAULT_BASE_URL
  ).replace(/\/+$/, "");

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/legal", "/legal/en", "/verificar"],
        disallow: [
          "/estudiante",
          "/docente",
          "/control-estudios",
          "/analitica",
          "/aula-virtual",
          "/pasantias",
          "/proyectos",
          "/notificaciones",
          "/cartelera",
          "/api/",
          "/evaluar-pasantia",
          "/sentry-test",
          "/login",
          "/portafolio",
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
