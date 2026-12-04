"use client";

import { useState } from "react";
import { AddMilestoneForm } from "@/features/projects/add-milestone-form";
import { MilestoneRow } from "@/features/projects/milestone-row";
import {
  createMilestone,
  deleteMilestone,
  updateMilestone,
} from "@/features/projects/projects-api";
import { ScheduleSummaryCard } from "@/features/projects/schedule-summary-card";
import type {
  MilestoneCreatePayload,
  MilestoneUpdatePayload,
  ProjectDetail,
} from "@/lib/types";

interface ScheduleTabProps {
  project: ProjectDetail;
  onRefresh: () => Promise<void>;
}

export function ScheduleTab({ project, onRefresh }: ScheduleTabProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runAction(action: () => Promise<void>) {
    setError(null);
    setBusy(true);
    try {
      await action();
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar el cronograma.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <ScheduleSummaryCard summary={project.schedule_summary} />
      {error ? <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">{error}</p> : null}
      <ScheduleTable project={project} busy={busy} onRun={runAction} />
      <AddMilestoneForm
        milestones={project.milestones} busy={busy}
        onAdd={(p: MilestoneCreatePayload) => runAction(async () => { await createMilestone(project.id, p); })}
      />
    </div>
  );
}

function ScheduleTable({
  project, busy, onRun,
}: {
  project: ProjectDetail; busy: boolean; onRun: (fn: () => Promise<void>) => Promise<void>;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
      <table className="w-full min-w-[760px] text-left">
        <thead className="bg-[#F4F7F9] text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-3">Hito</th><th className="px-3 py-3">Día obj.</th>
            <th className="px-3 py-3">Depende de</th><th className="px-3 py-3">Estado</th>
            <th className="px-3 py-3">Planificado</th><th className="px-3 py-3">Proyectado</th>
            <th className="px-3 py-3">Atraso</th><th className="px-3 py-3 text-right">Acción</th>
          </tr>
        </thead>
        <tbody>
          {project.milestones.map((m) => (
            <MilestoneRow
              key={`${m.id}-${m.target_day}-${m.status}-${m.depends_on_milestone_id ?? ""}`}
              milestone={m} allMilestones={project.milestones} busy={busy}
              onUpdate={(id, p: MilestoneUpdatePayload) => onRun(async () => { await updateMilestone(project.id, id, p); })}
              onDelete={(id) => onRun(() => deleteMilestone(project.id, id))}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
