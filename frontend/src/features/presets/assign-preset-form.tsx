"use client";

import { useState, type FormEvent } from "react";
import { Eye, EyeOff, Plus } from "lucide-react";
import {
  groupPresetsByCategory,
  PRESET_CATEGORY_LABELS,
  PRESET_CATEGORY_ORDER,
  PRESET_UNIT_LABELS,
} from "@/features/presets/presets-api";
import { formatMaterialLabel } from "@/lib/material-labels";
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
  const [inspecting, setInspecting] = useState(false);
  const selectedPreset = available.find((p) => p.id === (presetId || available[0]?.id));

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPreset) return;
    await onAssign({
      preset_id: selectedPreset.id,
      estimated_quantity: Number(quantity),
      custom_waste_percentage: customWaste.trim() === "" ? null : Number(customWaste),
    });
    setPresetId("");
    setCustomWaste("");
  }

  return (
    <form onSubmit={handleSubmit}
      className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
        <PresetGroupedSelect
          available={available} grouped={grouped}
          value={selectedPreset?.id ?? ""} busy={busy}
          inspecting={inspecting} onToggleInspect={() => setInspecting((v) => !v)}
          onChange={setPresetId}
        />
        <AssignInputs
          quantity={quantity} customWaste={customWaste} busy={busy || !available.length}
          unitLabel={selectedPreset ? PRESET_UNIT_LABELS[selectedPreset.unit] : "u."}
          standardWaste={selectedPreset?.waste_percentage ?? null}
          onQuantity={setQuantity} onWaste={setCustomWaste}
        />
      </div>
      {inspecting && selectedPreset ? (
        <div className="rounded-lg border border-slate-100 bg-[#F4F7F9] px-3 py-2 text-xs text-slate-600">
          <p className="mb-1 font-semibold text-[#16273E]">
            Consumo base por cada 1 {PRESET_UNIT_LABELS[selectedPreset.unit]} ({selectedPreset.name}):
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {Object.entries(selectedPreset.base_consumption_json).map(([k, v]) => (
              <span key={k}>{formatMaterialLabel(k)}: <strong className="text-[#16273E]">{v}</strong></span>
            ))}
          </div>
        </div>
      ) : null}
    </form>
  );
}

function PresetGroupedSelect({
  available, grouped, value, busy, inspecting, onToggleInspect, onChange,
}: {
  available: PresetItem[]; grouped: Record<PresetItem["category"], PresetItem[]>;
  value: string; busy: boolean; inspecting: boolean;
  onToggleInspect: () => void; onChange: (v: string) => void;
}) {
  return (
    <div className="sm:col-span-5">
      <label className="mb-1 block text-xs font-medium text-slate-600">Asignar receta del catálogo</label>
      <div className="flex items-center gap-1.5">
        <select value={value} onChange={(e) => onChange(e.target.value)}
          disabled={!available.length || busy}
          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#218C90]">
          {!available.length ? <option value="">Todas las recetas ya están asignadas</option> : null}
          {PRESET_CATEGORY_ORDER.map((cat) =>
            grouped[cat].length ? (
              <optgroup key={cat} label={PRESET_CATEGORY_LABELS[cat]}>
                {grouped[cat].map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({PRESET_UNIT_LABELS[p.unit]})
                  </option>
                ))}
              </optgroup>
            ) : null
          )}
        </select>
        <button type="button" disabled={!available.length} onClick={onToggleInspect}
          title="Ver insumos de la receta"
          className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-[#218C90] disabled:opacity-40">
          {inspecting ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

function AssignInputs(p: {
  quantity: string; customWaste: string; busy: boolean; unitLabel: string;
  standardWaste: number | null; onQuantity: (v: string) => void; onWaste: (v: string) => void;
}) {
  const wastePlaceholder = p.standardWaste !== null ? `${p.standardWaste}% (estándar)` : "%";
  return (
    <>
      <div className="sm:col-span-3">
        <label className="mb-1 block text-xs font-medium text-slate-600">
          Cantidad en {p.unitLabel}
        </label>
        <input type="number" step="0.01" min="0.01" required value={p.quantity}
          onChange={(e) => p.onQuantity(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs outline-none focus:border-[#218C90]" />
      </div>
      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs font-medium text-slate-600">Desperdicio (%)</label>
        <input type="number" step="0.1" min="0" max="100" value={p.customWaste}
          placeholder={wastePlaceholder} onChange={(e) => p.onWaste(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs outline-none focus:border-[#218C90]" />
      </div>
      <button type="submit" disabled={p.busy}
        className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#218C90] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1b7477] disabled:opacity-60 sm:col-span-2">
        <Plus className="h-3.5 w-3.5" /> {p.busy ? "Asignando..." : "Asignar"}
      </button>
    </>
  );
}
