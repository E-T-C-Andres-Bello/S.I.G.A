import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'S.I.G.A. — E.T.C. "Andrés Bello"',
    short_name: "S.I.G.A.",
    description:
      'Sistema Integral de Gestión Académica Offline-First de la Escuela Técnica Comercial "Andrés Bello" (Puerto Ordaz).',
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#f7fafb",
    theme_color: "#1c47c4",
    lang: "es-VE",
    icons: [
      {
        src: "/images/institucion/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/images/institucion/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/images/institucion/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/images/institucion/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}
