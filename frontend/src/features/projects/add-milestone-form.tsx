"use client";

import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import type {
  MilestoneCreatePayload,
  MilestoneItem,
  MilestonePhase,
  ValidationType,
} from "@/lib/types";

interface AddMilestoneFormProps {
  milestones: MilestoneItem[];
  busy: boolean;
  onAdd: (payload: MilestoneCreatePayload) => Promise<void>;
}

export function AddMilestoneForm({ milestones, busy, onAdd }: AddMilestoneFormProps) {
  const [name, setName] = useState("");
  const [targetDay, setTargetDay] = useState("30");
  const [dependsOn, setDependsOn] = useState("");
  const [phase, setPhase] = useState<MilestonePhase>("obra_gris");
  const [validationType, setValidationType] = useState<ValidationType>("manual_checklist");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return;
    await onAdd({
      name: name.trim(), target_day: Number(targetDay),
      depends_on_milestone_id: dependsOn || null, validation_type: validationType, phase,
    });
    setName("");
  }

  return (
    <form onSubmit={handleSubmit}
      className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-12 sm:items-end">
      <div className="sm:col-span-3">
        <label className="mb-1 block text-xs font-medium text-slate-600">Nuevo hito</label>
        <input type="text" required minLength={2} value={name} onChange={(e) => setName(e.target.value)}
          placeholder="Ej. Colocación de aberturas"
          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs outline-none focus:border-[#218C90]" />
      </div>
      <AddMilestoneSelects milestones={milestones} targetDay={targetDay} dependsOn={dependsOn}
        phase={phase} validationType={validationType} busy={busy} onDay={setTargetDay}
        onDep={setDependsOn} onPhase={setPhase} onType={setValidationType} />
    </form>
  );
}

function AddMilestoneSelects(p: {
  milestones: MilestoneItem[]; targetDay: string; dependsOn: string;
  phase: MilestonePhase; validationType: ValidationType; busy: boolean;
  onDay: (v: string) => void; onDep: (v: string) => void;
  onPhase: (v: MilestonePhase) => void; onType: (v: ValidationType) => void;
}) {
  return (
    <>
      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs font-medium text-slate-600">Fase</label>
        <select value={p.phase} onChange={(e) => p.onPhase(e.target.value as MilestonePhase)}
          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#218C90]">
          <option value="obra_gris">Obra Gris</option>
          <option value="terminaciones">Terminaciones</option>
        </select>
      </div>
      <div className="sm:col-span-1">
        <label className="mb-1 block text-xs font-medium text-slate-600">Día obj.</label>
        <input type="number" min={1} max={3650} required value={p.targetDay} onChange={(e) => p.onDay(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-[#218C90]" />
      </div>
      <div className="sm:col-span-3">
        <label className="mb-1 block text-xs font-medium text-slate-600">Depende de</label>
        <select value={p.dependsOn} onChange={(e) => p.onDep(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#218C90]">
          <option value="">Sin dependencia</option>
          {p.milestones.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>
      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs font-medium text-slate-600">Validación</label>
        <select value={p.validationType} onChange={(e) => p.onType(e.target.value as ValidationType)}
          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#218C90]">
          <option value="manual_checklist">Checklist</option><option value="ai_visual">IA Visual</option>
        </select>
      </div>
      <button type="submit" disabled={p.busy}
        className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#218C90] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1b7477] disabled:opacity-60 sm:col-span-1">
        <Plus className="h-3.5 w-3.5" /> Agregar
      </button>
    </>
  );
}
