import type { MetadataRoute } from "next";
import { chapters, siteConfig } from "@/lib/content";
import { facts } from "@/lib/facts";

/**
 * Every page, dated by the Rust commit its facts were recorded from, so the date changes when the
 * content does rather than on every build.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = siteConfig.url.replace(/\/$/, "");
  const lastModified = new Date(facts.rustHead.date);
  return [
    { url: `${baseUrl}/`, lastModified, changeFrequency: "weekly", priority: 1.0 },
    ...chapters.map((c) => ({
      url: `${baseUrl}/${c.id}`,
      lastModified,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    { url: `${baseUrl}/getting-started`, lastModified, changeFrequency: "monthly", priority: 0.9 },
    { url: `${baseUrl}/spec-explorer`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/glossary`, lastModified, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/support`, lastModified, changeFrequency: "yearly", priority: 0.3 },
    { url: `${baseUrl}/privacy`, lastModified, changeFrequency: "yearly", priority: 0.3 },
  ];
}
