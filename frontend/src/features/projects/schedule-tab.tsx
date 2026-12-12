"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { AddMilestoneForm } from "@/features/projects/add-milestone-form";
import { MilestoneRow } from "@/features/projects/milestone-row";
import { PROJECT_TYPE_META, resolveProjectType } from "@/features/projects/status-badges";
import { useMilestoneActions } from "@/features/projects/use-milestone-actions";
import type { MilestoneItem, MilestoneUpdatePayload, ProjectDetail } from "@/lib/types";

type PhaseFilter = "all" | "obra_gris" | "terminaciones";

interface ScheduleTabProps {
  project: ProjectDetail;
  onProjectChange: Dispatch<SetStateAction<ProjectDetail | null>>;
  onRefreshProject: () => Promise<void>;
}

export function ScheduleTab({ project, onProjectChange, onRefreshProject }: ScheduleTabProps) {
  const [filter, setFilter] = useState<PhaseFilter>("all");
  const typeMeta = PROJECT_TYPE_META[resolveProjectType(project.project_type)];
  const { busy, error, onUpdate, onCreate, onDelete } = useMilestoneActions(
    project, onProjectChange, onRefreshProject
  );
  const greyWork = project.milestones.filter((m) => m.phase !== "terminaciones");
  const finishing = project.milestones.filter((m) => m.phase === "terminaciones");
  const phaseFilters: readonly { key: PhaseFilter; label: string }[] = [
    { key: "all", label: "Todos" },
    { key: "obra_gris", label: typeMeta.basePhaseLabel },
    { key: "terminaciones", label: "Terminaciones" },
  ];
  const counts: Record<PhaseFilter, number> = {
    all: project.milestones.length,
    obra_gris: greyWork.length,
    terminaciones: finishing.length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#E7E5E4] bg-white p-1 shadow-2xs">
          {phaseFilters.map(({ key, label }) => (
            <button key={key} type="button" onClick={() => setFilter(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                filter === key ? "bg-[#1C1917] text-white shadow-2xs" : "text-stone-600 hover:text-[#1C1917]"
              }`}>
              {label} <span className="ml-1 opacity-75">({counts[key]})</span>
            </button>
          ))}
        </div>
        <p className="text-xs text-stone-500">
          Ajustá el avance inline o abrí el ícono de lápiz para editar plazos y dependencias
        </p>
      </div>
      {error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">{error}</p>
      ) : null}
      {filter !== "terminaciones" ? (
        <PhaseStepperSection
          title={typeMeta.baseWeightLabel} subtitle={typeMeta.baseSubtitle}
          items={greyWork} stepOffset={0} allMilestones={project.milestones}
          busy={busy} onUpdate={onUpdate} onDelete={onDelete}
        />
      ) : null}
      {filter !== "obra_gris" ? (
        <PhaseStepperSection
          title={typeMeta.finishingWeightLabel} subtitle={typeMeta.finishingSubtitle}
          items={finishing} stepOffset={greyWork.length} allMilestones={project.milestones}
          busy={busy} subtle onUpdate={onUpdate} onDelete={onDelete}
        />
      ) : null}
      <AddMilestoneForm milestones={project.milestones} busy={busy} onAdd={onCreate} />
    </div>
  );
}

function PhaseStepperSection({
  title, subtitle, items, stepOffset, allMilestones, busy, subtle = false, onUpdate, onDelete,
}: {
  title: string; subtitle: string; items: MilestoneItem[]; stepOffset: number;
  allMilestones: MilestoneItem[]; busy: boolean; subtle?: boolean;
  onUpdate: (id: string, p: MilestoneUpdatePayload) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  if (!items.length) return null;
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E7E5E4] pb-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#1C1917]">{title}</h3>
        <span className="text-[11px] text-stone-500">{subtitle}</span>
      </div>
      <div className="space-y-2.5">
        {items.map((m, idx) => (
          <MilestoneRow
            key={`${m.id}-${m.target_day}-${m.status}-${m.progress_percentage}-${m.depends_on_milestone_id ?? ""}-${m.completed_at ?? ""}`}
            milestone={m} stepNumber={stepOffset + idx + 1} allMilestones={allMilestones}
            busy={busy} subtle={subtle} onUpdate={onUpdate} onDelete={onDelete}
          />
        ))}
      </div>
    </section>
  );
}
