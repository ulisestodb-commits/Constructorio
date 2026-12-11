"use client";

import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import Image from "next/image";
import { Camera, FileText, Loader2, Sparkles, X } from "lucide-react";
import { createManualAudit, uploadAudit } from "@/features/audits/audits-api";
import {
  buildMilestoneProgressMap,
  extractChangedMilestoneUpdates,
  OtherMilestonesEditor,
  selectOtherScheduleMilestones,
} from "@/features/audits/other-milestones-editor";
import { compressImageToWebp } from "@/lib/image-compressor";
import type { AuditItem, MilestoneItem } from "@/lib/types";

interface AuditUploadCardProps {
  projectId: string;
  milestones: MilestoneItem[];
  onUploaded: (audit: AuditItem) => void;
}

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function useAuditUploadState(
  projectId: string, otherMilestones: MilestoneItem[], onUploaded: (audit: AuditItem) => void
) {
  const [webpFile, setWebpFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [auditDate, setAuditDate] = useState(getTodayIsoDate);
  const [manualSummary, setManualSummary] = useState("");
  const [otherOverrides, setOtherOverrides] = useState<Record<string, number>>({});
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const otherValues = useMemo(
    () => ({ ...buildMilestoneProgressMap(otherMilestones), ...otherOverrides }),
    [otherMilestones, otherOverrides]
  );

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const raw = event.target.files?.[0];
    if (!raw) return;
    setError(null); setCompressing(true);
    try {
      const compressed = await compressImageToWebp(raw);
      setWebpFile(compressed);
      setPreviewUrl(URL.createObjectURL(compressed));
    } catch (err) { setError(err instanceof Error ? err.message : "No se pudo procesar la foto."); }
    finally { setCompressing(false); }
  }

  async function handleSubmit() {
    setError(null); setSubmitting(true);
    try {
      const changed = extractChangedMilestoneUpdates(otherMilestones, otherValues);
      const created = webpFile
        ? await uploadAudit(projectId, webpFile, auditDate)
        : await createManualAudit(projectId, {
          auditDate, aiSummary: manualSummary.trim(),
          milestoneProgressUpdates: Object.keys(changed).length ? changed : undefined,
        });
      onUploaded(created);
      setWebpFile(null); setPreviewUrl(null); setManualSummary(""); setOtherOverrides({});
    } catch (err) { setError(err instanceof Error ? err.message : "No se pudo guardar el registro."); }
    finally { setSubmitting(false); }
  }

  return {
    webpFile, previewUrl, auditDate, setAuditDate, manualSummary, setManualSummary,
    otherValues, setOtherValue: (id: string, val: number) => setOtherOverrides((p) => ({ ...p, [id]: val })),
    compressing, submitting, error, handleFileChange,
    clearPhoto: () => { setWebpFile(null); setPreviewUrl(null); }, handleSubmit,
  };
}

export function AuditUploadCard({ projectId, milestones, onUploaded }: AuditUploadCardProps) {
  const otherMilestones = useMemo(() => selectOtherScheduleMilestones(milestones), [milestones]);
  const state = useAuditUploadState(projectId, otherMilestones, onUploaded);

  return (
    <div className="rounded-xl border border-[#E7E5E4] bg-white p-5 shadow-xs">
      <div className="mb-4">
        <h2 className="text-base font-semibold text-[#1C1917]">Nueva Auditoría / Parte de Obra</h2>
        <p className="text-xs text-stone-500">
          Subí una foto para analizar avance con IA o registrá un parte manual sin fotografía.
        </p>
      </div>
      <UploadBody
        previewUrl={state.previewUrl} webpFile={state.webpFile} auditDate={state.auditDate}
        manualSummary={state.manualSummary} otherMilestones={otherMilestones}
        otherValues={state.otherValues} compressing={state.compressing}
        submitting={state.submitting} error={state.error}
        onDateChange={state.setAuditDate} onSummaryChange={state.setManualSummary}
        onOtherChange={state.setOtherValue} onFileChange={state.handleFileChange}
        onClearPhoto={state.clearPhoto} onSubmit={state.handleSubmit}
      />
    </div>
  );
}

interface UploadBodyProps {
  previewUrl: string | null; webpFile: File | null; auditDate: string; manualSummary: string;
  otherMilestones: MilestoneItem[]; otherValues: Record<string, number>;
  compressing: boolean; submitting: boolean; error: string | null;
  onDateChange: (value: string) => void; onSummaryChange: (value: string) => void;
  onOtherChange: (id: string, val: number) => void;
  onFileChange: (e: ChangeEvent<HTMLInputElement>) => Promise<void>;
  onClearPhoto: () => void; onSubmit: () => Promise<void>;
}

function UploadBody(p: UploadBodyProps) {
  const sizeKb = p.webpFile ? Math.max(1, Math.round(p.webpFile.size / 1024)) : 0;
  const canSubmit = p.webpFile ? !p.compressing && !p.submitting : Boolean(p.manualSummary.trim()) && !p.submitting;
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#C2410C] bg-[#FFF7ED] px-4 py-3 text-xs font-medium text-[#1C1917] transition hover:bg-orange-100/70">
          <Camera className="h-4 w-4 text-[#C2410C]" />
          {p.compressing ? "Comprimiendo imagen..." : p.webpFile ? "Cambiar foto" : "Seleccionar o sacar foto (opcional)"}
          <input type="file" accept="image/*" onChange={(e) => void p.onFileChange(e)} className="hidden" />
        </label>
        <div>
          <label className="mb-1 block text-xs font-medium text-stone-600">Fecha del parte</label>
          <input type="date" required value={p.auditDate} onChange={(e) => p.onDateChange(e.target.value)}
            className="rounded-lg border border-stone-300 px-3 py-2 text-xs outline-none focus:border-[#C2410C]" />
        </div>
        {p.webpFile ? (
          <div className="flex items-center gap-2 text-xs text-stone-600">
            <span><strong className="text-[#1C1917]">{p.webpFile.name}</strong> ({sizeKb} KB)</span>
            <button type="button" onClick={p.onClearPhoto}
              className="inline-flex items-center gap-1 rounded border border-stone-200 px-2 py-1 text-[11px] text-stone-500 hover:bg-stone-50">
              <X className="h-3 w-3" /> Quitar foto
            </button>
          </div>
        ) : null}
      </div>
      {p.previewUrl ? (
        <div className="relative h-56 w-full overflow-hidden rounded-xl border border-[#E7E5E4] bg-stone-100 sm:max-w-md">
          <Image src={p.previewUrl} alt="Previsualización de obra" fill unoptimized className="object-cover" />
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-stone-600">
              Parte técnico manual sin foto (Libro de Obra)
            </label>
            <textarea rows={3} disabled={p.submitting} value={p.manualSummary}
              onChange={(e) => p.onSummaryChange(e.target.value)}
              placeholder="Ej.: Se realizan cañerías de entrada de agua. Prueba hidráulica pendiente."
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs leading-relaxed outline-none focus:border-[#C2410C]" />
          </div>
          <OtherMilestonesEditor
            milestones={p.otherMilestones} values={p.otherValues}
            disabled={p.submitting} onChange={p.onOtherChange}
          />
        </div>
      )}
      {p.error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{p.error}</p> : null}
      <button type="button" disabled={!canSubmit} onClick={() => void p.onSubmit()}
        className="inline-flex items-center gap-2 rounded-xl bg-[#C2410C] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#9A3412] disabled:opacity-50">
        {p.submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : p.webpFile ? <Sparkles className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
        {p.submitting
          ? (p.webpFile ? "Analizando obra con IA..." : "Guardando parte manual...")
          : (p.webpFile ? "Analizar avance con IA" : "Guardar parte manual")}
      </button>
    </div>
  );
}
