import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Instrument_Serif } from "next/font/google";
import "./globals.css";

const socialImage =
  "https://raw.githubusercontent.com/HariSeldon1453-cmyk/AI-Swarm-Intelligence-Experiment/main/public/og-card.png";

const sans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sans",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
});

const serif = Instrument_Serif({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-serif",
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
