import type { Metadata } from "next";
import "./globals.css";
import { AppProvider } from "@/components/AppProvider";
import { MotionProvider } from "@/components/motion/MotionProvider";
import { CustomCursor } from "@/components/motion/CustomCursor";
import { SplashLoader } from "@/components/SplashLoader";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "Maison Knurl — Precision Hardware & Acoustic Objects",
  applicationName: "Maison Knurl",
  description:
    "Precision-machined acoustics, titanium timepieces, and sculptural desk instruments crafted for quiet permanence.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/knurl-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/knurl-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;0,600;1,300;1,400;1,500&family=IBM+Plex+Mono:wght@400;500&family=Jost:wght@300;400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans min-h-screen flex flex-col bg-[var(--canvas)] text-[var(--ink)] transition-colors duration-300">
        <AppProvider>
          <MotionProvider>
            <SplashLoader />
            <CustomCursor />
            <AppShell>{children}</AppShell>
          </MotionProvider>
        </AppProvider>
      </body>
    </html>
  );
}
