import { formatMaterialLabel } from "@/lib/material-labels";
import type { CalculatedMaterialBreakdown, ProjectMaterialsSummary } from "@/lib/types";

function resolveCommercialLabel(
  key: string,
  item: CalculatedMaterialBreakdown,
  summary?: ProjectMaterialsSummary
): string {
  if (item.commercial_presentation && item.commercial_presentation !== "-") {
    return item.commercial_presentation;
  }
  const steel = summary?.steel_bars_12m[key];
  if (steel) return `${steel.commercial_bars_12m} barras (${steel.bar_length_m} m)`;
  const mesh = summary?.mesh_panels?.[key];
  if (mesh) return `${mesh.commercial_panels} paneles (2,40x6 m)`;
  return "-";
}

export function ProjectMaterialsSummaryCard({
  summary,
}: {
  summary?: ProjectMaterialsSummary;
}) {
  const entries = Object.entries(summary?.totals ?? {});
  if (!entries.length) return null;

  return (
    <section className="space-y-3 rounded-xl border border-[#E7E5E4] bg-white p-5 shadow-xs">
      <div>
        <h3 className="text-sm font-semibold text-[#1C1917]">
          Resumen consolidado de materiales proyectados
        </h3>
        <p className="text-xs text-stone-500">
          Consumo estimado según avance actual vs. total de obra (100% con desperdicio incluido) y compra comercial.
        </p>
      </div>
      <div className="overflow-x-auto rounded-lg border border-[#E7E5E4]">
        <table className="w-full min-w-[600px] text-left text-xs">
          <thead className="bg-[#FAFAF9] text-[11px] font-semibold uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-3.5 py-2.5">Insumo</th>
              <th className="px-3.5 py-2.5 text-right">Consumido est.</th>
              <th className="px-3.5 py-2.5 text-right">Total obra (100%)</th>
              <th className="px-3.5 py-2.5 text-right">Presentación comercial</th>
            </tr>
          </thead>
          <tbody>
            {entries.map(([key, item]) => {
              const consumedQty = item.consumed_quantity ?? 0;
              const consumedPct = Math.max(0, Math.min(100, item.consumed_percentage ?? 0));
              const commercial = resolveCommercialLabel(key, item, summary);
              return (
                <tr key={key} className="border-t border-stone-100 text-stone-700 hover:bg-[#FAFAF9]/60">
                  <td className="px-3.5 py-2.5 font-medium text-[#1C1917]">
                    {formatMaterialLabel(key)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right">
                    <div className="ml-auto flex max-w-[140px] flex-col items-end gap-1">
                      <span className="font-medium text-[#1C1917]">
                        {consumedQty}{" "}
                        <span className="text-[11px] font-normal text-stone-500">({consumedPct}%)</span>
                      </span>
                      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-stone-100">
                        <div
                          className="h-full rounded-full bg-[#C2410C] transition-all"
                          style={{ width: `${consumedPct}%` }}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-semibold text-[#1C1917]">
                    {item.gross_quantity}
                  </td>
                  <td className="px-3.5 py-2.5 text-right">
                    {commercial !== "-" ? (
                      <span className="rounded-full bg-[#FFF7ED] px-2.5 py-0.5 font-bold text-[#C2410C]">
                        {commercial}
                      </span>
                    ) : (
                      <span className="text-stone-400">-</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
