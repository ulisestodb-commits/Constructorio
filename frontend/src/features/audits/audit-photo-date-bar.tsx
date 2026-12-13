"use client";

import type { ChangeEvent } from "react";
import Image from "next/image";
import { AlertTriangle, Camera, Loader2, Sparkles, X } from "lucide-react";

interface AuditPhotoDateBarProps {
  webpFile: File | null;
  previewUrl: string | null;
  auditDate: string;
  compressing: boolean;
  analyzing: boolean;
  submitting: boolean;
  aiDraftApplied: boolean;
  aiRateLimitAlert: string | null;
  onDateChange: (val: string) => void;
  onFileChange: (e: ChangeEvent<HTMLInputElement>) => Promise<void>;
  onClearPhoto: () => void;
  onAnalyze: () => void;
}

export function AuditPhotoDateBar(p: AuditPhotoDateBarProps) {
  const sizeKb = p.webpFile ? Math.max(1, Math.round(p.webpFile.size / 1024)) : 0;
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#C2410C] bg-[#FFF7ED] px-4 py-3 text-xs font-medium text-[#1C1917] transition hover:bg-orange-100/70">
          <Camera className="h-4 w-4 text-[#C2410C]" />
          {p.compressing ? "Comprimiendo imagen..." : p.webpFile ? "Cambiar foto" : "Seleccionar o sacar foto (opcional)"}
          <input type="file" accept="image/*" onChange={(e) => void p.onFileChange(e)} className="hidden" />
        </label>
        <div>
          <label className="mb-1 block text-xs font-medium text-stone-600">Fecha del parte</label>
          <input
            type="date" required value={p.auditDate} onChange={(e) => p.onDateChange(e.target.value)}
            className="rounded-lg border border-stone-300 px-3 py-2 text-xs outline-none focus:border-[#C2410C]"
          />
        </div>
        {p.webpFile ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button" disabled={p.analyzing || p.submitting || p.compressing} onClick={p.onAnalyze}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C2410C] bg-[#FFF7ED] px-3.5 py-2 text-xs font-semibold text-[#C2410C] transition hover:bg-orange-100/70 disabled:opacity-50"
            >
              {p.analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {p.analyzing ? "Analizando..." : "Analizar foto con IA"}
            </button>
            <button
              type="button" onClick={p.onClearPhoto}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-2 text-[11px] text-stone-500 hover:bg-stone-50"
            >
              <X className="h-3 w-3" /> Quitar ({sizeKb} KB)
            </button>
          </div>
        ) : null}
      </div>
      {p.aiRateLimitAlert ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>{p.aiRateLimitAlert}</span>
        </div>
      ) : null}
      {p.previewUrl ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="relative h-48 w-full overflow-hidden rounded-xl border border-[#E7E5E4] bg-stone-100 sm:max-w-sm">
            <Image src={p.previewUrl} alt="Previsualización de obra" fill unoptimized className="object-cover" />
          </div>
          {p.aiDraftApplied ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-[#FFF7ED] px-2.5 py-1 text-[11px] font-medium text-[#C2410C]">
              <Sparkles className="h-3 w-3" /> Borrador IA cargado · podés editar todo antes de guardar
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
