import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const isDev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  distDir:
    process.env.NEXT_DIST_DIR ||
    (isDev ? ".next-dev" : ".next"),
  images: {
    formats: ["image/avif", "image/webp"],
  },
  // Evita que Turbopack/Webpack reempaquete SDKs pesados exclusivos de Node.js
  serverExternalPackages: [
    "pg",
    "pg-native",
    "@aws-sdk/client-s3",
    "@aws-sdk/s3-request-presigner",
    "@aws-sdk/s3-presigned-post",
  ],
  // Mantiene las rutas visitadas calientes en RAM durante desarrollo local (evita recompilar cada 15s)
  onDemandEntries: {
    maxInactiveAge: 5 * 60 * 1000,
    pagesBufferLength: 12,
  },
  experimental: {
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
    optimizePackageImports: [
      "lucide-react",
      "radix-ui",
      "motion",
      "sonner",
      "qrcode.react",
      "zod",
      "class-variance-authority",
      "@sentry/nextjs",
    ],
  },
};

export default isDev
  ? nextConfig
  : withSentryConfig(nextConfig, {
      org: process.env.SENTRY_ORG || "escuela-tecnica-comercial-andr",
      project: process.env.SENTRY_PROJECT || "siga",
      silent: !process.env.CI,
      widenClientFileUpload: true,
      sourcemaps: {
        deleteSourcemapsAfterUpload: true,
      },
    });
