"use client";

import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import { Check, Loader2 } from "lucide-react";
import { AuditPhotoDateBar } from "@/features/audits/audit-photo-date-bar";
import {
  AI_RATE_LIMIT_MESSAGE,
  analyzeAuditPreview,
  createAudit,
} from "@/features/audits/audits-api";
import { ApiError } from "@/lib/api";
import {
  buildCategoryProgressMap,
  CategoryProgressGrid,
} from "@/features/audits/category-progress-grid";
import {
  buildMilestoneProgressMap,
  extractChangedMilestoneUpdates,
  OtherMilestonesEditor,
  selectOtherScheduleMilestones,
} from "@/features/audits/other-milestones-editor";
import { compressImageToWebp } from "@/lib/image-compressor";
import type { AuditItem, MilestoneItem, PresetCategory, ProjectType } from "@/lib/types";

interface AuditUploadCardProps {
  projectId: string;
  projectType: ProjectType;
  milestones: MilestoneItem[];
  latestAudit: AuditItem | null;
  onUploaded: (audit: AuditItem) => void;
}

function getTodayIsoDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function useAuditUploadState(
  projectId: string, projectType: ProjectType, otherMilestones: MilestoneItem[],
  latestAudit: AuditItem | null, onUploaded: (audit: AuditItem) => void
) {
  const [webpFile, setWebpFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [auditDate, setAuditDate] = useState(getTodayIsoDate);
  const [summary, setSummary] = useState("");
  const [catOverrides, setCatOverrides] = useState<Partial<Record<PresetCategory, number>>>({});
  const [otherOverrides, setOtherOverrides] = useState<Record<string, number>>({});
  const [aiDraftApplied, setAiDraftApplied] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [aiRateLimitAlert, setAiRateLimitAlert] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const categoryValues = useMemo(
    () => ({ ...buildCategoryProgressMap(latestAudit?.calculated_materials_json.category_progress), ...catOverrides }),
    [latestAudit, catOverrides]
  );
  const otherValues = useMemo(
    () => ({ ...buildMilestoneProgressMap(otherMilestones), ...otherOverrides }),
    [otherMilestones, otherOverrides]
  );

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const raw = event.target.files?.[0];
    if (!raw) return;
    setError(null); setAiRateLimitAlert(null); setAiDraftApplied(false); setCompressing(true);
    try {
      const compressed = await compressImageToWebp(raw);
      setWebpFile(compressed);
      setPreviewUrl(URL.createObjectURL(compressed));
    } catch (err) { setError(err instanceof Error ? err.message : "No se pudo procesar la foto."); }
    finally { setCompressing(false); }
  }

  async function handleAnalyzeWithAi() {
    if (!webpFile) return;
    setError(null); setAiRateLimitAlert(null); setAnalyzing(true);
    try {
      const draft = await analyzeAuditPreview(projectId, webpFile, auditDate);
      setSummary(draft.ai_summary);
      if (projectType !== "remodelacion") {
        setCatOverrides(buildCategoryProgressMap(draft.category_progress));
      }
      setAiDraftApplied(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setAiRateLimitAlert(AI_RATE_LIMIT_MESSAGE);
      } else {
        setError(err instanceof Error ? err.message : "No se pudo analizar la foto con IA.");
      }
    } finally { setAnalyzing(false); }
  }

  async function handleSubmit() {
    setError(null); setSubmitting(true);
    try {
      const changed = extractChangedMilestoneUpdates(otherMilestones, otherValues);
      const created = await createAudit(projectId, {
        file: webpFile, auditDate, aiSummary: summary.trim(),
        categoryProgress: projectType === "remodelacion" ? undefined : categoryValues,
        milestoneProgressUpdates: Object.keys(changed).length ? changed : undefined,
      });
      onUploaded(created);
      setWebpFile(null); setPreviewUrl(null); setSummary("");
      setCatOverrides({}); setOtherOverrides({}); setAiDraftApplied(false); setAiRateLimitAlert(null);
    } catch (err) { setError(err instanceof Error ? err.message : "No se pudo guardar la auditoría."); }
    finally { setSubmitting(false); }
  }

  function setCategoryValue(key: PresetCategory, raw: number) {
    const clamped = Number.isFinite(raw) ? Math.min(100, Math.max(0, Math.round(raw))) : 0;
    setCatOverrides((prev) => ({ ...prev, [key]: clamped }));
  }

  return {
    webpFile, previewUrl, auditDate, setAuditDate, summary, setSummary,
    categoryValues, otherValues, aiDraftApplied, aiRateLimitAlert,
    compressing, analyzing, submitting, error,
    setCategoryValue,
    setOtherValue: (id: string, val: number) => setOtherOverrides((p) => ({ ...p, [id]: val })),
    handleFileChange, handleAnalyzeWithAi, handleSubmit,
    clearPhoto: () => {
      setWebpFile(null); setPreviewUrl(null); setAiDraftApplied(false); setAiRateLimitAlert(null);
    },
  };
}

export function AuditUploadCard({
  projectId, projectType, milestones, latestAudit, onUploaded,
}: AuditUploadCardProps) {
  const isRemodel = projectType === "remodelacion";
  const otherMilestones = useMemo(
    () => selectOtherScheduleMilestones(milestones, projectType), [milestones, projectType]
  );
  const s = useAuditUploadState(projectId, projectType, otherMilestones, latestAudit, onUploaded);
  const busy = s.compressing || s.analyzing || s.submitting;
  const canSubmit = !busy && (Boolean(s.webpFile) || Boolean(s.summary.trim()));

  return (
    <div className="rounded-xl border border-[#E7E5E4] bg-white p-5 shadow-xs">
      <div className="mb-4">
        <h2 className="text-base font-semibold text-[#1C1917]">Nueva Auditoría / Parte de Obra</h2>
        <p className="text-xs text-stone-500">
          Completá el parte técnico y el avance manualmente, o adjuntá una foto y usá la IA como asistente opcional.
        </p>
      </div>
      <div className="space-y-4">
        <AuditPhotoDateBar
          webpFile={s.webpFile} previewUrl={s.previewUrl} auditDate={s.auditDate}
          compressing={s.compressing} analyzing={s.analyzing} submitting={s.submitting}
          aiDraftApplied={s.aiDraftApplied} aiRateLimitAlert={s.aiRateLimitAlert}
          onDateChange={s.setAuditDate}
          onFileChange={s.handleFileChange} onClearPhoto={s.clearPhoto}
          onAnalyze={() => void s.handleAnalyzeWithAi()}
        />
        <div>
          <label className="mb-1 block text-xs font-medium text-stone-600">Parte técnico (Libro de Obra)</label>
          <textarea
            rows={3} disabled={s.submitting || s.analyzing} value={s.summary}
            onChange={(e) => s.setSummary(e.target.value)}
            placeholder="Ej.: Estructura y mampostería portante completas. Se inician cañerías de entrada de agua."
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs leading-relaxed outline-none focus:border-[#C2410C]"
          />
        </div>
        {!isRemodel ? (
          <CategoryProgressGrid progress={s.categoryValues} disabled={busy} onChange={s.setCategoryValue} />
        ) : null}
        <OtherMilestonesEditor
          milestones={otherMilestones} values={s.otherValues} disabled={busy}
          title={isRemodel ? "Avance de hitos de la remodelación (%)" : undefined}
          subtitle={isRemodel ? "Actualiza directamente el cronograma de obra (50/50)" : undefined}
          onChange={s.setOtherValue}
        />
        {s.error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{s.error}</p> : null}
        <button
          type="button" disabled={!canSubmit} onClick={() => void s.handleSubmit()}
          className="inline-flex items-center gap-2 rounded-xl bg-[#C2410C] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#9A3412] disabled:opacity-50"
        >
          {s.submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          {s.submitting ? "Guardando auditoría..." : "Guardar auditoría"}
        </button>
      </div>
    </div>
  );
}
