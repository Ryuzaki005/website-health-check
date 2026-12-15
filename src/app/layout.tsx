import type { Metadata } from "next";
import { IBM_Plex_Sans, IBM_Plex_Mono, IBM_Plex_Sans_Condensed } from "next/font/google";
import { connection } from "next/server";
import "./globals.css";

// BLOCK A — The three typefaces of a lab report: text, headings, measured values.
const sans = IBM_Plex_Sans({ variable: "--font-plex-sans", subsets: ["latin"], weight: ["400", "500", "600"] });
const condensed = IBM_Plex_Sans_Condensed({ variable: "--font-plex-condensed", subsets: ["latin"], weight: ["500", "700"] });
const mono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500"] });

// BLOCK B — What search engines and link previews show.
export const metadata: Metadata = {
  title: "Website Health Check — security and data-cost check-up",
  description: "Paste a website address and get a plain-language check-up: HTTPS, certificate, security headers, email spoofing protection, and how many megabytes one visit costs on mobile data.",
};

// BLOCK C — Build every page for each visit, not once at build time: Next.js can only put the
// visit's nonce (src/proxy.ts) on its scripts while it renders. A page built in advance has
// no nonce, and the Content-Security-Policy would block all its scripts.
// `instant = false`: these pages have no static part on purpose (Cache Components would refuse otherwise).
export const instant = false;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  await connection(); // wait for a real request before rendering
  return (
    <html lang="en" className={`${sans.variable} ${condensed.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
