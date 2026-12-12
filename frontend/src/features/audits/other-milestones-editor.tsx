"use client";

import type { MilestoneItem, ProjectType } from "@/lib/types";

export function selectOtherScheduleMilestones(
  milestones: MilestoneItem[],
  projectType: ProjectType = "obra_nueva"
): MilestoneItem[] {
  if (projectType === "remodelacion") return milestones;
  return milestones.filter(
    (m) => m.phase === "terminaciones" || m.validation_type === "manual_checklist"
  );
}

export function buildMilestoneProgressMap(milestones: MilestoneItem[]): Record<string, number> {
  return milestones.reduce<Record<string, number>>(
    (acc, m) => ({ ...acc, [m.id]: Math.round(m.progress_percentage ?? (m.status === "completed" ? 100 : 0)) }),
    {}
  );
}

export function extractChangedMilestoneUpdates(
  milestones: MilestoneItem[],
  draft: Record<string, number>
): Record<string, number> {
  const updates: Record<string, number> = {};
  for (const m of milestones) {
    const baseline = Math.round(m.progress_percentage ?? (m.status === "completed" ? 100 : 0));
    const current = draft[m.id];
    if (current !== undefined && current !== baseline) {
      updates[m.id] = current;
    }
  }
  return updates;
}

interface OtherMilestonesEditorProps {
  milestones: MilestoneItem[];
  values: Record<string, number>;
  disabled: boolean;
  title?: string;
  subtitle?: string;
  onChange: (milestoneId: string, value: number) => void;
}

export function OtherMilestonesEditor({
  milestones,
  values,
  disabled,
  title = "Otros hitos del cronograma",
  subtitle = "Actualiza el cronograma sin afectar el cómputo de materiales",
  onChange,
}: OtherMilestonesEditorProps) {
  if (!milestones.length) return null;

  return (
    <div className="space-y-2 rounded-lg border border-[#E7E5E4] bg-[#FAFAF9] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
          {title}
        </p>
        <span className="text-[11px] text-stone-400">{subtitle}</span>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {milestones.map((m) => {
          const val = values[m.id] ?? Math.round(m.progress_percentage ?? 0);
          return (
            <div key={m.id} className="rounded-lg border border-stone-100 bg-white px-2.5 py-2 shadow-2xs">
              <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium text-[#1C1917]" title={m.name}>{m.name}</span>
                <div className="flex shrink-0 items-center gap-1">
                  <input
                    type="number" min={0} max={100} disabled={disabled} value={val}
                    aria-label={`Avance de ${m.name}`}
                    onChange={(e) => {
                      const raw = Number(e.target.value);
                      onChange(m.id, Number.isFinite(raw) ? Math.min(100, Math.max(0, Math.round(raw))) : 0);
                    }}
                    className="w-14 rounded border border-stone-300 px-1.5 py-0.5 text-right text-xs font-semibold text-[#1C1917] outline-none focus:border-[#C2410C]"
                  />
                  <span className="text-[11px] text-stone-500">%</span>
                </div>
              </div>
              <input
                type="range" min={0} max={100} step={5} disabled={disabled} value={val}
                onChange={(e) => onChange(m.id, Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-[#C2410C]"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
