"use client";

import { useState, type FormEvent } from "react";
import { Eye, EyeOff, Pencil, RotateCcw } from "lucide-react";
import { MaterialDraftList, type MaterialDraft } from "@/features/presets/create-preset-form";
import {
  groupPresetsByCategory,
  PRESET_CATEGORY_LABELS,
  PRESET_CATEGORY_ORDER,
  PRESET_UNIT_LABELS,
  restoreDefaultPresets,
  updatePreset,
} from "@/features/presets/presets-api";
import { formatMaterialLabel } from "@/lib/material-labels";
import type { PresetItem } from "@/lib/types";

interface PresetCatalogSectionProps {
  presets: PresetItem[];
  onCatalogReplaced: (presets: PresetItem[]) => void;
  onPresetUpdated: (preset: PresetItem) => void;
}

export function PresetCatalogSection({
  presets, onCatalogReplaced, onPresetUpdated,
}: PresetCatalogSectionProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const grouped = groupPresetsByCategory(presets);

  async function handleRestore() {
    if (!window.confirm("¿Restaurar las recetas estándar del estudio? Las recetas modificadas volverán a sus consumos base.")) {
      return;
    }
    setError(null);
    setRestoring(true);
    try {
      onCatalogReplaced(await restoreDefaultPresets());
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron restaurar las recetas.");
    } finally {
      setRestoring(false);
    }
  }

  return (
    <section className="space-y-4 rounded-xl border border-[#E7E5E4] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[#1C1917]">
          Catálogo de recetas del estudio ({presets.length})
        </h3>
        <button type="button" disabled={restoring} onClick={() => void handleRestore()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7E5E4] px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-[#1C1917] disabled:opacity-50">
          <RotateCcw className="h-3.5 w-3.5" />
          {restoring ? "Restaurando..." : "Restaurar recetas estándar"}
        </button>
      </div>
      {error ? <p className="rounded bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}
      <div className="space-y-4">
        {PRESET_CATEGORY_ORDER.map((category) =>
          grouped[category].length ? (
            <div key={category} className="space-y-1">
              <h4 className="border-b border-slate-100 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {PRESET_CATEGORY_LABELS[category]}
              </h4>
              <div className="divide-y divide-slate-100">
                {grouped[category].map((preset) => (
                  <CatalogPresetRow
                    key={preset.id} preset={preset}
                    expanded={expandedId === preset.id} editing={editingId === preset.id}
                    onToggleExpand={() => setExpandedId((id) => (id === preset.id ? null : preset.id))}
                    onStartEdit={() => setEditingId(preset.id)} onCancelEdit={() => setEditingId(null)}
                    onSaved={(updated) => { onPresetUpdated(updated); setEditingId(null); }}
                  />
                ))}
              </div>
            </div>
          ) : null
        )}
      </div>
    </section>
  );
}

function CatalogPresetRow({
  preset, expanded, editing, onToggleExpand, onStartEdit, onCancelEdit, onSaved,
}: {
  preset: PresetItem; expanded: boolean; editing: boolean;
  onToggleExpand: () => void; onStartEdit: () => void;
  onCancelEdit: () => void; onSaved: (preset: PresetItem) => void;
}) {
  return (
    <div className="py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div>
          <span className="font-medium text-[#1C1917]">{preset.name}</span>{" "}
          <span className="rounded bg-[#FAFAF9] px-1.5 py-0.5 text-[11px] text-slate-600">
            {PRESET_UNIT_LABELS[preset.unit]}
          </span>{" "}
          <span className="text-slate-500">Desp. {preset.waste_percentage}%</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={onToggleExpand} title="Ver insumos"
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-[#C2410C]">
            {expanded ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
          <button type="button" onClick={editing ? onCancelEdit : onStartEdit}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#C2410C] hover:bg-[#FFF7ED]">
            <Pencil className="h-3.5 w-3.5" /> {editing ? "Cerrar" : "Editar"}
          </button>
        </div>
      </div>
      {expanded && !editing ? <PresetMaterialsPreview preset={preset} /> : null}
      {editing ? (
        <EditPresetInlineForm preset={preset} onCancel={onCancelEdit} onSaved={onSaved} />
      ) : null}
    </div>
  );
}

function PresetMaterialsPreview({ preset }: { preset: PresetItem }) {
  return (
    <div className="mt-2 rounded-lg bg-[#FAFAF9] px-3 py-2 text-xs text-slate-600">
      <p className="mb-1 font-semibold text-[#1C1917]">
        Consumo base por cada 1 {PRESET_UNIT_LABELS[preset.unit]}
      </p>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {Object.entries(preset.base_consumption_json).map(([key, qty]) => (
          <span key={key}>
            {formatMaterialLabel(key)}: <strong className="text-[#1C1917]">{qty}</strong>
          </span>
        ))}
      </div>
    </div>
  );
}

function EditPresetInlineForm({
  preset, onCancel, onSaved,
}: {
  preset: PresetItem; onCancel: () => void; onSaved: (preset: PresetItem) => void;
}) {
  const [name, setName] = useState(preset.name);
  const [waste, setWaste] = useState(String(preset.waste_percentage));
  const [rows, setRows] = useState<MaterialDraft[]>(() =>
    Object.entries(preset.base_consumption_json).map(([key, qty]) => ({ key, qty: String(qty) }))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const materials = Object.fromEntries(
      rows.filter((r) => r.key.trim()).map((r) => [r.key.trim(), Number(r.qty)])
    );
    setSaving(true);
    try {
      const updated = await updatePreset(preset.id, {
        name: name.trim(), waste_percentage: Number(waste), base_consumption_json: materials,
      });
      onSaved(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar la receta.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 space-y-3 rounded-lg border border-[#E7E5E4] bg-[#FAFAF9]/60 p-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Nombre de la receta</label>
          <input type="text" required minLength={2} value={name} onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-[#C2410C]" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Desperdicio (%)</label>
          <input type="number" step="0.1" min="0" max="100" required value={waste} onChange={(e) => setWaste(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-[#C2410C]" />
        </div>
      </div>
      <MaterialDraftList rows={rows} onChange={setRows} />
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
      <div className="flex items-center gap-2">
        <button type="submit" disabled={saving}
          className="rounded-lg bg-[#1C1917] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1f3656] disabled:opacity-60">
          {saving ? "Guardando..." : "Guardar cambios"}
        </button>
        <button type="button" onClick={onCancel} className="rounded-lg px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-200">
          Cancelar
        </button>
      </div>
    </form>
  );
}
