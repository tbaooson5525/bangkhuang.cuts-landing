import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { SiteHeader } from "@/components/site-header";
import { TransitionProvider, TransitionStage } from "@/components/transition-provider";
import { ViewportVars } from "@/components/viewport-vars";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Photoyoshi | Takamitsu Motoyoshi",
    template: "%s | Photoyoshi",
  },
  description:
    "Takamitsu Motoyoshi is a photographer based in Tokyo, Japan, specializing in lifestyle photos and videos.",
  icons: {
    icon: [
      { url: "/assets/img/favicon/favicon.ico" },
      { url: "/assets/img/favicon/icon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/assets/img/favicon/icon-16x16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: "/assets/img/favicon/apple-touch-icon.png",
  },
  openGraph: {
    title: "Photoyoshi | Takamitsu Motoyoshi",
    description: "Lifestyle photographer based in Tokyo, Japan.",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f1efe7",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <ViewportVars />
        <TransitionProvider>
          <SiteHeader />
          <TransitionStage>{children}</TransitionStage>
        </TransitionProvider>
        <Analytics />
      </body>
    </html>
  );
}
