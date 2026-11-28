import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Newsreader } from "next/font/google";

import { Providers } from "@/components/app/providers";

import "./globals.css";

// Fonts from the Sage and paper guide: Newsreader (headings) + Inter (body). Self-hosted by next/font.
const body = Inter({ subsets: ["latin"], variable: "--font-body", display: "swap" });
const heading = Newsreader({
  subsets: ["latin"],
  axes: ["opsz"],
  style: ["normal", "italic"],
  variable: "--font-heading",
  display: "swap",
});
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  title: { default: "CaseFlow", template: "%s | CaseFlow" },
  description: "Patient case taking software for general-medicine clinics.",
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
