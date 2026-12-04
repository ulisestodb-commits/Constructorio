"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { AddMilestoneForm } from "@/features/projects/add-milestone-form";
import { MilestoneRow } from "@/features/projects/milestone-row";
import {
  createMilestone,
  deleteMilestone,
  updateMilestone,
} from "@/features/projects/projects-api";
import { GlobalProgressHeader, ScheduleSummaryCard } from "@/features/projects/schedule-summary-card";
import type {
  MilestoneCreatePayload,
  MilestoneItem,
  MilestoneUpdatePayload,
  ProjectDetail,
} from "@/lib/types";

interface ScheduleTabProps {
  project: ProjectDetail;
  onProjectChange: Dispatch<SetStateAction<ProjectDetail | null>>;
  onRefreshProject: () => Promise<void>;
}

function confirmPendingDependencies(project: ProjectDetail, id: string): boolean {
  const target = project.milestones.find((m) => m.id === id);
  if (!target || target.status === "completed") return true;
  const pending = project.milestones.filter(
    (m) =>
      m.id !== id &&
      m.status !== "completed" &&
      (m.id === target.depends_on_milestone_id || m.target_day < target.target_day)
  );
  if (!pending.length) return true;
  const preview = pending.slice(0, 4).map((m) => `- ${m.name}`).join("\n");
  const extra = pending.length > 4 ? `\n... y ${pending.length - 4} más` : "";
  return window.confirm(
    `Los siguientes hitos previos siguen pendientes:\n${preview}${extra}\n\n¿Deseás marcar "${target.name}" como completado igual?`
  );
}

async function execUpdateMilestone(
  project: ProjectDetail, id: string, payload: MilestoneUpdatePayload,
  onProjectChange: Dispatch<SetStateAction<ProjectDetail | null>>,
  onRefreshProject: () => Promise<void>, setError: (e: string | null) => void
) {
  if (payload.status === "completed" && !confirmPendingDependencies(project, id)) return;
  setError(null);
  const snap = project.milestones;
  onProjectChange((p) => p ? { ...p, milestones: p.milestones.map((m) => (m.id === id ? { ...m, ...payload } : m)) } : p);
  try {
    const updated = await updateMilestone(project.id, id, payload);
    onProjectChange((p) => p ? { ...p, milestones: p.milestones.map((m) => (m.id === id ? updated : m)) } : p);
    void onRefreshProject();
  } catch (err) {
    onProjectChange((p) => p ? { ...p, milestones: snap } : p);
    setError(err instanceof Error ? err.message : "No se pudo actualizar el hito.");
  }
}

async function execDeleteMilestone(
  project: ProjectDetail, id: string,
  onProjectChange: Dispatch<SetStateAction<ProjectDetail | null>>,
  onRefreshProject: () => Promise<void>, setError: (e: string | null) => void
) {
  setError(null);
  const snap = project.milestones;
  onProjectChange((p) => p ? { ...p, milestones: p.milestones.filter((m) => m.id !== id) } : p);
  try { await deleteMilestone(project.id, id); void onRefreshProject(); }
  catch (err) {
    onProjectChange((p) => p ? { ...p, milestones: snap } : p);
    setError(err instanceof Error ? err.message : "No se pudo eliminar el hito.");
  }
}

function useMilestoneActions(
  project: ProjectDetail,
  onProjectChange: Dispatch<SetStateAction<ProjectDetail | null>>,
  onRefreshProject: () => Promise<void>
) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onCreate(payload: MilestoneCreatePayload) {
    setError(null);
    setBusy(true);
    try {
      const created = await createMilestone(project.id, payload);
      onProjectChange((p) => p ? { ...p, milestones: [...p.milestones, created] } : p);
      void onRefreshProject();
    } catch (err) { setError(err instanceof Error ? err.message : "No se pudo crear el hito."); }
    finally { setBusy(false); }
  }

  return {
    busy, error, onCreate,
    onUpdate: (id: string, p: MilestoneUpdatePayload) =>
      execUpdateMilestone(project, id, p, onProjectChange, onRefreshProject, setError),
    onDelete: (id: string) =>
      execDeleteMilestone(project, id, onProjectChange, onRefreshProject, setError),
  };
}

export function ScheduleTab({ project, onProjectChange, onRefreshProject }: ScheduleTabProps) {
  const { busy, error, onUpdate, onCreate, onDelete } = useMilestoneActions(
    project, onProjectChange, onRefreshProject
  );
  return (
    <div className="space-y-5">
      <GlobalProgressHeader progress={project.global_progress_percentage ?? 0} />
      <ScheduleSummaryCard summary={project.schedule_summary} />
      {error ? <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">{error}</p> : null}
      <ScheduleTable project={project} busy={busy} onUpdate={onUpdate} onDelete={onDelete} />
      <AddMilestoneForm milestones={project.milestones} busy={busy} onAdd={onCreate} />
    </div>
  );
}

function PhaseDividerRow({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <tr className="border-t-2 border-slate-200 bg-[#F4F7F9]">
      <td colSpan={8} className="px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#16273E]">
            {title}
          </span>
          <span className="text-[11px] text-slate-500">{subtitle}</span>
        </div>
      </td>
    </tr>
  );
}

function PhaseMilestoneGroup({
  title, subtitle, items, allMilestones, busy, onUpdate, onDelete,
}: {
  title: string; subtitle: string; items: MilestoneItem[]; allMilestones: MilestoneItem[];
  busy: boolean; onUpdate: (id: string, p: MilestoneUpdatePayload) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  if (!items.length) return null;
  return (
    <>
      <PhaseDividerRow title={title} subtitle={subtitle} />
      {items.map((m) => (
        <MilestoneRow
          key={`${m.id}-${m.target_day}-${m.status}-${m.depends_on_milestone_id ?? ""}`}
          milestone={m} allMilestones={allMilestones} busy={busy}
          onUpdate={onUpdate} onDelete={onDelete}
        />
      ))}
    </>
  );
}

function ScheduleTable({
  project, busy, onUpdate, onDelete,
}: {
  project: ProjectDetail; busy: boolean;
  onUpdate: (id: string, p: MilestoneUpdatePayload) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const greyWork = project.milestones.filter((m) => m.phase !== "terminaciones");
  const finishing = project.milestones.filter((m) => m.phase === "terminaciones");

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
          <PhaseMilestoneGroup
            title="Obra Gris" subtitle="Estructura y envolvente (60%)"
            items={greyWork} allMilestones={project.milestones}
            busy={busy} onUpdate={onUpdate} onDelete={onDelete}
          />
          <PhaseMilestoneGroup
            title="Terminaciones" subtitle="Cerramientos, pisos y entrega (40%)"
            items={finishing} allMilestones={project.milestones}
            busy={busy} onUpdate={onUpdate} onDelete={onDelete}
          />
        </tbody>
      </table>
    </div>
  );
}
