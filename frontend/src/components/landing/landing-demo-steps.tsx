"use client";

import Image from "next/image";
import { Calendar, CheckCircle2, FileText, Sparkles } from "lucide-react";
import {
  DEMO_CATEGORIES,
  DEMO_PROJECT,
  LANDING_DEMO_IMAGE,
  type DemoMetrics,
} from "@/components/landing/landing-data";

export function DemoStepPhoto({
  analyzing,
  onAnalyze,
}: {
  analyzing: boolean;
  onAnalyze: () => void;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-[1.2fr_1fr] md:items-center">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#2E2C29] bg-[#1A1918]">
        <Image
          src={LANDING_DEMO_IMAGE}
          alt={`Foto de ejemplo de ${DEMO_PROJECT.name}`}
          fill
          sizes="(max-width: 768px) 100vw, 480px"
          className="object-cover"
          priority
        />
        <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-md bg-[#1A1918]/85 px-2.5 py-1 text-xs font-medium text-[#F7F5F2] backdrop-blur-xs">
          <Calendar className="h-3.5 w-3.5 text-[#C84311]" />
          {DEMO_PROJECT.entryDate}
        </span>
      </div>

      <div className="space-y-4">
        <div>
          <p className="text-xs font-medium text-[#A39E98]">{DEMO_PROJECT.name}</p>
          <h3 className="mt-1 text-base font-bold text-[#F7F5F2] sm:text-lg">
            Subís 1 foto desde la obra
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-[#A39E98]">
            Constructorio la comprime en tu celular y prepara el borrador del parte técnico
            identificando etapa y avances visibles.
          </p>
        </div>
        <button
          type="button"
          onClick={onAnalyze}
          disabled={analyzing}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#C84311] px-5 py-3 text-sm font-semibold text-[#F7F5F2] transition hover:bg-[#A6350C] disabled:opacity-75"
        >
          <Sparkles className={`h-4 w-4 ${analyzing ? "animate-spin" : ""}`} />
          <span>{analyzing ? "Analizando foto..." : "Analizar foto con IA"}</span>
        </button>
      </div>
    </div>
  );
}

export function DemoStepAdjust(props: {
  progressMap: Record<string, number>;
  draftText: string;
  metrics: DemoMetrics;
  onChangeProgress: (categoryId: string, value: number) => void;
  onChangeDraft: (text: string) => void;
  onNext: () => void;
}) {
  return (
    <div className="space-y-5">
      <div>
        <label
          htmlFor="landing-demo-draft"
          className="mb-1.5 block text-xs font-semibold text-[#F7F5F2]"
        >
          Borrador técnico generado (editable)
        </label>
        <textarea
          id="landing-demo-draft"
          rows={3}
          value={props.draftText}
          onChange={(e) => props.onChangeDraft(e.target.value)}
          className="w-full rounded-xl border border-[#2E2C29] bg-[#1A1918] p-3 text-sm leading-relaxed text-[#F7F5F2] outline-none focus:border-[#C84311]"
        />
      </div>

      <div className="space-y-3 rounded-xl border border-[#2E2C29] bg-[#1A1918] p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#F7F5F2]">Ajustá el avance por rubro</span>
          <span className="rounded-md bg-[#23211F] px-2 py-0.5 font-medium text-[#C84311]">
            {props.metrics.statusLabel}
          </span>
        </div>
        {DEMO_CATEGORIES.map((item) => {
          const val = props.progressMap[item.id] ?? 0;
          return (
            <div key={item.id} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor={`slider-${item.id}`} className="text-[#A39E98]">
                  {item.label}
                </label>
                <span className="font-semibold text-[#F7F5F2]">{val}%</span>
              </div>
              <input
                id={`slider-${item.id}`}
                type="range"
                min={0}
                max={100}
                step={5}
                value={val}
                onChange={(e) => props.onChangeProgress(item.id, Number(e.target.value))}
                className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#2E2C29] accent-[#C84311]"
              />
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={props.onNext}
        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#C84311] px-5 py-3 text-sm font-semibold text-[#F7F5F2] transition hover:bg-[#A6350C]"
      >
        <span>Ver resumen para PDF ({props.metrics.globalPercent}%)</span>
      </button>
    </div>
  );
}

export function DemoStepSummary({
  metrics,
  draftText,
  onBack,
  onOpenPdfPreview,
}: {
  metrics: DemoMetrics;
  draftText: string;
  onBack: () => void;
  onOpenPdfPreview: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#2E2C29] bg-[#1A1918] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#C84311]" />
            <h3 className="text-sm font-bold text-[#F7F5F2] sm:text-base">
              Historia Clínica de Obra lista
            </h3>
          </div>
          <span className="rounded-full bg-[#C84311]/20 px-2.5 py-1 text-xs font-semibold text-[#F7F5F2]">
            {metrics.globalPercent}% · {metrics.statusLabel}
          </span>
        </div>
        <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-[#2E2C29]">
          <div
            className="h-full rounded-full bg-[#C84311] transition-all duration-300"
            style={{ width: `${metrics.globalPercent}%` }}
          />
        </div>
        <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[#A39E98]">
          {draftText}
        </p>
      </div>

      <div className="flex flex-col gap-2.5 sm:flex-row">
        <button
          type="button"
          onClick={onOpenPdfPreview}
          className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#C84311] px-5 py-3 text-sm font-semibold text-[#F7F5F2] transition hover:bg-[#A6350C]"
        >
          <FileText className="h-4 w-4" />
          <span>Abrir vista previa del PDF</span>
        </button>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-[#2E2C29] bg-[#1A1918] px-5 py-3 text-sm font-medium text-[#A39E98] transition hover:text-[#F7F5F2]"
        >
          Editar valores
        </button>
      </div>
    </div>
  );
}
