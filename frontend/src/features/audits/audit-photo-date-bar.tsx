"use client";

import type { ChangeEvent } from "react";
import Image from "next/image";
import { AlertCircle, AlertTriangle, Camera, Loader2, Sparkles, X } from "lucide-react";

interface AuditPhotoDateBarProps {
  photoFile: File | null;
  previewUrl: string | null;
  auditDate: string;
  compressing: boolean;
  analyzing: boolean;
  submitting: boolean;
  aiDraftApplied: boolean;
  aiRateLimitAlert: string | null;
  photoError: string | null;
  onDateChange: (val: string) => void;
  onFileChange: (e: ChangeEvent<HTMLInputElement>) => Promise<void>;
  onClearPhoto: () => void;
  onAnalyze: () => void;
}

export function AuditPhotoDateBar(p: AuditPhotoDateBarProps) {
  const busy = p.compressing || p.analyzing || p.submitting;
  const sizeKb = p.photoFile ? Math.max(1, Math.round(p.photoFile.size / 1024)) : 0;
  const buttonLabel = p.compressing
    ? "Comprimiendo imagen..."
    : p.photoFile
      ? "Cambiar foto"
      : "Seleccionar o sacar foto (opcional)";

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label
          className={`relative inline-flex min-h-[44px] w-full touch-manipulation items-center justify-center gap-2 overflow-hidden rounded-xl border border-dashed border-[#C2410C] bg-[#FFF7ED] px-4 py-3 text-xs font-medium text-[#1C1917] transition sm:w-auto ${
            busy ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-orange-100/70"
          }`}
        >
          {p.compressing ? (
            <Loader2 className="pointer-events-none h-4 w-4 shrink-0 animate-spin text-[#C2410C]" />
          ) : (
            <Camera className="pointer-events-none h-4 w-4 shrink-0 text-[#C2410C]" />
          )}
          <span className="pointer-events-none">{buttonLabel}</span>
          <input
            type="file"
            accept="image/*"
            disabled={busy}
            aria-label="Seleccionar o sacar foto"
            onChange={(e) => void p.onFileChange(e)}
            className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          />
        </label>
        <div>
          <label className="mb-1 block text-xs font-medium text-stone-600">Fecha del parte</label>
          <input
            type="date"
            required
            disabled={busy}
            value={p.auditDate}
            onChange={(e) => p.onDateChange(e.target.value)}
            className="rounded-lg border border-stone-300 px-3 py-2 text-xs outline-none focus:border-[#C2410C] disabled:opacity-60"
          />
        </div>
        {p.photoFile ? (
          <PhotoActionButtons
            analyzing={p.analyzing}
            busy={busy}
            sizeKb={sizeKb}
            onAnalyze={p.onAnalyze}
            onClearPhoto={p.onClearPhoto}
          />
        ) : null}
      </div>
      <PhotoStatusAlerts photoError={p.photoError} aiRateLimitAlert={p.aiRateLimitAlert} />
      {p.previewUrl ? (
        <PhotoPreview previewUrl={p.previewUrl} aiDraftApplied={p.aiDraftApplied} />
      ) : null}
    </div>
  );
}

function PhotoActionButtons({
  analyzing, busy, sizeKb, onAnalyze, onClearPhoto,
}: {
  analyzing: boolean; busy: boolean; sizeKb: number; onAnalyze: () => void; onClearPhoto: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={onAnalyze}
        className="inline-flex min-h-[40px] touch-manipulation items-center gap-1.5 rounded-xl border border-[#C2410C] bg-[#FFF7ED] px-3.5 py-2 text-xs font-semibold text-[#C2410C] transition hover:bg-orange-100/70 disabled:opacity-50"
      >
        {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
        {analyzing ? "Analizando..." : "Analizar foto con IA"}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={onClearPhoto}
        className="inline-flex min-h-[40px] touch-manipulation items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-2 text-[11px] text-stone-500 hover:bg-stone-50 disabled:opacity-50"
      >
        <X className="h-3 w-3" /> Quitar ({sizeKb} KB)
      </button>
    </div>
  );
}

function PhotoStatusAlerts({
  photoError, aiRateLimitAlert,
}: { photoError: string | null; aiRateLimitAlert: string | null }) {
  return (
    <>
      {photoError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{photoError}</span>
        </div>
      ) : null}
      {aiRateLimitAlert ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>{aiRateLimitAlert}</span>
        </div>
      ) : null}
    </>
  );
}

function PhotoPreview({ previewUrl, aiDraftApplied }: { previewUrl: string; aiDraftApplied: boolean }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <div className="relative h-48 w-full overflow-hidden rounded-xl border border-[#E7E5E4] bg-stone-100 sm:max-w-sm">
        <Image src={previewUrl} alt="Previsualización de obra" fill unoptimized className="object-cover" />
      </div>
      {aiDraftApplied ? (
        <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-[#FFF7ED] px-2.5 py-1 text-[11px] font-medium text-[#C2410C]">
          <Sparkles className="h-3 w-3" /> Borrador IA cargado · podés editar todo antes de guardar
        </span>
      ) : null}
    </div>
  );
}
