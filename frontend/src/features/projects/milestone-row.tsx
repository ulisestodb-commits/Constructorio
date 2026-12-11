"use client";

import { useEffect, useRef, useState } from "react";
import { Calendar, Check, Pencil, X } from "lucide-react";
import { MilestoneEditDrawer } from "@/features/projects/milestone-edit-drawer";
import {
  formatShortDateEs,
  MILESTONE_STATUS_META,
  VALIDATION_TYPE_LABELS,
} from "@/features/projects/status-badges";
import type { MilestoneItem, MilestoneUpdatePayload } from "@/lib/types";

interface MilestoneRowProps {
  milestone: MilestoneItem;
  stepNumber: number;
  allMilestones: MilestoneItem[];
  busy: boolean;
  subtle?: boolean;
  onUpdate: (milestoneId: string, payload: MilestoneUpdatePayload) => Promise<void>;
  onDelete: (milestoneId: string) => Promise<void>;
}

export function MilestoneRow({
  milestone, stepNumber, allMilestones, busy, subtle = false, onUpdate, onDelete,
}: MilestoneRowProps) {
  const [editing, setEditing] = useState(false);
  const initialPct = Math.round(milestone.progress_percentage ?? (milestone.status === "completed" ? 100 : 0));
  const [pct, setPct] = useState(initialPct);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const others = allMilestones.filter((m) => m.id !== milestone.id);

  useEffect(() => () => { if (debounceRef.current) clearTimeout(debounceRef.current); }, []);

  function commitPct(nextVal: number) {
    if (debounceRef.current) { clearTimeout(debounceRef.current); debounceRef.current = null; }
    const clamped = Number.isFinite(nextVal) ? Math.min(100, Math.max(0, Math.round(nextVal))) : initialPct;
    setPct(clamped);
    if (clamped !== initialPct) void onUpdate(milestone.id, { progress_percentage: clamped });
  }

  function schedulePct(nextVal: number) {
    const clamped = Number.isFinite(nextVal) ? Math.min(100, Math.max(0, Math.round(nextVal))) : 0;
    setPct(clamped);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      if (clamped !== initialPct) void onUpdate(milestone.id, { progress_percentage: clamped });
    }, 350);
  }

  return (
    <div className={`rounded-xl border border-[#E7E5E4] p-4 shadow-2xs transition hover:border-stone-300 ${
      subtle ? "bg-[#FAFAF9]/80" : "bg-white"
    }`}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <MilestoneInfoBlock milestone={milestone} stepNumber={stepNumber} busy={busy} onUpdate={onUpdate} />
        <MilestoneProgressControls
          milestone={milestone} pct={pct} busy={busy} editing={editing}
          onDraftPct={schedulePct} onCommitPct={commitPct} onToggleEdit={() => setEditing((v) => !v)}
        />
      </div>
      {editing ? (
        <MilestoneEditDrawer
          milestone={milestone} others={others} busy={busy}
          onUpdate={onUpdate} onDelete={() => void onDelete(milestone.id)}
        />
      ) : null}
    </div>
  );
}

function MilestoneInfoBlock({
  milestone, stepNumber, busy, onUpdate,
}: {
  milestone: MilestoneItem; stepNumber: number; busy: boolean;
  onUpdate: (id: string, p: MilestoneUpdatePayload) => Promise<void>;
}) {
  const statusMeta = MILESTONE_STATUS_META[milestone.status];
  const initialCompleted = (milestone.completed_at ?? milestone.projected_date).slice(0, 10);
  const [completedDate, setCompletedDate] = useState(initialCompleted);

  const stepStyle =
    milestone.status === "completed"
      ? "bg-emerald-100 text-emerald-700"
      : milestone.status === "in_progress"
        ? "bg-[#FFF7ED] text-[#C2410C] ring-1 ring-orange-200"
        : "bg-stone-100 text-stone-500";

  return (
    <div className="flex min-w-0 flex-1 items-start gap-3">
      <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${stepStyle}`}>
        {milestone.status === "completed" ? <Check className="h-4 w-4" /> : stepNumber}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-sm font-semibold text-[#1C1917]">{milestone.name}</h4>
          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.className}`}>
            {statusMeta.label}
          </span>
          <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-500">
            {VALIDATION_TYPE_LABELS[milestone.validation_type]}
          </span>
          <MilestoneDelayBadge milestone={milestone} />
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-500">
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3 w-3 text-stone-400" />
            Planificada: <strong className="font-medium text-stone-700">{formatShortDateEs(milestone.planned_date)}</strong>
          </span>
          {milestone.status === "completed" ? (
            <label className="inline-flex items-center gap-1.5">
              <span>Real:</span>
              <input
                type="date" disabled={busy} aria-label={`Fecha real de ${milestone.name}`}
                value={completedDate}
                onChange={(e) => {
                  const next = e.target.value;
                  setCompletedDate(next);
                  if (next && next !== initialCompleted) void onUpdate(milestone.id, { completed_at: next });
                }}
                className="rounded-md border border-emerald-200 bg-emerald-50/50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 outline-none focus:border-[#C2410C]"
              />
            </label>
          ) : (
            <span>
              Proyectada: <strong className="font-medium text-[#1C1917]">{formatShortDateEs(milestone.projected_date)}</strong>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function MilestoneDelayBadge({ milestone }: { milestone: MilestoneItem }) {
  if (milestone.delay_days > 0) {
    return (
      <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700">
        Atraso +{milestone.delay_days}d
      </span>
    );
  }
  if (milestone.inherited_delay_days > 0) {
    return (
      <span className="rounded-full border border-stone-200 bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-600">
        Reprogramado +{milestone.inherited_delay_days}d
      </span>
    );
  }
  return null;
}

function MilestoneProgressControls({
  milestone, pct, busy, editing, onDraftPct, onCommitPct, onToggleEdit,
}: {
  milestone: MilestoneItem; pct: number; busy: boolean; editing: boolean;
  onDraftPct: (v: number) => void; onCommitPct: (v: number) => void; onToggleEdit: () => void;
}) {
  const accent = pct >= 100 ? "accent-emerald-600" : "accent-[#C2410C]";
  return (
    <div className="flex items-center gap-2.5 pl-11 lg:w-72 lg:shrink-0 lg:justify-end lg:pl-0">
      <input
        type="range" min={0} max={100} step={5} disabled={busy} value={pct}
        aria-label={`Barra de avance de ${milestone.name}`}
        onChange={(e) => onDraftPct(Number(e.target.value))}
        className={`h-2 flex-1 cursor-pointer lg:w-28 lg:flex-none ${accent}`}
      />
      <div className="flex items-center gap-0.5">
        <input
          type="number" min={0} max={100} disabled={busy} value={pct}
          aria-label={`Porcentaje de avance de ${milestone.name}`}
          onChange={(e) => onDraftPct(Number(e.target.value))}
          onBlur={(e) => onCommitPct(Number(e.target.value))}
          onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
          className="w-12 rounded-lg border border-stone-300 bg-white px-1.5 py-1 text-right text-xs font-semibold text-[#1C1917] outline-none focus:border-[#C2410C]"
        />
        <span className="text-[11px] font-medium text-stone-500">%</span>
      </div>
      <button type="button" onClick={onToggleEdit} title={editing ? "Cerrar edición" : "Editar hito"}
        className={`rounded-lg border p-1.5 transition ${
          editing ? "border-[#C2410C] bg-[#FFF7ED] text-[#C2410C]" : "border-[#E7E5E4] text-stone-400 hover:border-stone-300 hover:text-[#1C1917]"
        }`}>
        {editing ? <X className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}
