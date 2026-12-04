"use client";

import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import {
  groupPresetsByCategory,
  PRESET_CATEGORY_LABELS,
  PRESET_CATEGORY_ORDER,
} from "@/features/presets/presets-api";
import type { PresetItem, ProjectPresetCreatePayload } from "@/lib/types";

interface AssignPresetFormProps {
  presets: PresetItem[];
  assignedPresetIds: Set<string>;
  busy: boolean;
  onAssign: (payload: ProjectPresetCreatePayload) => Promise<void>;
}

export function AssignPresetForm({
  presets, assignedPresetIds, busy, onAssign,
}: AssignPresetFormProps) {
  const available = presets.filter((p) => !assignedPresetIds.has(p.id));
  const grouped = groupPresetsByCategory(available);
  const [presetId, setPresetId] = useState("");
  const [quantity, setQuantity] = useState("25");
  const [customWaste, setCustomWaste] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const chosenId = presetId || available[0]?.id || "";
    if (!chosenId) return;
    await onAssign({
      preset_id: chosenId,
      estimated_quantity: Number(quantity),
      custom_waste_percentage: customWaste.trim() === "" ? null : Number(customWaste),
    });
    setPresetId("");
    setCustomWaste("");
  }

  return (
    <form onSubmit={handleSubmit}
      className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-12 sm:items-end">
      <PresetGroupedSelect available={available} grouped={grouped} value={presetId} busy={busy} onChange={setPresetId} />
      <AssignInputs quantity={quantity} customWaste={customWaste} busy={busy || !available.length}
        onQuantity={setQuantity} onWaste={setCustomWaste} />
    </form>
  );
}

function PresetGroupedSelect({
  available, grouped, value, busy, onChange,
}: {
  available: PresetItem[]; grouped: Record<PresetItem["category"], PresetItem[]>;
  value: string; busy: boolean; onChange: (v: string) => void;
}) {
  return (
    <div className="sm:col-span-5">
      <label className="mb-1 block text-xs font-medium text-slate-600">Asignar receta del catálogo</label>
      <select value={value || available[0]?.id || ""} onChange={(e) => onChange(e.target.value)}
        disabled={!available.length || busy}
        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#218C90]">
        {!available.length ? <option value="">Todas las recetas ya están asignadas</option> : null}
        {PRESET_CATEGORY_ORDER.map((cat) =>
          grouped[cat].length ? (
            <optgroup key={cat} label={PRESET_CATEGORY_LABELS[cat]}>
              {grouped[cat].map((p) => <option key={p.id} value={p.id}>{p.name} ({p.unit})</option>)}
            </optgroup>
          ) : null
        )}
      </select>
    </div>
  );
}

function AssignInputs(
  { quantity, customWaste, busy, onQuantity, onWaste }:
  { quantity: string; customWaste: string; busy: boolean; onQuantity: (v: string) => void; onWaste: (v: string) => void }
) {
  return (
    <>
      <div className="sm:col-span-3">
        <label className="mb-1 block text-xs font-medium text-slate-600">Cantidad estimada</label>
        <input type="number" step="0.01" min="0.01" required value={quantity}
          onChange={(e) => onQuantity(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs outline-none focus:border-[#218C90]" />
      </div>
      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs font-medium text-slate-600">Desp. custom (%)</label>
        <input type="number" step="0.1" min="0" max="100" value={customWaste} placeholder="Default"
          onChange={(e) => onWaste(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs outline-none focus:border-[#218C90]" />
      </div>
      <button type="submit" disabled={busy}
        className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#218C90] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1b7477] disabled:opacity-60 sm:col-span-2">
        <Plus className="h-3.5 w-3.5" /> Asignar
      </button>
    </>
  );
}
