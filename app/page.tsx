import type { Metadata } from "next";
import Tour from "@/components/home/tour";
import { siteConfig } from "@/lib/content";

export const metadata: Metadata = {
  title: { absolute: siteConfig.title },
  description: siteConfig.description,
  alternates: { canonical: "/" },
  openGraph: { title: siteConfig.title, description: siteConfig.description, url: "/" },
  twitter: { card: "summary_large_image", title: siteConfig.title, description: siteConfig.description },
};

/** The home page: the whole tour, from the top. Every number comes from lib/facts.ts. */
export default function Home() {
  return <Tour />;
}
