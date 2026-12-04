"use client";

import { useEffect, useState } from "react";
import { Camera } from "lucide-react";
import { AuditCard } from "@/features/audits/audit-card";
import { AuditUploadCard } from "@/features/audits/audit-upload-card";
import { listAudits } from "@/features/audits/audits-api";
import type { AuditItem } from "@/lib/types";

function sortAuditsChronologically(items: AuditItem[]): AuditItem[] {
  return [...items].sort((a, b) => {
    const da = a.audit_date ?? a.created_at.slice(0, 10);
    const db = b.audit_date ?? b.created_at.slice(0, 10);
    if (da !== db) return da.localeCompare(db);
    return a.created_at.localeCompare(b.created_at);
  });
}

export function AuditsTab({
  projectId,
  onAuditChanged,
}: {
  projectId: string;
  onAuditChanged?: () => Promise<void>;
}) {
  const [audits, setAudits] = useState<AuditItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listAudits(projectId)
      .then((items) => { if (active) setAudits(sortAuditsChronologically(items)); })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Error al cargar auditorías.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [projectId]);

  return (
    <div className="space-y-6">
      <AuditUploadCard
        projectId={projectId}
        onUploaded={(created) => {
          setAudits((prev) => sortAuditsChronologically([...prev, created]));
          if (onAuditChanged) void onAuditChanged();
        }}
      />
      <AuditsGallery
        loading={loading}
        error={error}
        audits={audits}
        onDeleted={(id) => {
          setAudits((prev) => prev.filter((item) => item.id !== id));
          if (onAuditChanged) void onAuditChanged();
        }}
      />
    </div>
  );
}

function AuditsGallery({
  loading, error, audits, onDeleted,
}: {
  loading: boolean; error: string | null; audits: AuditItem[]; onDeleted: (id: string) => void;
}) {
  if (loading) return <p className="text-sm text-slate-500">Cargando historial de auditorías...</p>;
  if (error) return <p className="rounded-lg bg-red-50 p-4 text-xs text-red-700">{error}</p>;
  if (!audits.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <Camera className="mx-auto mb-3 h-8 w-8 text-[#218C90]" />
        <h3 className="text-sm font-semibold text-[#16273E]">Sin auditorías registradas</h3>
        <p className="mt-1 text-xs text-slate-500">
          Cargá la foto del <strong>Día 0</strong> para establecer el estado inicial de la obra.
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {audits.map((audit, idx) => (
        <AuditCard key={audit.id} audit={audit} index={idx} onDeleted={onDeleted} />
      ))}
    </div>
  );
}
