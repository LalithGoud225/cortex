import type { Metadata, Viewport } from "next";
import "./globals.css";
import { BRAND } from "@/lib/brand";
import { BASE_PATH, IS_STATIC } from "@/lib/runtime";

export const metadata: Metadata = {
  title: { default: `${BRAND.name} — ${BRAND.tagline}`, template: `%s · ${BRAND.name}` },
  description:
    "Cortex is a second brain that shows everything you know as a living 3D brain. Capture anything, let AI connect it, ask questions across your knowledge, and keep it from fading with spaced repetition.",
  applicationName: BRAND.name,
  manifest: IS_STATIC ? undefined : "/manifest.webmanifest",
  icons: { icon: `${BASE_PATH}/icon.svg`, apple: `${BASE_PATH}/icon.svg` },
  openGraph: { title: `${BRAND.name} — ${BRAND.tagline}`, description: "Your knowledge as a living 3D brain.", type: "website" },
};

export const viewport: Viewport = {
  themeColor: "#05060d",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh overflow-x-hidden">
        {children}
        {/* the browser build is already fully local, so it skips the offline service worker */}
        {!IS_STATIC && (
          <script
            dangerouslySetInnerHTML={{
              __html: `if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}))}`,
            }}
          />
        )}
      </body>
    </html>
  );
}
