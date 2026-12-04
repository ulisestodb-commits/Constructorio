"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Building2, LogOut } from "lucide-react";
import { useAuth } from "@/features/auth/auth-context";

export function AppNavbar() {
  const { user, signOut } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  if (pathname === "/login") return null;

  async function handleLogout() {
    await signOut();
    router.replace("/login");
  }

  return (
    <header className="border-b border-slate-800 bg-[#16273E] text-white shadow-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/projects" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#218C90]">
              <Building2 className="h-4 w-4 text-white" />
            </span>
            <span className="text-base">Constructorio</span>
          </Link>
          {user ? (
            <Link href="/projects" className="text-sm font-medium text-slate-200 hover:text-[#2EA3A7]">
              Mis Obras
            </Link>
          ) : null}
        </div>
        {user ? <NavbarUserActions email={user.email ?? ""} onLogout={handleLogout} /> : null}
      </div>
    </header>
  );
}

function NavbarUserActions({ email, onLogout }: { email: string; onLogout: () => void }) {
  return (
    <div className="flex items-center gap-4">
      <span className="hidden text-xs text-slate-300 sm:inline">{email}</span>
      <button
        type="button"
        onClick={onLogout}
        className="inline-flex items-center gap-1.5 rounded-md border border-slate-600 px-3 py-1.5 text-xs font-medium text-slate-100 transition hover:border-[#2EA3A7] hover:bg-[#1e3554]"
      >
        <LogOut className="h-3.5 w-3.5" />
        Cerrar sesión
      </button>
    </div>
  );
}
