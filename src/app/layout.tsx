import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const socialImage =
  "https://raw.githubusercontent.com/HariSeldon1453-cmyk/AI-Swarm-Intelligence-Experiment/main/public/og-card.png";

const sans = localFont({
  src: [
    { path: "./fonts/ibm-plex-sans-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/ibm-plex-sans-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/ibm-plex-sans-latin-600-normal.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-sans",
  display: "swap",
  adjustFontFallback: "Arial",
});

const mono = localFont({
  src: [
    { path: "./fonts/ibm-plex-mono-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/ibm-plex-mono-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/ibm-plex-mono-latin-600-normal.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-mono",
  display: "swap",
  adjustFontFallback: "Arial",
});

const serif = localFont({
  src: "./fonts/instrument-serif-latin-400-normal.woff2",
  weight: "400",
  style: "normal",
  variable: "--font-serif",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});

export const metadata: Metadata = {
  title: {
    default: "SieveIR — a feedback loop for retrieved context",
    template: "%s · SieveIR",
  },
  description:
    "An inspectable retrieval compiler that turns noisy context into zero-prose SieveIR, checks the result, and gives frontier models a typed signal.",
  icons: { icon: "/favicon.svg" },
  openGraph: {
    type: "website",
    siteName: "SieveIR",
    title: "SieveIR — a feedback loop for retrieved context",
    description:
      "Compile noisy retrieval into a typed, zero-prose signal. Inspect facts, contradictions, pruned errors, and validation feedback.",
    images: [
      {
        url: socialImage,
        width: 1200,
        height: 630,
        alt: "SieveIR: a luminous hexagonal signal field around a zero-prose retrieval compiler",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "SieveIR — a feedback loop for retrieved context",
    description:
      "Compile noisy retrieval into a typed signal, validate it, and inspect the feedback loop.",
    images: [socialImage],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${sans.variable} ${mono.variable} ${serif.variable}`}>{children}</body>
    </html>
  );
}
