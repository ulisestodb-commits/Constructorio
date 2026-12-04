"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import {
  formatDateAr,
  MILESTONE_STATUS_LABELS,
  VALIDATION_TYPE_LABELS,
} from "@/features/projects/status-badges";
import type { MilestoneItem, MilestoneStatus, MilestoneUpdatePayload } from "@/lib/types";

interface MilestoneRowProps {
  milestone: MilestoneItem;
  allMilestones: MilestoneItem[];
  busy: boolean;
  onUpdate: (milestoneId: string, payload: MilestoneUpdatePayload) => Promise<void>;
  onDelete: (milestoneId: string) => Promise<void>;
}

const STATUS_OPTIONS: MilestoneStatus[] = ["pending", "in_progress", "completed"];

export function MilestoneRow({
  milestone, allMilestones, busy, onUpdate, onDelete,
}: MilestoneRowProps) {
  const [targetDay, setTargetDay] = useState(String(milestone.target_day));
  const others = allMilestones.filter((m) => m.id !== milestone.id);

  function commitTargetDay() {
    const parsed = Number(targetDay);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed === milestone.target_day) {
      setTargetDay(String(milestone.target_day));
      return;
    }
    void onUpdate(milestone.id, { target_day: parsed });
  }

  return (
    <tr className="border-t border-slate-100 text-xs text-slate-700 hover:bg-slate-50/70">
      <td className="px-3 py-3">
        <p className="font-medium text-[#16273E]">{milestone.name}</p>
        <span className="text-[11px] text-slate-400">{VALIDATION_TYPE_LABELS[milestone.validation_type]}</span>
      </td>
      <td className="px-3 py-3">
        <input type="number" min={1} max={3650} disabled={busy} value={targetDay}
          onChange={(e) => setTargetDay(e.target.value)} onBlur={commitTargetDay}
          className="w-16 rounded border border-slate-300 px-2 py-1 text-xs outline-none focus:border-[#218C90]" />
      </td>
      <MilestoneSelectors milestone={milestone} others={others} busy={busy} onUpdate={onUpdate} />
      <MilestoneDateCells milestone={milestone} busy={busy} onDelete={() => void onDelete(milestone.id)} />
    </tr>
  );
}

function MilestoneSelectors({
  milestone, others, busy, onUpdate,
}: {
  milestone: MilestoneItem; others: MilestoneItem[]; busy: boolean;
  onUpdate: (id: string, p: MilestoneUpdatePayload) => Promise<void>;
}) {
  return (
    <>
      <td className="px-3 py-3">
        <select disabled={busy} value={milestone.depends_on_milestone_id ?? ""}
          onChange={(e) => void onUpdate(milestone.id, { depends_on_milestone_id: e.target.value || null })}
          className="max-w-[180px] rounded border border-slate-300 bg-white px-2 py-1 text-xs outline-none focus:border-[#218C90]">
          <option value="">Sin dependencia</option>
          {others.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </td>
      <td className="px-3 py-3">
        <select disabled={busy} value={milestone.status}
          onChange={(e) => void onUpdate(milestone.id, { status: e.target.value as MilestoneStatus })}
          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs outline-none focus:border-[#218C90]">
          {STATUS_OPTIONS.map((st) => <option key={st} value={st}>{MILESTONE_STATUS_LABELS[st]}</option>)}
        </select>
      </td>
    </>
  );
}

function MilestoneDateCells(
  { milestone, busy, onDelete }: { milestone: MilestoneItem; busy: boolean; onDelete: () => void }
) {
  return (
    <>
      <td className="px-3 py-3 whitespace-nowrap">{formatDateAr(milestone.planned_date)}</td>
      <td className="px-3 py-3 whitespace-nowrap font-medium text-[#16273E]">{formatDateAr(milestone.projected_date)}</td>
      <td className="px-3 py-3 whitespace-nowrap">
        {milestone.delay_days > 0 ? (
          <span className="rounded bg-red-50 px-2 py-0.5 font-medium text-red-700">
            Atraso +{milestone.delay_days}d
          </span>
        ) : milestone.inherited_delay_days > 0 ? (
          <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
            Reprogramado (+{milestone.inherited_delay_days}d)
          </span>
        ) : (
          <span className="text-slate-400">En fecha</span>
        )}
      </td>
      <td className="px-3 py-3 text-right">
        <button type="button" disabled={busy} onClick={onDelete} title="Eliminar hito"
          className="rounded p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40">
          <Trash2 className="h-4 w-4" />
        </button>
      </td>
    </>
  );
}
