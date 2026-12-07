import { chapters } from "@/lib/content";
import { ogSize, shareAlt, shareImage } from "@/lib/share";

// Each chapter page's own card, drawn by scripts/share-cards.ts into public/share/<chapter>.jpg.
// generateImageMetadata gives every chapter its own alt text; any other path has no card.
export const runtime = "nodejs";
export const contentType = "image/jpeg";

type Params = { chapter: string };

export function generateImageMetadata({ params }: { params: Params }) {
  const c = chapters.find((x) => x.id === params.chapter);
  return c ? [{ id: "card", alt: shareAlt(c.id), size: ogSize, contentType }] : [];
}

export default async function Image({ params }: { params: Promise<Params> }) {
  const { chapter } = await params;
  const c = chapters.find((x) => x.id === chapter);
  if (!c) return new Response("Not found", { status: 404 });
  return shareImage(c.id);
}
