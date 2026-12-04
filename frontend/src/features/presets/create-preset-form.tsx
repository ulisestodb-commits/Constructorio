"use client";

import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  createPreset,
  PRESET_CATEGORY_LABELS,
  PRESET_CATEGORY_ORDER,
} from "@/features/presets/presets-api";
import type { PresetCategory, PresetItem, PresetUnit } from "@/lib/types";

interface MaterialDraft {
  key: string;
  qty: string;
}

export function CreatePresetForm({ onCreated }: { onCreated: (preset: PresetItem) => void }) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<PresetCategory>("masonry");
  const [unit, setUnit] = useState<PresetUnit>("m2");
  const [waste, setWaste] = useState("5");
  const [rows, setRows] = useState<MaterialDraft[]>([{ key: "cemento_bolsas_50kg", qty: "0.2" }]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const materials = Object.fromEntries(rows.filter((r) => r.key.trim()).map((r) => [r.key.trim(), Number(r.qty)]));
    setSaving(true);
    try {
      onCreated(await createPreset({
        name: name.trim(), category, unit, base_consumption_json: materials, waste_percentage: Number(waste),
      }));
      setName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear el preset.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <h3 className="text-sm font-semibold text-[#16273E]">Crear Preset Personalizado del Estudio</h3>
      <PresetMetaInputs name={name} category={category} unit={unit} waste={waste}
        onName={setName} onCategory={setCategory} onUnit={setUnit} onWaste={setWaste} />
      <MaterialDraftList rows={rows} onChange={setRows} />
      {error ? <p className="rounded bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}
      <button type="submit" disabled={saving}
        className="rounded-lg bg-[#16273E] px-4 py-2 text-xs font-medium text-white hover:bg-[#1f3656] disabled:opacity-60">
        {saving ? "Guardando..." : "Guardar preset en catálogo"}
      </button>
    </form>
  );
}

function PresetMetaInputs(p: {
  name: string; category: PresetCategory; unit: PresetUnit; waste: string;
  onName: (v: string) => void; onCategory: (v: PresetCategory) => void;
  onUnit: (v: PresetUnit) => void; onWaste: (v: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
      <input type="text" required minLength={2} value={p.name} onChange={(e) => p.onName(e.target.value)}
        placeholder="Nombre de la receta"
        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs outline-none focus:border-[#218C90]" />
      <select value={p.category} onChange={(e) => p.onCategory(e.target.value as PresetCategory)}
        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#218C90]">
        {PRESET_CATEGORY_ORDER.map((c) => (
          <option key={c} value={c}>{PRESET_CATEGORY_LABELS[c]}</option>
        ))}
      </select>
      <select value={p.unit} onChange={(e) => p.onUnit(e.target.value as PresetUnit)}
        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#218C90]">
        <option value="m2">m²</option><option value="m3">m³</option><option value="ml">ml</option>
      </select>
      <input type="number" step="0.1" min="0" max="100" required value={p.waste}
        onChange={(e) => p.onWaste(e.target.value)} placeholder="Desperdicio %"
        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs outline-none focus:border-[#218C90]" />
    </div>
  );
}

function MaterialDraftList({ rows, onChange }: { rows: MaterialDraft[]; onChange: (r: MaterialDraft[]) => void }) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-slate-600">Consumo base por unidad</p>
      {rows.map((row, idx) => (
        <div key={idx} className="flex items-center gap-2">
          <input type="text" required value={row.key} placeholder="Ej. acero_10mm_ml"
            onChange={(e) => onChange(rows.map((r, i) => (i === idx ? { ...r, key: e.target.value } : r)))}
            className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs outline-none focus:border-[#218C90]" />
          <input type="number" step="0.001" min="0" required value={row.qty}
            onChange={(e) => onChange(rows.map((r, i) => (i === idx ? { ...r, qty: e.target.value } : r)))}
            className="w-28 rounded-lg border border-slate-300 px-3 py-1.5 text-xs outline-none focus:border-[#218C90]" />
          {rows.length > 1 ? (
            <button type="button" onClick={() => onChange(rows.filter((_, i) => i !== idx))}
              className="rounded p-1 text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
          ) : null}
        </div>
      ))}
      <button type="button" onClick={() => onChange([...rows, { key: "", qty: "1" }])}
        className="inline-flex items-center gap-1 text-xs font-medium text-[#218C90] hover:underline">
        <Plus className="h-3.5 w-3.5" /> Agregar insumo
      </button>
    </div>
  );
}
