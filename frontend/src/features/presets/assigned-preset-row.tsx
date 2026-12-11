"use client";

import { useState } from "react";
import { Check, Eye, EyeOff, Pencil, Trash2, X } from "lucide-react";
import { PRESET_CATEGORY_LABELS, PRESET_UNIT_LABELS } from "@/features/presets/presets-api";
import { formatMaterialLabel } from "@/lib/material-labels";
import type {
  MaterialCalculationResult,
  PresetCategory,
  PresetUnit,
  ProjectPresetItem,
  ProjectPresetUpdatePayload,
} from "@/lib/types";

interface AssignedPresetRowProps {
  item: ProjectPresetItem;
  category: PresetCategory | null;
  standardWaste: number | null;
  busy: boolean;
  onUpdate: (itemId: string, payload: ProjectPresetUpdatePayload) => Promise<void>;
  onDelete: (itemId: string) => Promise<void>;
}

function formatUnit(unit: string | null): string {
  if (unit && unit in PRESET_UNIT_LABELS) return PRESET_UNIT_LABELS[unit as PresetUnit];
  return unit ?? "";
}

export function AssignedPresetRow({
  item, category, standardWaste, busy, onUpdate, onDelete,
}: AssignedPresetRowProps) {
  const [editing, setEditing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [qty, setQty] = useState(String(item.estimated_quantity));
  const [waste, setWaste] = useState(
    item.custom_waste_percentage !== null ? String(item.custom_waste_percentage) : ""
  );
  const unitLabel = formatUnit(item.preset_unit);
  const fallbackWaste = standardWaste ?? item.effective_waste_percentage ?? 0;

  function handleSave() {
    const parsedQty = Number(qty);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) return;
    setEditing(false);
    void onUpdate(item.id, {
      estimated_quantity: parsedQty,
      custom_waste_percentage: waste.trim() === "" ? null : Number(waste),
    });
  }

  return (
    <>
      <tr className="border-t border-slate-100 text-xs text-slate-700">
        <td className="px-3 py-3 font-medium text-[#1C1917]">{item.preset_name ?? "Receta"}</td>
        <td className="px-3 py-3 text-slate-500">
          {category ? PRESET_CATEGORY_LABELS[category] : "-"}
        </td>
        <QuantityCell
          editing={editing} qty={qty} unitLabel={unitLabel}
          estimated={item.estimated_quantity} onQty={setQty}
        />
        <WasteCell
          editing={editing} waste={waste} fallbackWaste={fallbackWaste}
          effectiveWaste={item.effective_waste_percentage} onWaste={setWaste}
        />
        <RowActions
          editing={editing} expanded={expanded} busy={busy}
          hasMaterials={Boolean(item.calculated_materials)}
          onToggleExpand={() => setExpanded((v) => !v)}
          onEdit={() => setEditing(true)} onCancel={() => setEditing(false)}
          onSave={handleSave} onDelete={() => void onDelete(item.id)}
        />
      </tr>
      {expanded && item.calculated_materials ? (
        <tr className="border-t border-slate-100 bg-[#FAFAF9]/70">
          <td colSpan={5} className="px-4 py-3">
            <CalculatedMaterialsPreview
              calc={item.calculated_materials} unitLabel={unitLabel}
              quantity={item.estimated_quantity}
            />
          </td>
        </tr>
      ) : null}
    </>
  );
}

function CalculatedMaterialsPreview({
  calc, unitLabel, quantity,
}: {
  calc: MaterialCalculationResult; unitLabel: string; quantity: number;
}) {
  return (
    <div className="space-y-1.5 text-xs">
      <p className="font-semibold text-[#1C1917]">
        Insumos totales calculados para {quantity} {unitLabel} (desperdicio {calc.waste_percentage}%):
      </p>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-slate-600">
        {Object.entries(calc.materials).map(([key, vals]) => {
          const steel = calc.steel_bars_12m[key];
          const mesh = calc.mesh_panels?.[key];
          const extra = steel
            ? ` · ${steel.commercial_bars_12m} barras 12 m`
            : mesh
              ? ` · ${mesh.commercial_panels} paneles (2,40x6m)`
              : "";
          return (
            <span key={key}>
              {formatMaterialLabel(key)}:{" "}
              <strong className="text-[#1C1917]">{vals.gross_quantity}</strong>
              {extra ? <span className="font-medium text-[#C2410C]">{extra}</span> : null}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function QuantityCell(p: {
  editing: boolean; qty: string; unitLabel: string; estimated: number; onQty: (v: string) => void;
}) {
  if (!p.editing) {
    return (
      <td className="px-3 py-3 font-medium text-[#1C1917] whitespace-nowrap">
        {p.estimated} {p.unitLabel}
      </td>
    );
  }
  return (
    <td className="px-3 py-3">
      <div className="inline-flex items-center gap-1.5">
        <input type="number" step="0.01" min="0.01" value={p.qty} onChange={(e) => p.onQty(e.target.value)}
          className="w-20 rounded border border-slate-300 px-2 py-1 text-xs outline-none focus:border-[#C2410C]" />
        <span className="text-slate-500">{p.unitLabel}</span>
      </div>
    </td>
  );
}

function WasteCell(p: {
  editing: boolean; waste: string; fallbackWaste: number;
  effectiveWaste: number | null; onWaste: (v: string) => void;
}) {
  if (p.editing) {
    return (
      <td className="px-3 py-3">
        <input type="number" step="0.1" min="0" max="100" value={p.waste}
          placeholder={`${p.fallbackWaste}%`} onChange={(e) => p.onWaste(e.target.value)}
          className="w-24 rounded border border-slate-300 px-2 py-1 text-xs outline-none focus:border-[#C2410C]" />
      </td>
    );
  }
  return (
    <td className="px-3 py-3 font-semibold text-[#C2410C]">
      {p.effectiveWaste ?? p.fallbackWaste}%
    </td>
  );
}

function RowActions(p: {
  editing: boolean; expanded: boolean; busy: boolean; hasMaterials: boolean;
  onToggleExpand: () => void; onEdit: () => void; onCancel: () => void;
  onSave: () => void; onDelete: () => void;
}) {
  if (p.editing) {
    return (
      <td className="px-3 py-3 text-right whitespace-nowrap">
        <button type="button" disabled={p.busy} onClick={p.onSave} title="Guardar"
          className="mr-1 rounded p-1.5 text-emerald-600 hover:bg-emerald-50"><Check className="h-4 w-4" /></button>
        <button type="button" onClick={p.onCancel} title="Cancelar"
          className="rounded p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
      </td>
    );
  }
  return (
    <td className="px-3 py-3 text-right whitespace-nowrap">
      {p.hasMaterials ? (
        <button type="button" onClick={p.onToggleExpand} title="Ver insumos calculados"
          className="mr-1 rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#C2410C]">
          {p.expanded ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      ) : null}
      <button type="button" disabled={p.busy} onClick={p.onEdit} title="Editar"
        className="mr-1 rounded p-1.5 text-[#C2410C] hover:bg-[#FFF7ED] disabled:opacity-40"><Pencil className="h-4 w-4" /></button>
      <button type="button" disabled={p.busy} onClick={p.onDelete} title="Quitar"
        className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-40">
        <Trash2 className="h-3.5 w-3.5" /> Quitar
      </button>
    </td>
  );
}
