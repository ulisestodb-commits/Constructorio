"use client";

import Link from "next/link";
import { ArrowRight, FileText } from "lucide-react";

interface LandingHeroProps {
  onOpenPdfPreview: () => void;
}

export function LandingHero({ onOpenPdfPreview }: LandingHeroProps) {
  return (
    <section className="mx-auto max-w-4xl px-4 pt-12 pb-10 text-center sm:px-6 sm:pt-20 sm:pb-14">
      <div className="mb-5 inline-flex max-w-full items-center gap-2 rounded-full border border-[#2E2C29] bg-[#23211F] px-3.5 py-1.5 text-xs font-medium text-[#F7F5F2]">
        <span className="h-2 w-2 shrink-0 rounded-full bg-[#C84311]" aria-hidden="true" />
        <span>30 días gratis · Sin tarjeta de crédito</span>
      </div>

      <h1 className="mx-auto max-w-3xl text-3xl leading-[1.15] font-bold tracking-tight text-[#F7F5F2] sm:text-5xl">
        Informes de obra en 2 minutos. Desde el celular.
      </h1>

      <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-[#A39E98] sm:text-lg">
        Dejá de mandar fotos sueltas por WhatsApp. Subí una foto real en obra, dejá que la IA
        redacte el parte técnico y descargá el PDF Historia Clínica listo para tu cliente.
      </p>

      <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
        <Link
          href="/login?mode=signup"
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#C84311] px-6 py-3.5 text-sm font-semibold text-[#F7F5F2] shadow-sm transition hover:bg-[#A6350C] sm:text-base"
        >
          <span>Empezar 30 días gratis</span>
          <ArrowRight className="h-4 w-4 shrink-0" />
        </Link>
        <button
          type="button"
          onClick={onOpenPdfPreview}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#2E2C29] bg-[#23211F] px-6 py-3.5 text-sm font-semibold text-[#F7F5F2] transition hover:border-[#A39E98] sm:text-base"
        >
          <FileText className="h-4 w-4 shrink-0 text-[#C84311]" />
          <span>Ver ejemplo de PDF</span>
        </button>
      </div>
    </section>
  );
}
