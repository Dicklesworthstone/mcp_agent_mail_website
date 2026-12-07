import { ogSize, shareAlt, shareImage } from "@/lib/share";

// The documentation page's card, drawn by scripts/share-cards.ts into public/share/docs.jpg.
export const runtime = "nodejs";
export const alt = shareAlt("docs");
export const size = ogSize;
export const contentType = "image/jpeg";

export default function Image() {
  return shareImage("docs");
}
