import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BrandLogoMark } from "@/features/navigation/brand-mark";

export interface LegalSection {
  readonly title: string;
  readonly paragraphs: readonly string[];
}

interface LegalPageLayoutProps {
  title: string;
  subtitle: string;
  updatedAt: string;
  sections: readonly LegalSection[];
  alternateHref: "/privacidad" | "/terminos";
  alternateLabel: string;
}

export function LegalPageLayout({
  title,
  subtitle,
  updatedAt,
  sections,
  alternateHref,
  alternateLabel,
}: LegalPageLayoutProps) {
  return (
    <div className="min-h-screen bg-[#FAFAF9] text-[#1C1917]">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <BrandLogoMark surface="light" size="md" />
            <span className="text-base text-[#1C1917]">Constructorio</span>
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:border-[#C2410C] hover:text-[#C2410C]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Ir a iniciar sesión
          </Link>
        </div>
      </header>

      <article className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <div className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs sm:p-10">
          <p className="text-xs font-medium uppercase tracking-wide text-[#C2410C]">
            Documentación Legal
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#1C1917] sm:text-3xl">
            {title}
          </h1>
          <p className="mt-2 text-sm text-stone-600">{subtitle}</p>
          <p className="mt-3 text-xs text-stone-400">Última actualización: {updatedAt}</p>

          <div className="mt-8 space-y-6 border-t border-stone-100 pt-6">
            {sections.map((section) => (
              <section key={section.title} className="space-y-2">
                <h2 className="text-base font-semibold text-[#1C1917]">{section.title}</h2>
                {section.paragraphs.map((text) => (
                  <p key={text} className="text-sm leading-relaxed text-stone-600">
                    {text}
                  </p>
                ))}
              </section>
            ))}
          </div>

          <footer className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-stone-100 pt-6 text-xs text-stone-500">
            <span>Constructorio · Gestión Técnica de Obras</span>
            <Link href={alternateHref} className="font-medium text-[#C2410C] hover:underline">
              Ver {alternateLabel}
            </Link>
          </footer>
        </div>
      </article>
    </div>
  );
}
