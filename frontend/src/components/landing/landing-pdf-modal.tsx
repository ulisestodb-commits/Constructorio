"use client";

import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, X } from "lucide-react";
import {
  DEMO_PROJECT,
  LANDING_DEMO_IMAGE,
  type DemoMetrics,
} from "@/components/landing/landing-data";

interface LandingPdfModalProps {
  open: boolean;
  metrics: DemoMetrics;
  draftText: string;
  onClose: () => void;
}

export function LandingPdfModal({
  open,
  metrics,
  draftText,
  onClose,
}: LandingPdfModalProps) {
  useEffect(() => {
    if (!open) return;
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ejemplo de PDF Historia Clínica de Obra"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <button
        type="button"
        aria-label="Cerrar vista previa"
        onClick={onClose}
        className="fixed inset-0 cursor-default"
      />
      <div className="relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[#2E2C29] bg-[#23211F] shadow-2xl sm:rounded-2xl">
        <ModalHeader onClose={onClose} />
        <div className="overflow-y-auto p-4 sm:p-6">
          <PdfSheet metrics={metrics} draftText={draftText} />
        </div>
        <div className="border-t border-[#2E2C29] bg-[#1A1918] p-4">
          <Link
            href="/login?mode=signup"
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#C84311] px-5 py-3 text-sm font-semibold text-[#F7F5F2] transition hover:bg-[#A6350C]"
          >
            <span>Crear mi primera obra gratis</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}

function ModalHeader({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex items-center justify-between border-b border-[#2E2C29] bg-[#1A1918] px-4 py-3 sm:px-6">
      <div>
        <p className="text-xs font-semibold text-[#C84311]">Vista previa del informe</p>
        <h2 className="text-sm font-bold text-[#F7F5F2] sm:text-base">
          PDF Historia Clínica de Obra
        </h2>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar modal"
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#2E2C29] text-[#A39E98] transition hover:text-[#F7F5F2]"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function PdfSheet({
  metrics,
  draftText,
}: {
  metrics: DemoMetrics;
  draftText: string;
}) {
  return (
    <article className="space-y-4 rounded-xl border border-stone-300 bg-[#FAF9F7] p-4 text-[#1A1918] shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-300 pb-4">
        <div>
          <p className="text-[11px] font-bold tracking-wider text-[#C84311] uppercase">
            Constructorio · Historia Clínica
          </p>
          <h3 className="mt-0.5 text-lg font-bold text-[#1A1918]">{DEMO_PROJECT.name}</h3>
          <p className="text-xs text-stone-600">{DEMO_PROJECT.location}</p>
        </div>
        <div className="text-left sm:text-right">
          <p className="text-2xl font-bold text-[#C84311]">{metrics.globalPercent}%</p>
          <p className="text-[11px] font-medium text-stone-600">Avance global</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <MetricBox label="Superficie" value={DEMO_PROJECT.surfaceLabel} />
        <MetricBox label="Plazo" value={DEMO_PROJECT.durationLabel} />
        <MetricBox label="Estado" value={metrics.statusLabel} />
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <MilestoneBlock title="Obra Gris (60%)" percent={metrics.greyWorkPercent} />
        <MilestoneBlock title="Terminaciones (40%)" percent={metrics.finishesPercent} />
      </div>

      <div className="rounded-lg border border-stone-200 bg-white p-3 sm:p-4">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-bold text-[#1A1918]">
            Libro de Obra · {DEMO_PROJECT.entryNumber}
          </span>
          <span className="text-stone-500">{DEMO_PROJECT.entryDate}</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-[160px_1fr] sm:items-start">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-md bg-stone-200">
            <Image
              src={LANDING_DEMO_IMAGE}
              alt={`Registro fotográfico de ${DEMO_PROJECT.name}`}
              fill
              sizes="200px"
              className="object-cover"
            />
          </div>
          <p className="text-xs leading-relaxed text-stone-700">{draftText}</p>
        </div>
      </div>
    </article>
  );
}

function MetricBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-stone-200 bg-white px-2 py-2.5">
      <p className="text-[10px] font-medium text-stone-500 uppercase">{label}</p>
      <p className="mt-0.5 text-xs font-bold text-[#1A1918] sm:text-sm">{value}</p>
    </div>
  );
}

function MilestoneBlock({ title, percent }: { title: string; percent: number }) {
  return (
    <div className="rounded-lg border border-stone-200 bg-white p-3">
      <div className="flex items-center justify-between text-xs font-semibold">
        <span>{title}</span>
        <span className="text-[#C84311]">{percent}%</span>
      </div>
      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-stone-200">
        <div
          className="h-full rounded-full bg-[#C84311]"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
