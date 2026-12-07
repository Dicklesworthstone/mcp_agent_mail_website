import { ogSize, shareAlt, shareImage } from "@/lib/share";

// The home page's card, drawn by scripts/share-cards.ts into public/share/home.jpg.
export const runtime = "nodejs";
export const alt = shareAlt("home");
export const size = ogSize;
export const contentType = "image/jpeg";

export default function Image() {
  return shareImage("home");
}
