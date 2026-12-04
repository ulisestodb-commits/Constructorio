"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { ChevronDown, ChevronUp, FileDown, ImageOff, Loader2 } from "lucide-react";
import { AuditMaterialsTable } from "@/features/audits/audit-materials-table";
import { downloadAuditPdf, getSignedAuditPhotoUrl } from "@/features/audits/audits-api";
import type { AuditItem } from "@/lib/types";

function formatDateTimeAr(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });
}

export function AuditCard({ audit, index }: { audit: AuditItem; index: number }) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [showMaterials, setShowMaterials] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getSignedAuditPhotoUrl(audit.image_url).then((url) => {
      if (active) setSignedUrl(url);
    });
    return () => { active = false; };
  }, [audit.image_url]);

  async function handleDownloadPdf() {
    setPdfError(null);
    setDownloading(true);
    try {
      await downloadAuditPdf(audit.project_id, audit.id, `informe-auditoria-${index + 1}.pdf`);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "No se pudo descargar el PDF.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <article className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="grid grid-cols-1 md:grid-cols-12">
        <AuditPhotoFrame url={signedUrl} label={`Auditoría #${index + 1}`} />
        <AuditCardContent
          audit={audit} index={index} showMaterials={showMaterials}
          downloading={downloading} pdfError={pdfError}
          onToggleMaterials={() => setShowMaterials((v) => !v)}
          onDownloadPdf={() => void handleDownloadPdf()}
        />
      </div>
    </article>
  );
}

function AuditPhotoFrame({ url, label }: { url: string | null; label: string }) {
  return (
    <div className="relative min-h-52 bg-slate-100 md:col-span-4">
      {url ? (
        <Image src={url} alt={label} fill unoptimized className="object-cover" />
      ) : (
        <div className="flex h-full min-h-52 flex-col items-center justify-center gap-1 text-xs text-slate-400">
          <ImageOff className="h-5 w-5" />
          <span>Foto privada</span>
        </div>
      )}
    </div>
  );
}

function AuditCardContent(p: {
  audit: AuditItem; index: number; showMaterials: boolean; downloading: boolean;
  pdfError: string | null; onToggleMaterials: () => void; onDownloadPdf: () => void;
}) {
  const pct = p.audit.progress_percentage ?? 0;
  return (
    <div className="flex flex-col justify-between gap-4 p-5 md:col-span-8">
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">
            Auditoría #{p.index + 1} · {formatDateTimeAr(p.audit.created_at)}
          </span>
          <span className="rounded-full bg-[#218C90] px-3 py-1 text-xs font-semibold text-white">
            Avance global: {pct}%
          </span>
        </div>
        <p className="whitespace-pre-line text-xs leading-relaxed text-[#16273E]">
          {p.audit.ai_observations ?? "Sin observaciones registradas."}
        </p>
      </div>
      {p.showMaterials ? <AuditMaterialsTable materials={p.audit.calculated_materials_json} /> : null}
      {p.pdfError ? <p className="text-xs text-red-600">{p.pdfError}</p> : null}
      <AuditCardActions
        showMaterials={p.showMaterials} downloading={p.downloading}
        onToggle={p.onToggleMaterials} onPdf={p.onDownloadPdf}
      />
    </div>
  );
}

function AuditCardActions({
  showMaterials, downloading, onToggle, onPdf,
}: {
  showMaterials: boolean; downloading: boolean; onToggle: () => void; onPdf: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
      <button
        type="button" onClick={onToggle}
        className="inline-flex items-center gap-1 text-xs font-medium text-[#218C90] hover:underline"
      >
        {showMaterials ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        {showMaterials ? "Ocultar materiales" : "Ver materiales justificados"}
      </button>
      <button
        type="button" disabled={downloading} onClick={onPdf}
        className="inline-flex items-center gap-1.5 rounded-lg bg-[#16273E] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#1f3656] disabled:opacity-60"
      >
        {downloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileDown className="h-3.5 w-3.5" />}
        Descargar Informe PDF
      </button>
    </div>
  );
}
