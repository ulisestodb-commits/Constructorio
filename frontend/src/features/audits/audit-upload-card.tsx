"use client";

import { useMemo } from "react";
import { AlertCircle, Check, Loader2 } from "lucide-react";
import { AuditPhotoDateBar } from "@/features/audits/audit-photo-date-bar";
import { CategoryProgressGrid } from "@/features/audits/category-progress-grid";
import {
  OtherMilestonesEditor,
  selectOtherScheduleMilestones,
} from "@/features/audits/other-milestones-editor";
import { useAuditUploadState } from "@/features/audits/use-audit-upload-state";
import type { AuditItem, MilestoneItem, ProjectType } from "@/lib/types";

interface AuditUploadCardProps {
  projectId: string;
  projectType: ProjectType;
  milestones: MilestoneItem[];
  latestAudit: AuditItem | null;
  onUploaded: (audit: AuditItem) => void;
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
  const canSubmit = !busy && (Boolean(s.photoFile) || Boolean(s.summary.trim()));

  return (
    <div id="audit-upload-card" className="scroll-mt-4 rounded-xl border border-[#E7E5E4] bg-white p-5 shadow-xs">
      <div className="mb-4">
        <h2 className="text-base font-semibold text-[#1C1917]">Nueva Auditoría / Parte de Obra</h2>
        <p className="text-xs text-stone-500">
          Completá el parte técnico y el avance manualmente, o adjuntá una foto y usá la IA como asistente opcional.
        </p>
      </div>
      <div className="space-y-4">
        <AuditPhotoDateBar
          photoFile={s.photoFile} previewUrl={s.previewUrl} auditDate={s.auditDate}
          compressing={s.compressing} analyzing={s.analyzing} submitting={s.submitting}
          aiDraftApplied={s.aiDraftApplied} aiRateLimitAlert={s.aiRateLimitAlert}
          photoError={s.photoError} onDateChange={s.setAuditDate}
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
        {s.submitError ? (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{s.submitError}</span>
          </div>
        ) : null}
        <button
          type="button" disabled={!canSubmit} onClick={() => void s.handleSubmit()}
          className="inline-flex min-h-[42px] touch-manipulation items-center gap-2 rounded-xl bg-[#C2410C] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#9A3412] disabled:opacity-50"
        >
          {s.submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          {s.submitting ? "Guardando auditoría..." : "Guardar auditoría"}
        </button>
      </div>
    </div>
  );
}
