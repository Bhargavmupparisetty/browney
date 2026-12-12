import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { config as faConfig } from "@fortawesome/fontawesome-svg-core";
import "./globals.css";

faConfig.autoAddCss = false;

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Gloombook — Zero-Commission Storefronts & Telegram OS",
  description:
    "Clean, high-trust storefronts and Telegram-first direct UPI commerce for Indian independent sellers and creators.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-white text-[#111111] selection:bg-[#111111] selection:text-white">
        {children}
      </body>
    </html>
  );
}
