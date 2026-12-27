import type { MetadataRoute } from "next";

const DEFAULT_BASE_URL = "https://siga.etcandresbello.org";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL?.trim() || DEFAULT_BASE_URL
  ).replace(/\/+$/, "");
  const lastModified = new Date();

  return [
    {
      url: `${baseUrl}/`,
      lastModified,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${baseUrl}/verificar`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/legal`,
      lastModified,
      changeFrequency: "yearly",
      priority: 0.5,
    },
    {
      url: `${baseUrl}/legal/en`,
      lastModified,
      changeFrequency: "yearly",
      priority: 0.5,
    },
  ];
}
