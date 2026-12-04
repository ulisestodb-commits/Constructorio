"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Building2, LogOut } from "lucide-react";
import { useAuth } from "@/features/auth/auth-context";

export function AppNavbar() {
  const { user, signOut } = useAuth();
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  if (pathname === "/login") return null;
  const visibleUser = mounted ? user : null;

  return (
    <header className="border-b border-slate-800 bg-[#16273E] text-white shadow-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <NavbarBrand />
          {visibleUser ? (
            <Link href="/projects" className="text-sm font-medium text-slate-200 hover:text-[#2EA3A7]">
              Mis Obras
            </Link>
          ) : null}
        </div>
        {visibleUser ? (
          <NavbarUserActions
            email={visibleUser.email ?? ""}
            onLogout={async () => { await signOut(); router.replace("/login"); }}
          />
        ) : null}
      </div>
    </header>
  );
}

function NavbarBrand() {
  return (
    <Link href="/projects" className="flex items-center gap-2.5 font-semibold tracking-tight">
      <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#218C90]">
        <Building2 className="h-4 w-4 text-white" />
      </span>
      <span className="text-base">Constructorio</span>
    </Link>
  );
}

function NavbarUserActions({ email, onLogout }: { email: string; onLogout: () => void }) {
  return (
    <div className="flex items-center gap-4">
      <span className="hidden text-xs text-slate-300 sm:inline">{email}</span>
      <button
        type="button" onClick={onLogout}
        className="inline-flex items-center gap-1.5 rounded-md border border-slate-600 px-3 py-1.5 text-xs font-medium text-slate-100 transition hover:border-[#2EA3A7] hover:bg-[#1e3554]"
      >
        <LogOut className="h-3.5 w-3.5" />
        Cerrar sesión
      </button>
    </div>
  );
}
