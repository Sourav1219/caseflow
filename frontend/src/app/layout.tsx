import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";

import { Providers } from "@/components/app/providers";

import "./globals.css";

// Fonts from the Sage and paper guide: Newsreader (headings), Inter (body), JetBrains Mono (IDs and
// figures). Variable Latin files kept in ./fonts (SIL Open Font License) and served by next/font/local.
const body = localFont({
  src: "./fonts/inter-latin.woff2",
  weight: "100 900",
  variable: "--font-body",
  display: "swap",
});
const heading = localFont({
  src: [
    { path: "./fonts/newsreader-latin.woff2", weight: "200 800", style: "normal" },
    { path: "./fonts/newsreader-latin-italic.woff2", weight: "200 800", style: "italic" },
  ],
  variable: "--font-heading",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});
const mono = localFont({
  src: "./fonts/jetbrains-mono-latin.woff2",
  weight: "100 800",
  variable: "--font-mono",
  display: "swap",
});

const DESCRIPTION =
  "Structured patient case taking for general-medicine clinics: visits and follow-ups, prescriptions, appointments and a patient portal.";

export const metadata: Metadata = {
  // Absolute URLs for the share image; set NEXT_PUBLIC_SITE_URL to the Vercel address in production.
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: "CaseFlow", template: "%s | CaseFlow" },
  description: DESCRIPTION,
  applicationName: "CaseFlow",
  openGraph: {
    type: "website",
    siteName: "CaseFlow",
    title: "CaseFlow",
    description: DESCRIPTION,
    locale: "en_IN",
  },
  twitter: { card: "summary_large_image", title: "CaseFlow", description: DESCRIPTION },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f5f0" },
    { media: "(prefers-color-scheme: dark)", color: "#111413" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: next-themes sets the theme class on <html> before React hydrates.
    <html
      lang="en-IN"
      suppressHydrationWarning
      className={`${body.variable} ${heading.variable} ${mono.variable}`}
    >
      <body className="min-h-dvh">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
