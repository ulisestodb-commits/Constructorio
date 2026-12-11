import type { Metadata } from "next";
import { Suspense } from "react";
import { Inter } from "next/font/google";
import { AppNavbar } from "@/features/auth/app-navbar";
import { AuthProvider } from "@/features/auth/auth-context";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Constructorio | Gestión Técnica de Obras",
  description:
    "Plataforma de seguimiento de obra, hitos, cómputo de materiales y auditoría visual.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-[#FAFAF9] text-[#1C1917]">
        <AuthProvider>
          <Suspense fallback={null}>
            <AppNavbar />
          </Suspense>
          <main className="flex-1">{children}</main>
        </AuthProvider>
      </body>
    </html>
  );
}
