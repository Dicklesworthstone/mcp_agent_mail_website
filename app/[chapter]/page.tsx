import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Tour from "@/components/home/tour";
import { chapters, siteConfig, type ChapterId } from "@/lib/content";

/** One page per chapter, prerendered; any other single-segment path is a 404. */
export const dynamicParams = false;

export function generateStaticParams() {
  return chapters.map((c) => ({ chapter: c.id }));
}

type Params = Promise<{ chapter: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { chapter } = await params;
  const c = chapters.find((x) => x.id === chapter);
  if (!c) return {};
  const title = `${c.title} · ${siteConfig.name}`;
  return {
    title: { absolute: title },
    description: c.blurb,
    alternates: { canonical: `/${c.id}` },
    openGraph: { title, description: c.blurb, url: `/${c.id}` },
    twitter: { card: "summary_large_image", title, description: c.blurb },
  };
}

/** The whole tour, opened at this chapter, so a shared link lands where it points. */
export default async function ChapterPage({ params }: { params: Params }) {
  const { chapter } = await params;
  if (!chapters.some((x) => x.id === chapter)) notFound();
  return <Tour start={chapter as ChapterId} />;
}
