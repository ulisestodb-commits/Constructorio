"use client";

import { useState } from "react";
import { Save, Trash2 } from "lucide-react";
import type { ProjectPresetItem, ProjectPresetUpdatePayload } from "@/lib/types";

interface AssignedPresetRowProps {
  item: ProjectPresetItem;
  busy: boolean;
  onUpdate: (itemId: string, payload: ProjectPresetUpdatePayload) => Promise<void>;
  onDelete: (itemId: string) => Promise<void>;
}

export function AssignedPresetRow({ item, busy, onUpdate, onDelete }: AssignedPresetRowProps) {
  const [qty, setQty] = useState(String(item.estimated_quantity));
  const [waste, setWaste] = useState(
    item.custom_waste_percentage !== null ? String(item.custom_waste_percentage) : ""
  );

  function handleSave() {
    const parsedQty = Number(qty);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) return;
    const parsedWaste = waste.trim() === "" ? null : Number(waste);
    void onUpdate(item.id, {
      estimated_quantity: parsedQty,
      custom_waste_percentage: parsedWaste,
    });
  }

  return (
    <tr className="border-t border-slate-100 text-xs text-slate-700">
      <td className="px-3 py-3 font-medium text-[#16273E]">
        {item.preset_name ?? "Receta"} <span className="text-slate-400">({item.preset_unit ?? "-"})</span>
      </td>
      <td className="px-3 py-3">
        <input type="number" step="0.01" min="0.01" disabled={busy} value={qty}
          onChange={(e) => setQty(e.target.value)}
          className="w-24 rounded border border-slate-300 px-2 py-1 text-xs outline-none focus:border-[#218C90]" />
      </td>
      <td className="px-3 py-3">
        <input type="number" step="0.1" min="0" max="100" disabled={busy} value={waste}
          placeholder="Hereda receta" onChange={(e) => setWaste(e.target.value)}
          className="w-28 rounded border border-slate-300 px-2 py-1 text-xs outline-none focus:border-[#218C90]" />
      </td>
      <td className="px-3 py-3 font-medium text-[#218C90]">
        {item.effective_waste_percentage !== null ? `${item.effective_waste_percentage}%` : "-"}
      </td>
      <RowActions busy={busy} onSave={handleSave} onDelete={() => void onDelete(item.id)} />
    </tr>
  );
}

function RowActions({ busy, onSave, onDelete }: { busy: boolean; onSave: () => void; onDelete: () => void }) {
  return (
    <td className="px-3 py-3 text-right whitespace-nowrap">
      <button type="button" disabled={busy} onClick={onSave} title="Guardar cambios"
        className="mr-1 rounded p-1.5 text-[#218C90] hover:bg-teal-50 disabled:opacity-40">
        <Save className="h-4 w-4" />
      </button>
      <button type="button" disabled={busy} onClick={onDelete} title="Quitar receta"
        className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40">
        <Trash2 className="h-4 w-4" />
      </button>
    </td>
  );
}
