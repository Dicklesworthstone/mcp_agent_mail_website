import { ogSize, shareAlt, shareImage } from "@/lib/share";

// The getting-started page's card, drawn by scripts/share-cards.ts.
export const runtime = "nodejs";
export const alt = shareAlt("getting-started");
export const size = ogSize;
export const contentType = "image/jpeg";

export default function Image() {
  return shareImage("getting-started");
}
