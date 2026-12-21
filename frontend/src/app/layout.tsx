import type { Metadata } from "next";
import { Suspense } from "react";
import { Inter } from "next/font/google";
import { AppNavbar } from "@/features/auth/app-navbar";
import { AuthProvider } from "@/features/auth/auth-context";
import { MetaPixel } from "@/components/analytics/meta-pixel";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const SITE_TITLE = "Constructorio | Gestión Técnica de Obras";
const SITE_DESCRIPTION =
  "Plataforma de seguimiento de obra, hitos, cómputo de materiales y auditoría visual.";

export const metadata: Metadata = {
  metadataBase: new URL("https://constructorio.xendar.com.ar"),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/logo-icon.png", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: [{ url: "/logo-square.jpg", sizes: "180x180", type: "image/jpeg" }],
  },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    siteName: "Constructorio",
    locale: "es_AR",
    type: "website",
    images: [
      {
        url: "/logo-square.jpg",
        width: 2048,
        height: 2048,
        alt: "Constructorio",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ["/logo-square.jpg"],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-[#FAFAF9] text-[#1C1917]">
        <AuthProvider>
          <Suspense fallback={null}>
            <MetaPixel />
          </Suspense>
          <Suspense fallback={null}>
            <AppNavbar />
          </Suspense>
          <main className="flex-1">{children}</main>
        </AuthProvider>
      </body>
    </html>
  );
}
