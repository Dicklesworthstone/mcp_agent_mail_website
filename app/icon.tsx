import { shareIcon } from "@/lib/share";

// The mark (components/site-header.tsx) on a dark tile, drawn by scripts/share-cards.ts into
// public/share/icon.png. app/apple-icon.png is the same mark at 180 × 180.
export const runtime = "nodejs";
export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default function Icon() {
  return shareIcon();
}
