"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import Image from "next/image";
import { Camera, Loader2, Sparkles } from "lucide-react";
import { uploadAudit } from "@/features/audits/audits-api";
import { compressImageToWebp } from "@/lib/image-compressor";
import type { AuditItem } from "@/lib/types";

interface AuditUploadCardProps {
  projectId: string;
  onUploaded: (audit: AuditItem) => void;
}

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function useAuditUploadState(projectId: string, onUploaded: (audit: AuditItem) => void) {
  const [webpFile, setWebpFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [auditDate, setAuditDate] = useState(getTodayIsoDate);
  const [compressing, setCompressing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const raw = event.target.files?.[0];
    if (!raw) return;
    setError(null);
    setCompressing(true);
    try {
      const compressed = await compressImageToWebp(raw);
      setWebpFile(compressed);
      setPreviewUrl(URL.createObjectURL(compressed));
    } catch (err) { setError(err instanceof Error ? err.message : "No se pudo procesar la foto."); }
    finally { setCompressing(false); }
  }

  async function handleAnalyze() {
    if (!webpFile) return;
    setError(null);
    setUploading(true);
    try {
      onUploaded(await uploadAudit(projectId, webpFile, auditDate));
      setWebpFile(null);
      setPreviewUrl(null);
    } catch (err) { setError(err instanceof Error ? err.message : "No se pudo completar la auditoría."); }
    finally { setUploading(false); }
  }

  return {
    webpFile, previewUrl, auditDate, setAuditDate,
    compressing, uploading, error, handleFileChange, handleAnalyze,
  };
}

export function AuditUploadCard({ projectId, onUploaded }: AuditUploadCardProps) {
  const state = useAuditUploadState(projectId, onUploaded);
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <UploadHeader />
      <UploadBody
        previewUrl={state.previewUrl} webpFile={state.webpFile} auditDate={state.auditDate}
        compressing={state.compressing} uploading={state.uploading} error={state.error}
        onDateChange={state.setAuditDate}
        onFileChange={state.handleFileChange} onAnalyze={state.handleAnalyze}
      />
    </div>
  );
}

function UploadHeader() {
  return (
    <div className="mb-4">
      <h2 className="text-base font-semibold text-[#16273E]">Nueva Auditoría Fotográfica</h2>
      <p className="text-xs text-slate-500">
        La imagen se optimiza automáticamente a WebP antes de enviarse al motor de análisis.
      </p>
    </div>
  );
}

interface UploadBodyProps {
  previewUrl: string | null; webpFile: File | null; auditDate: string; compressing: boolean;
  uploading: boolean; error: string | null;
  onDateChange: (value: string) => void;
  onFileChange: (e: ChangeEvent<HTMLInputElement>) => Promise<void>;
  onAnalyze: () => Promise<void>;
}

function UploadBody(p: UploadBodyProps) {
  const sizeKb = p.webpFile ? Math.max(1, Math.round(p.webpFile.size / 1024)) : 0;
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#218C90] bg-[#F4F7F9] px-4 py-3 text-xs font-medium text-[#16273E] transition hover:bg-teal-50">
          <Camera className="h-4 w-4 text-[#218C90]" />
          {p.compressing ? "Comprimiendo imagen..." : "Seleccionar o sacar foto"}
          <input type="file" accept="image/*" onChange={(e) => void p.onFileChange(e)} className="hidden" />
        </label>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Fecha de la fotografía</label>
          <input type="date" required value={p.auditDate} onChange={(e) => p.onDateChange(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#218C90]" />
        </div>
        {p.webpFile ? (
          <span className="text-xs text-slate-600">
            Lista para subir: <strong className="text-[#16273E]">{p.webpFile.name}</strong> ({sizeKb} KB)
          </span>
        ) : null}
      </div>
      {p.previewUrl ? (
        <div className="relative h-56 w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-100 sm:max-w-md">
          <Image src={p.previewUrl} alt="Previsualización de obra" fill unoptimized className="object-cover" />
        </div>
      ) : null}
      {p.error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{p.error}</p> : null}
      <button
        type="button" disabled={!p.webpFile || p.compressing || p.uploading}
        onClick={() => void p.onAnalyze()}
        className="inline-flex items-center gap-2 rounded-lg bg-[#218C90] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#1b7477] disabled:opacity-50"
      >
        {p.uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
        {p.uploading ? "Analizando obra con IA..." : "Analizar avance con IA"}
      </button>
    </div>
  );
}
