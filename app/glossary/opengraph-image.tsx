import { ogSize, shareAlt, shareImage } from "@/lib/share";

// The glossary's card, drawn by scripts/share-cards.ts.
export const runtime = "nodejs";
export const alt = shareAlt("glossary");
export const size = ogSize;
export const contentType = "image/jpeg";

export default function Image() {
  return shareImage("glossary");
}
