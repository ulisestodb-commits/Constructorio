"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { ChevronDown, ChevronUp, FileDown, FileText, ImageOff, Loader2, Pencil, Trash2 } from "lucide-react";
import { AuditEditForm, OBRA_GRIS_CATEGORIES } from "@/features/audits/audit-edit-form";
import { AuditMaterialsTable } from "@/features/audits/audit-materials-table";
import { deleteAudit, getSignedAuditPhotoUrl } from "@/features/audits/audits-api";
import { formatShortDateEs } from "@/features/projects/status-badges";
import { downloadProjectReportPdf } from "@/features/reports/report-api";
import type { AuditItem, MilestoneItem, ProjectType } from "@/lib/types";

interface AuditCardProps {
  audit: AuditItem; projectType: ProjectType; milestones: MilestoneItem[]; index: number;
  isNewReview?: boolean; onUpdated: (updated: AuditItem) => void;
  onReviewClosed: () => void; onDeleted: (id: string) => void;
}

function useAuditCardState(audit: AuditItem, index: number, onDeleted: (id: string) => void) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!audit.image_url) return;
    let active = true;
    void getSignedAuditPhotoUrl(audit.image_url).then((url) => { if (active) setSignedUrl(url); });
    return () => { active = false; };
  }, [audit.image_url]);

  async function onDownloadPdf(includeMaterials: boolean) {
    setActionError(null); setDownloading(true);
    try {
      await downloadProjectReportPdf({
        projectId: audit.project_id, includeMaterials, upToAuditId: audit.id,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "No se pudo generar el PDF.");
    } finally { setDownloading(false); }
  }

  async function onDelete() {
    if (!window.confirm(`¿Eliminar la Auditoría #${index + 1}? Esta acción no se puede deshacer.`)) return;
    setActionError(null); setDeleting(true);
    try { await deleteAudit(audit.project_id, audit.id); onDeleted(audit.id); }
    catch (err) { setActionError(err instanceof Error ? err.message : "No se pudo eliminar la auditoría."); }
    finally { setDeleting(false); }
  }

  return { signedUrl, downloading, deleting, actionError, onDownloadPdf, onDelete };
}

export function AuditCard({
  audit, projectType, milestones, index, isNewReview = false, onUpdated, onReviewClosed, onDeleted,
}: AuditCardProps) {
  const isRemodel = projectType === "remodelacion";
  const [editing, setEditing] = useState(isNewReview);
  const [showMaterials, setShowMaterials] = useState(false);
  const [includeMaterials, setIncludeMaterials] = useState(!isRemodel);
  const state = useAuditCardState(audit, index, onDeleted);
  const isEditMode = editing || isNewReview;
  const hasPhoto = Boolean(audit.image_url);

  return (
    <article className="overflow-hidden rounded-xl border border-[#E7E5E4] bg-white shadow-xs">
      <div className="grid grid-cols-1 md:grid-cols-12">
        {hasPhoto ? <AuditPhotoFrame url={state.signedUrl} label={`Auditoría #${index + 1}`} /> : null}
        {isEditMode ? (
          <AuditEditForm
            audit={audit} projectType={projectType} milestones={milestones} index={index}
            isNewReview={isNewReview} fullWidth={!hasPhoto}
            onSaved={(saved) => { setEditing(false); onUpdated(saved); }}
            onCancel={() => { setEditing(false); onReviewClosed(); }}
          />
        ) : (
          <AuditCardContent
            audit={audit} isRemodel={isRemodel} index={index} hasPhoto={hasPhoto}
            showMaterials={showMaterials} includeMaterials={includeMaterials}
            downloading={state.downloading} deleting={state.deleting} actionError={state.actionError}
            onToggleMaterials={() => setShowMaterials((v) => !v)}
            onToggleIncludeMaterials={setIncludeMaterials}
            onEdit={() => setEditing(true)}
            onDownloadPdf={() => void state.onDownloadPdf(includeMaterials)}
            onDelete={() => void state.onDelete()}
          />
        )}
      </div>
    </article>
  );
}

function AuditPhotoFrame({ url, label }: { url: string | null; label: string }) {
  return (
    <div className="relative min-h-56 bg-stone-100 md:col-span-4">
      {url ? <Image src={url} alt={label} fill unoptimized className="object-cover" /> : (
        <div className="flex h-full min-h-56 flex-col items-center justify-center gap-1 text-xs text-stone-400">
          <ImageOff className="h-5 w-5" /><span>Foto privada</span>
        </div>
      )}
    </div>
  );
}

function CategoryProgressStrip({ progress }: { progress?: Record<string, number> }) {
  if (!progress) return null;
  const active = OBRA_GRIS_CATEGORIES.filter(({ key }) => (progress[key] ?? 0) > 0);
  if (!active.length) return null;
  return (
    <p className="mt-3 text-[11px] leading-relaxed text-stone-600">
      {active.map(({ key, label }, idx) => (
        <span key={key}>{idx > 0 ? <span className="mx-1.5 text-stone-300">•</span> : null}{label}: <strong className="font-semibold text-[#1C1917]">{progress[key]}%</strong></span>
      ))}
    </p>
  );
}

function AuditCardContent(p: {
  audit: AuditItem; isRemodel: boolean; index: number; hasPhoto: boolean; showMaterials: boolean;
  includeMaterials: boolean; downloading: boolean; deleting: boolean; actionError: string | null;
  onToggleMaterials: () => void; onToggleIncludeMaterials: (v: boolean) => void;
  onEdit: () => void; onDownloadPdf: () => void; onDelete: () => void;
}) {
  const pct = p.audit.progress_percentage ?? 0;
  return (
    <div className={`flex flex-col justify-between gap-4 p-5 ${p.hasPhoto ? "md:col-span-8" : "md:col-span-12"}`}>
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#1C1917]">Auditoría #{p.index + 1}</span>
            <span className="text-xs text-stone-400">•</span>
            <span className="text-xs text-stone-500">{formatShortDateEs(p.audit.audit_date ?? p.audit.created_at)}</span>
            {!p.hasPhoto ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-[#FAFAF9] px-2.5 py-0.5 text-[11px] font-medium text-stone-600">
                <FileText className="h-3 w-3 text-[#C2410C]" /> Parte manual
              </span>
            ) : null}
          </div>
          {!p.isRemodel ? (
            <span className="rounded-full border border-orange-200 bg-[#FFF7ED] px-3 py-0.5 text-xs font-semibold text-[#C2410C]">
              Avance Obra Gris: {pct}%
            </span>
          ) : null}
        </div>
        <div className="rounded-lg border border-[#E7E5E4] bg-[#FAFAF9] p-3">
          <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-stone-400">Libro de Obra</p>
          <p className="whitespace-pre-line text-xs leading-relaxed text-[#1C1917]">
            {p.audit.ai_observations ?? "Sin observaciones registradas."}
          </p>
        </div>
        {!p.isRemodel ? <CategoryProgressStrip progress={p.audit.calculated_materials_json.category_progress} /> : null}
      </div>
      {p.showMaterials ? <AuditMaterialsTable materials={p.audit.calculated_materials_json} /> : null}
      {p.actionError ? <p className="text-xs text-red-600">{p.actionError}</p> : null}
      <AuditCardActions
        showMaterials={p.showMaterials} includeMaterials={p.includeMaterials}
        downloading={p.downloading} deleting={p.deleting}
        onToggle={p.onToggleMaterials} onToggleInclude={p.onToggleIncludeMaterials}
        onEdit={p.onEdit} onPdf={p.onDownloadPdf} onDelete={p.onDelete}
      />
    </div>
  );
}

function AuditCardActions(p: {
  showMaterials: boolean; includeMaterials: boolean; downloading: boolean; deleting: boolean;
  onToggle: () => void; onToggleInclude: (v: boolean) => void;
  onEdit: () => void; onPdf: () => void; onDelete: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3">
      <button type="button" onClick={p.onToggle}
        className="inline-flex items-center gap-1 text-xs font-medium text-[#C2410C] hover:underline">
        {p.showMaterials ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        {p.showMaterials ? "Ocultar materiales" : "Ver materiales justificados"}
      </button>
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E7E5E4] bg-[#FAFAF9] px-2.5 py-1.5 text-xs text-stone-600 select-none hover:bg-stone-100">
          <input type="checkbox" checked={p.includeMaterials}
            onChange={(e) => p.onToggleInclude(e.target.checked)}
            className="h-3.5 w-3.5 rounded accent-[#C2410C]" />
          Incluir cómputo de materiales en el PDF
        </label>
        <button type="button" onClick={p.onEdit}
          className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-[#FFF7ED] px-2.5 py-1.5 text-xs font-medium text-[#C2410C] transition hover:bg-orange-100/70">
          <Pencil className="h-3.5 w-3.5" /> Editar / Verificar
        </button>
        <button type="button" disabled={p.deleting} onClick={p.onDelete} title="Eliminar auditoría"
          className="inline-flex items-center gap-1 rounded-lg border border-[#E7E5E4] px-2.5 py-1.5 text-xs font-medium text-stone-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-60">
          {p.deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
        </button>
        <button type="button" disabled={p.downloading} onClick={p.onPdf}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1C1917] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#292524] disabled:opacity-60">
          {p.downloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileDown className="h-3.5 w-3.5" />}
          {p.downloading ? "Generando PDF..." : "Descargar PDF"}
        </button>
      </div>
    </div>
  );
}
