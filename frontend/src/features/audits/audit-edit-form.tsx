"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Check, Loader2, X } from "lucide-react";
import { updateAudit } from "@/features/audits/audits-api";
import {
  buildCategoryProgressMap,
  CategoryProgressGrid,
  OBRA_GRIS_CATEGORIES,
} from "@/features/audits/category-progress-grid";
import {
  buildMilestoneProgressMap,
  extractChangedMilestoneUpdates,
  OtherMilestonesEditor,
  selectOtherScheduleMilestones,
} from "@/features/audits/other-milestones-editor";
import type { AuditItem, MilestoneItem, PresetCategory, ProjectType } from "@/lib/types";

export { OBRA_GRIS_CATEGORIES };

function buildInitialProgress(audit: AuditItem): Record<PresetCategory, number> {
  return buildCategoryProgressMap(audit.calculated_materials_json.category_progress);
}

function useAuditEditForm(
  audit: AuditItem, projectType: ProjectType, otherMilestones: MilestoneItem[],
  onSaved: (updated: AuditItem) => void
) {
  const [auditDate, setAuditDate] = useState((audit.audit_date ?? audit.created_at).slice(0, 10));
  const [summary, setSummary] = useState(audit.ai_observations ?? "");
  const [progress, setProgress] = useState<Record<PresetCategory, number>>(() =>
    buildInitialProgress(audit)
  );
  const [otherProgress, setOtherProgress] = useState<Record<string, number>>(() =>
    buildMilestoneProgressMap(otherMilestones)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function setCategoryValue(key: PresetCategory, raw: number) {
    const clamped = Number.isFinite(raw) ? Math.min(100, Math.max(0, Math.round(raw))) : 0;
    setProgress((prev) => ({ ...prev, [key]: clamped }));
  }

  function setOtherValue(milestoneId: string, value: number) {
    setOtherProgress((prev) => ({ ...prev, [milestoneId]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!summary.trim()) { setError("El parte técnico no puede quedar vacío."); return; }
    setError(null); setSaving(true);
    try {
      const changedMilestones = extractChangedMilestoneUpdates(otherMilestones, otherProgress);
      const saved = await updateAudit(audit.project_id, audit.id, {
        audit_date: auditDate, ai_summary: summary.trim(),
        category_progress: projectType === "remodelacion" ? undefined : progress,
        milestone_progress_updates: Object.keys(changedMilestones).length ? changedMilestones : undefined,
      });
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron guardar los cambios.");
    } finally { setSaving(false); }
  }

  return {
    auditDate, setAuditDate, summary, setSummary, progress, otherProgress,
    saving, error, setCategoryValue, setOtherValue, handleSubmit,
  };
}

interface AuditEditFormProps {
  audit: AuditItem;
  projectType: ProjectType;
  milestones: MilestoneItem[];
  index: number;
  isNewReview?: boolean;
  fullWidth?: boolean;
  onSaved: (updated: AuditItem) => void;
  onCancel: () => void;
}

export function AuditEditForm({
  audit, projectType, milestones, index, isNewReview, fullWidth = false, onSaved, onCancel,
}: AuditEditFormProps) {
  const isRemodel = projectType === "remodelacion";
  const otherMilestones = useMemo(
    () => selectOtherScheduleMilestones(milestones, projectType),
    [milestones, projectType]
  );
  const state = useAuditEditForm(audit, projectType, otherMilestones, onSaved);

  return (
    <form
      onSubmit={(e) => void state.handleSubmit(e)}
      className={`flex flex-col gap-4 p-5 ${fullWidth ? "md:col-span-12" : "md:col-span-8"}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#1C1917]">
          {isNewReview ? "Verificar detección de IA" : "Editar / Verificar"} · Auditoría #{index + 1}
        </span>
        <span className="rounded-full border border-orange-200 bg-[#FFF7ED] px-2.5 py-0.5 text-[11px] font-medium text-[#C2410C]">
          Base oficial para próximas auditorías
        </span>
      </div>
      <AuditEditMetaFields
        auditDate={state.auditDate} summary={state.summary} saving={state.saving}
        onDateChange={state.setAuditDate} onSummaryChange={state.setSummary}
      />
      {!isRemodel ? (
        <CategoryProgressGrid progress={state.progress} disabled={state.saving} onChange={state.setCategoryValue} />
      ) : null}
      <OtherMilestonesEditor
        milestones={otherMilestones} values={state.otherProgress} disabled={state.saving}
        title={isRemodel ? "Avance de hitos de la remodelación (%)" : undefined}
        subtitle={isRemodel ? "Actualiza directamente el cronograma de obra (50/50)" : undefined}
        onChange={state.setOtherValue}
      />
      {state.error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{state.error}</p> : null}
      <div className="flex items-center justify-end gap-2 border-t border-stone-100 pt-3">
        <button type="button" disabled={state.saving} onClick={onCancel}
          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-3 py-2 text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-50">
          <X className="h-3.5 w-3.5" /> Cancelar
        </button>
        <button type="submit" disabled={state.saving}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#C2410C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9A3412] disabled:opacity-50">
          {state.saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          Guardar cambios
        </button>
      </div>
    </form>
  );
}

function AuditEditMetaFields({
  auditDate, summary, saving, onDateChange, onSummaryChange,
}: {
  auditDate: string; summary: string; saving: boolean;
  onDateChange: (val: string) => void; onSummaryChange: (val: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
      <div className="sm:col-span-4">
        <label className="mb-1 block text-[11px] font-medium text-stone-600">Fecha del parte</label>
        <input type="date" required disabled={saving} value={auditDate}
          onChange={(e) => onDateChange(e.target.value)}
          className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs outline-none focus:border-[#C2410C]" />
      </div>
      <div className="sm:col-span-8">
        <label className="mb-1 block text-[11px] font-medium text-stone-600">Parte técnico (Libro de Obra)</label>
        <textarea rows={3} required disabled={saving} value={summary}
          onChange={(e) => onSummaryChange(e.target.value)}
          className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs leading-relaxed outline-none focus:border-[#C2410C]" />
      </div>
    </div>
  );
}
