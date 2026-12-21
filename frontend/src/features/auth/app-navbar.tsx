"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { useAuth } from "@/features/auth/auth-context";
import { BrandLogoMark } from "@/features/navigation/brand-mark";

const HIDDEN_NAVBAR_PATHS = new Set(["/", "/login", "/privacidad", "/terminos"]);

export function AppNavbar() {
  const { user, signOut } = useAuth();
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  // Hide top navbar on auth, legal, and workspace pages (workspace uses the collapsible sidebar)
  if (
    HIDDEN_NAVBAR_PATHS.has(pathname) ||
    pathname.startsWith("/auth/") ||
    /^\/projects\/[^/]+/.test(pathname)
  ) {
    return null;
  }
  const visibleUser = mounted ? user : null;

  return (
    <header className="border-b border-stone-800 bg-[#1A1918] text-white shadow-xs">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/projects" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <BrandLogoMark surface="dark" size="md" />
            <span className="text-base text-white">Constructorio</span>
          </Link>
          {visibleUser ? (
            <Link href="/projects" className="text-sm font-medium text-stone-300 transition hover:text-[#FFF7ED]">
              Mis Obras
            </Link>
          ) : null}
        </div>
        {visibleUser ? (
          <div className="flex items-center gap-4">
            <span className="hidden text-xs text-stone-400 sm:inline">{visibleUser.email ?? ""}</span>
            <button
              type="button"
              onClick={async () => { await signOut(); router.replace("/login"); }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-700 bg-[#292524] px-3 py-1.5 text-xs font-medium text-stone-100 transition hover:border-[#C2410C] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Cerrar sesión
            </button>
          </div>
        ) : null}
      </div>
    </header>
  );
}
