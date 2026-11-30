import type { Metadata, Viewport } from "next";
import { Fraunces, Nunito } from "next/font/google";
import "./globals.css";

const display = Fraunces({ subsets: ["latin"], variable: "--font-display" });
const sans = Nunito({ subsets: ["latin"], weight: ["500", "700", "800"], variable: "--font-body" });

export const metadata: Metadata = {
  title: "Salon Sora",
  description: "Before and after photos for Salon Sora stylists.",
  applicationName: "Salon Sora",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Sora", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/icon-192.png" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#7d2e3a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${display.variable} ${sans.variable}`}>{children}</body>
    </html>
  );
}
