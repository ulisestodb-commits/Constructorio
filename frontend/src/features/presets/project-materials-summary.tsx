import { formatMaterialLabel } from "@/lib/material-labels";
import type { ProjectMaterialsSummary } from "@/lib/types";

export function ProjectMaterialsSummaryCard({
  summary,
}: {
  summary?: ProjectMaterialsSummary;
}) {
  const entries = Object.entries(summary?.totals ?? {});
  if (!entries.length) return null;

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div>
        <h3 className="text-sm font-semibold text-[#16273E]">
          Resumen consolidado de materiales proyectados
        </h3>
        <p className="text-xs text-slate-500">
          Totales estimados para el 100% de las recetas asignadas a la obra.
        </p>
      </div>
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F4F7F9] text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">Insumo</th>
              <th className="px-3 py-2 text-right">Neto</th>
              <th className="px-3 py-2 text-right">Con desperdicio</th>
              <th className="px-3 py-2 text-right">Presentación comercial</th>
            </tr>
          </thead>
          <tbody>
            {entries.map(([key, item]) => {
              const steel = summary?.steel_bars_12m[key];
              const mesh = summary?.mesh_panels?.[key];
              return (
                <tr key={key} className="border-t border-slate-100 text-slate-700">
                  <td className="px-3 py-2 font-medium text-[#16273E]">
                    {formatMaterialLabel(key)}
                  </td>
                  <td className="px-3 py-2 text-right">{item.net_quantity}</td>
                  <td className="px-3 py-2 text-right font-semibold text-[#16273E]">
                    {item.gross_quantity}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {steel ? (
                      <span className="rounded-full bg-teal-50 px-2.5 py-0.5 font-semibold text-[#218C90]">
                        {steel.commercial_bars_12m} barras de {steel.bar_length_m} m
                      </span>
                    ) : mesh ? (
                      <span className="rounded-full bg-teal-50 px-2.5 py-0.5 font-semibold text-[#218C90]">
                        {mesh.commercial_panels} paneles (2,40x6m)
                      </span>
                    ) : (
                      <span className="text-slate-400">-</span>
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
