import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { HabitatProvider } from "@/lib/store";
import { AppShell } from "@/components/AppShell";
import { StudioIntroGate } from "@/components/StudioIntro";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Epic OS · Media Studio",
  description:
    "Epic Tech AI Media Studio — make pictures, 15s+ video, music. Stitch, store, create chaos.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Epic OS",
  },
  formatDetection: {
    telephone: false,
  },
};

/** Phones, tablets, desktops, notched devices */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#07050a" },
    { media: "(prefers-color-scheme: light)", color: "#07050a" },
  ],
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full min-h-dvh">
        <link rel="preload" href="/audio/intro-vo.mp3" as="audio" type="audio/mpeg" />
        <HabitatProvider>
          <StudioIntroGate>
            <AppShell>{children}</AppShell>
          </StudioIntroGate>
        </HabitatProvider>
      </body>
    </html>
  );
}
