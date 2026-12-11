"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { MILESTONE_STATUS_LABELS } from "@/features/projects/status-badges";
import type { MilestoneItem, MilestoneStatus, MilestoneUpdatePayload } from "@/lib/types";

const STATUS_OPTIONS: MilestoneStatus[] = ["pending", "in_progress", "completed"];

interface MilestoneEditDrawerProps {
  milestone: MilestoneItem;
  others: MilestoneItem[];
  busy: boolean;
  onUpdate: (id: string, payload: MilestoneUpdatePayload) => Promise<void>;
  onDelete: () => void;
}

export function MilestoneEditDrawer({
  milestone, others, busy, onUpdate, onDelete,
}: MilestoneEditDrawerProps) {
  const [targetDay, setTargetDay] = useState(String(milestone.target_day));

  function commitDay() {
    const parsed = Number(targetDay);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed === milestone.target_day) {
      setTargetDay(String(milestone.target_day));
      return;
    }
    void onUpdate(milestone.id, { target_day: parsed });
  }

  return (
    <div className="mt-3 flex flex-wrap items-end justify-between gap-3 border-t border-stone-100 pt-3 pl-11 text-xs">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="mb-1 block text-[10px] font-semibold uppercase text-stone-500">Día objetivo</label>
          <input type="number" min={1} max={3650} disabled={busy} value={targetDay}
            onChange={(e) => setTargetDay(e.target.value)} onBlur={commitDay}
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
            className="w-20 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs outline-none focus:border-[#C2410C]" />
        </div>
        <div>
          <label className="mb-1 block text-[10px] font-semibold uppercase text-stone-500">Depende de</label>
          <select disabled={busy} value={milestone.depends_on_milestone_id ?? ""}
            onChange={(e) => void onUpdate(milestone.id, { depends_on_milestone_id: e.target.value || null })}
            className="max-w-[210px] rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs outline-none focus:border-[#C2410C]">
            <option value="">Sin dependencia</option>
            {others.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[10px] font-semibold uppercase text-stone-500">Estado</label>
          <select disabled={busy} value={milestone.status}
            onChange={(e) => void onUpdate(milestone.id, { status: e.target.value as MilestoneStatus })}
            className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs outline-none focus:border-[#C2410C]">
            {STATUS_OPTIONS.map((st) => <option key={st} value={st}>{MILESTONE_STATUS_LABELS[st]}</option>)}
          </select>
        </div>
      </div>
      <button type="button" disabled={busy} onClick={onDelete}
        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50/70 px-2.5 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-100 disabled:opacity-50">
        <Trash2 className="h-3.5 w-3.5" /> Eliminar hito
      </button>
    </div>
  );
}
