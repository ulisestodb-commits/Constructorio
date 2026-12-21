"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarRange,
  ChevronDown,
  LayoutGrid,
  Package,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { FAQ_ITEMS, VALUE_CARDS } from "@/components/landing/landing-data";
import {
  LandingFaqWhatsAppHint,
  LandingSocialButtons,
} from "@/components/ui/social-links";

const CARD_ICONS: Readonly<Record<string, typeof LayoutGrid>> = {
  board: LayoutGrid,
  "ai-reports": Sparkles,
  schedule: CalendarRange,
  presets: Package,
};

export function LandingValueGrid() {
  return (
    <section className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-6 text-center">
        <h2 className="text-2xl font-bold tracking-tight text-[#F7F5F2] sm:text-3xl">
          Todo tu estudio en orden
        </h2>
        <p className="mt-2 text-sm text-[#A39E98]">
          Menos tiempo armando mensajes y planillas. Más control real en cada visita.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        {VALUE_CARDS.map((card) => {
          const Icon = CARD_ICONS[card.id] ?? LayoutGrid;
          return (
            <div
              key={card.id}
              className="rounded-2xl border border-[#2E2C29] bg-[#23211F] p-5"
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#C84311]/15 text-[#C84311]">
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="mt-3.5 text-base font-bold text-[#F7F5F2]">{card.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#A39E98]">
                {card.description}
              </p>
            </div>
          );
        })}
      </div>
      <LandingFaqWhatsAppHint />
    </section>
  );
}

export function LandingTrialBanner() {
  return (
    <section className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
      <div className="rounded-2xl border border-[#C84311]/40 bg-[#23211F] p-6 text-center sm:p-8">
        <span className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#C84311]/15 text-[#C84311]">
          <ShieldCheck className="h-5 w-5" />
        </span>
        <h2 className="mt-3 text-xl font-bold text-[#F7F5F2] sm:text-2xl">
          30 días gratis en una obra real
        </h2>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-[#A39E98]">
          Sin cargar tarjeta y sin contratos. Pensado para arquitectos, maestros mayores de
          obras e ingenieros que dirigen obra todos los días.
        </p>
      </div>
    </section>
  );
}

export function LandingFaq() {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0]?.id ?? null);

  return (
    <section className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <h2 className="mb-6 text-center text-2xl font-bold tracking-tight text-[#F7F5F2]">
        Preguntas frecuentes
      </h2>
      <div className="space-y-2.5">
        {FAQ_ITEMS.map((item) => {
          const isOpen = openId === item.id;
          return (
            <div
              key={item.id}
              className="overflow-hidden rounded-xl border border-[#2E2C29] bg-[#23211F]"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenId(isOpen ? null : item.id)}
                className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left text-sm font-semibold text-[#F7F5F2]"
              >
                <span>{item.question}</span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[#A39E98] transition-transform ${
                    isOpen ? "rotate-180 text-[#C84311]" : ""
                  }`}
                />
              </button>
              {isOpen ? (
                <p className="border-t border-[#2E2C29] px-4 py-3.5 text-sm leading-relaxed text-[#A39E98]">
                  {item.answer}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
      <LandingFaqWhatsAppHint />
    </section>
  );
}

export function LandingFinalCtaFooter() {
  return (
    <footer className="border-t border-[#2E2C29] bg-[#1A1918]">
      <div className="mx-auto max-w-4xl px-4 py-12 text-center sm:px-6 sm:py-16">
        <h2 className="text-2xl font-bold tracking-tight text-[#F7F5F2] sm:text-3xl">
          Profesionalizá cada parte de obra desde hoy
        </h2>
        <p className="mx-auto mt-2.5 max-w-lg text-sm text-[#A39E98]">
          Creá tu cuenta gratis y emití tu primera Historia Clínica en minutos.
        </p>
        <div className="mt-6">
          <Link
            href="/login?mode=signup"
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#C84311] px-6 py-3.5 text-sm font-semibold text-[#F7F5F2] transition hover:bg-[#A6350C] sm:text-base"
          >
            <span>Empezar 30 días gratis</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-[#2E2C29] pt-6 text-xs text-[#A39E98] sm:flex-row">
          <LandingSocialButtons />
          <div className="flex items-center gap-4">
            <Link href="/privacidad" className="transition hover:text-[#F7F5F2]">
              Privacidad
            </Link>
            <Link href="/terminos" className="transition hover:text-[#F7F5F2]">
              Términos
            </Link>
            <Link href="/login" className="transition hover:text-[#F7F5F2]">
              Ingresar
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
