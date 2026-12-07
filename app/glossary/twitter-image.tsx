import { shareAlt, shareImage, xSize } from "@/lib/share";

// The glossary's card for X, recomposed at 1200×600 by scripts/share-cards.ts.
export const runtime = "nodejs";
export const alt = shareAlt("glossary");
export const size = xSize;
export const contentType = "image/jpeg";

export default function Image() {
  return shareImage("glossary", true);
}
