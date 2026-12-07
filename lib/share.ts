import { readFile } from "node:fs/promises";
import { join } from "node:path";
import cards from "@/public/share/cards.json";

/**
 * The share cards scripts/share-cards.ts draws into public/share: <id>.jpg at 1200×630 for Open
 * Graph, <id>-wide.jpg at 1200×600 for X, and cards.json with what each one shows. The
 * opengraph-image and twitter-image files beside each page hand them out through these helpers,
 * so every page announces its own card and no page metadata names an image.
 */
export type ShareCard = keyof typeof cards;

export const ogSize = { width: 1200, height: 630 };
export const xSize = { width: 1200, height: 600 };

/** A card's alt text, as the script wrote it beside the picture. */
export function shareAlt(id: ShareCard): string {
  return cards[id].alt;
}

/** A file the script drew into public/share, as a response. */
async function serve(name: string, type: string): Promise<Response> {
  const bytes = await readFile(join(process.cwd(), "public", "share", name));
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": type } });
}

/** The card's JPEG: the Open Graph cut, or with `wide` the one for X. */
export function shareImage(id: ShareCard, wide = false): Promise<Response> {
  return serve(`${id}${wide ? "-wide" : ""}.jpg`, "image/jpeg");
}

/** The mark on a dark tile, 64 × 64, for the browser tab. */
export function shareIcon(): Promise<Response> {
  return serve("icon.png", "image/png");
}
