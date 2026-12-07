import { chapters } from "@/lib/content";
import { shareAlt, shareImage, xSize } from "@/lib/share";

// Each chapter page's card for X, recomposed at 1200×600 by scripts/share-cards.ts.
// generateImageMetadata gives every chapter its own alt text; any other path has no card.
export const runtime = "nodejs";
export const contentType = "image/jpeg";

type Params = { chapter: string };

export function generateImageMetadata({ params }: { params: Params }) {
  const c = chapters.find((x) => x.id === params.chapter);
  return c ? [{ id: "card", alt: shareAlt(c.id), size: xSize, contentType }] : [];
}

export default async function Image({ params }: { params: Promise<Params> }) {
  const { chapter } = await params;
  const c = chapters.find((x) => x.id === chapter);
  if (!c) return new Response("Not found", { status: 404 });
  return shareImage(c.id, true);
}
