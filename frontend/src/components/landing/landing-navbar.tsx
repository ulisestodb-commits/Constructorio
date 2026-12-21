import Link from "next/link";
import { BrandLogoMark } from "@/features/navigation/brand-mark";

export function LandingNavbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-[#2E2C29]/90 bg-[#1A1918]/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 px-4 sm:px-6">
        <Link
          href="/"
          className="flex min-w-0 items-center gap-2 font-semibold tracking-tight text-[#F7F5F2]"
        >
          <BrandLogoMark surface="dark" size="sm" />
          <span className="truncate text-sm sm:text-base">Constructorio</span>
        </Link>

        <nav aria-label="Acciones principales" className="flex shrink-0 items-center gap-2 sm:gap-3">
          <Link
            href="/login"
            className="rounded-lg px-2.5 py-2 text-xs font-medium text-[#A39E98] transition hover:text-[#F7F5F2] sm:px-3 sm:text-sm"
          >
            Ingresar
          </Link>
          <Link
            href="/login?mode=signup"
            className="inline-flex items-center justify-center rounded-lg bg-[#C84311] px-3 py-2 text-xs font-semibold whitespace-nowrap text-[#F7F5F2] shadow-xs transition hover:bg-[#A6350C] sm:px-4 sm:text-sm"
          >
            30 días gratis
          </Link>
        </nav>
      </div>
    </header>
  );
}
