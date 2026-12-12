"use client";

import type { PresetCategory } from "@/lib/types";

export const OBRA_GRIS_CATEGORIES: readonly { key: PresetCategory; label: string }[] = [
  { key: "foundations", label: "Replanteo y fundaciones" },
  { key: "structure", label: "Estructura" },
  { key: "masonry", label: "Mampostería" },
  { key: "roofing", label: "Cubierta y techos" },
  { key: "subfloors", label: "Contrapisos y carpetas" },
  { key: "plastering", label: "Revoques" },
];

export function buildCategoryProgressMap(
  raw?: Record<string, number>
): Record<PresetCategory, number> {
  return OBRA_GRIS_CATEGORIES.reduce(
    (acc, item) => ({ ...acc, [item.key]: Math.round(Number(raw?.[item.key] ?? 0)) }),
    {} as Record<PresetCategory, number>
  );
}

interface CategoryProgressGridProps {
  progress: Record<PresetCategory, number>;
  disabled: boolean;
  onChange: (key: PresetCategory, value: number) => void;
}

export function CategoryProgressGrid({ progress, disabled, onChange }: CategoryProgressGridProps) {
  return (
    <div className="space-y-2 rounded-lg border border-[#E7E5E4] bg-[#FAFAF9] p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
        Avance por rubro de Obra Gris (%)
      </p>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {OBRA_GRIS_CATEGORIES.map(({ key, label }) => (
          <div key={key} className="rounded-lg border border-stone-100 bg-white px-2.5 py-2 shadow-2xs">
            <div className="mb-1 flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#1C1917]">{label}</span>
              <div className="flex items-center gap-1">
                <input
                  type="number" min={0} max={100} disabled={disabled} value={progress[key]}
                  onChange={(e) => onChange(key, Number(e.target.value))}
                  className="w-14 rounded border border-stone-300 px-1.5 py-0.5 text-right text-xs font-semibold text-[#1C1917] outline-none focus:border-[#C2410C]"
                />
                <span className="text-[11px] text-stone-500">%</span>
              </div>
            </div>
            <input
              type="range" min={0} max={100} step={5} disabled={disabled} value={progress[key]}
              onChange={(e) => onChange(key, Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer accent-[#C2410C]"
            />
          </div>
        ))}
      </div>
    </div>
  );
}
