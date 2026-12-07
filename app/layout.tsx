import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { siteConfig, getWebSiteJsonLd, getSoftwareApplicationJsonLd } from "@/lib/content";
import { JsonLd } from "@/components/json-ld";
import ClientShell from "@/components/client-shell";
import SiteHeader from "@/components/site-header";
import SiteFooter from "@/components/site-footer";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  display: "swap",
});

// Each page sets its own canonical URL; the share images come from the opengraph-image and
// twitter-image files beside each page, so none are named here.
export const metadata: Metadata = {
  title: {
    default: siteConfig.title,
    template: `%s · ${siteConfig.name}`,
  },
  description: siteConfig.description,
  metadataBase: new URL(siteConfig.url),
  applicationName: siteConfig.name,
  openGraph: {
    siteName: siteConfig.name,
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    creator: "@doodlestein",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: "#05080d",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/** Set before the first paint, so the blocks that rise into view start where they rise from. */
// If the client shell never starts (a script blocked or failing to load), the blocks would stay
// hidden; after four seconds without it, the motion is disarmed and everything simply shows.
const armMotion = `document.documentElement.classList.add("js");setTimeout(function(){if(!window.__amShell)document.documentElement.classList.remove("js")},4000)`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // The font variables sit on <html>, where globals.css resolves --sans and --mono from them.
    <html lang="en" className={`dark ${inter.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: armMotion }} />
        <JsonLd data={getWebSiteJsonLd()} />
        <JsonLd data={getSoftwareApplicationJsonLd()} />
      </head>
      <body>
        <a href="#main-content" className="skip">
          Skip to content
        </a>
        <SiteHeader />
        <ClientShell>{children}</ClientShell>
        <SiteFooter />
      </body>
    </html>
  );
}
