"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { Camera } from "lucide-react";
import { AuditCard } from "@/features/audits/audit-card";
import { AuditUploadCard } from "@/features/audits/audit-upload-card";
import type { AuditItem, MilestoneItem, ProjectType } from "@/lib/types";

export function sortAuditsChronologically(items: AuditItem[]): AuditItem[] {
  return [...items].sort((a, b) => {
    const da = a.audit_date ?? a.created_at.slice(0, 10);
    const db = b.audit_date ?? b.created_at.slice(0, 10);
    if (da !== db) return da.localeCompare(db);
    return a.created_at.localeCompare(b.created_at);
  });
}

interface AuditsTabProps {
  projectId: string;
  projectType: ProjectType;
  milestones: MilestoneItem[];
  audits: AuditItem[];
  onAuditsChange: Dispatch<SetStateAction<AuditItem[]>>;
  onAuditChanged?: () => Promise<void>;
}

export function AuditsTab({
  projectId,
  projectType,
  milestones,
  audits,
  onAuditsChange,
  onAuditChanged,
}: AuditsTabProps) {
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const latestAudit = audits.length ? audits[audits.length - 1] : null;

  return (
    <div className="space-y-6">
      <AuditUploadCard
        projectId={projectId}
        projectType={projectType}
        milestones={milestones}
        latestAudit={latestAudit}
        onUploaded={(created) => {
          onAuditsChange((prev) => sortAuditsChronologically([...prev, created]));
          if (onAuditChanged) void onAuditChanged();
        }}
      />
      <AuditsGallery
        audits={audits}
        projectType={projectType}
        milestones={milestones}
        reviewingId={reviewingId}
        onUpdated={(updated) => {
          onAuditsChange((prev) =>
            sortAuditsChronologically(prev.map((item) => (item.id === updated.id ? updated : item)))
          );
          setReviewingId((curr) => (curr === updated.id ? null : curr));
          if (onAuditChanged) void onAuditChanged();
        }}
        onReviewClosed={(id) => setReviewingId((curr) => (curr === id ? null : curr))}
        onDeleted={(id) => {
          onAuditsChange((prev) => prev.filter((item) => item.id !== id));
          setReviewingId((curr) => (curr === id ? null : curr));
          if (onAuditChanged) void onAuditChanged();
        }}
      />
    </div>
  );
}

function AuditsGallery({
  audits, projectType, milestones, reviewingId, onUpdated, onReviewClosed, onDeleted,
}: {
  audits: AuditItem[]; projectType: ProjectType; milestones: MilestoneItem[]; reviewingId: string | null;
  onUpdated: (updated: AuditItem) => void;
  onReviewClosed: (id: string) => void;
  onDeleted: (id: string) => void;
}) {
  if (!audits.length) {
    return (
      <div className="rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center">
        <Camera className="mx-auto mb-3 h-8 w-8 text-[#C2410C]" />
        <h3 className="text-sm font-semibold text-[#1C1917]">Sin auditorías registradas</h3>
        <p className="mt-1 text-xs text-stone-500">
          Cargá la foto del <strong>Día 0</strong> o un parte manual para iniciar el historial.
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {audits.map((audit, idx) => (
        <AuditCard
          key={audit.id}
          audit={audit}
          projectType={projectType}
          milestones={milestones}
          index={idx}
          isNewReview={audit.id === reviewingId}
          onUpdated={onUpdated}
          onReviewClosed={() => onReviewClosed(audit.id)}
          onDeleted={onDeleted}
        />
      ))}
    </div>
  );
}
