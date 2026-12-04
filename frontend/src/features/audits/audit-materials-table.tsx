import type { AuditMaterialsSummary, SteelBarRequirement } from "@/lib/types";

function formatMaterialName(key: string): string {
  const words = key.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function AuditMaterialsTable({ materials }: { materials: AuditMaterialsSummary }) {
  const entries = Object.entries(materials.totals);
  if (!entries.length) {
    return (
      <p className="rounded-lg bg-[#F4F7F9] px-3 py-2 text-xs text-slate-500">
        Sin consumo teórico justificado en esta auditoría (avance delta {materials.progress_delta_percentage}%).
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-slate-600">
        Materiales teóricos justificados (avance del intervalo: +{materials.progress_delta_percentage}%)
      </p>
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full text-left text-xs">
          <MaterialsTableHead />
          <tbody>
            {entries.map(([key, item]) => (
              <MaterialRow
                key={key}
                label={formatMaterialName(key)}
                net={item.net_quantity}
                gross={item.gross_quantity}
                steel={materials.steel_bars_12m[key]}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function MaterialsTableHead() {
  return (
    <thead className="bg-[#F4F7F9] text-[11px] font-semibold uppercase tracking-wide text-slate-500">
      <tr>
        <th className="px-3 py-2">Insumo</th>
        <th className="px-3 py-2 text-right">Neto</th>
        <th className="px-3 py-2 text-right">Con desperdicio</th>
        <th className="px-3 py-2 text-right">Barras comerciales</th>
      </tr>
    </thead>
  );
}

function MaterialRow({
  label, net, gross, steel,
}: {
  label: string; net: number; gross: number; steel?: SteelBarRequirement;
}) {
  return (
    <tr className="border-t border-slate-100 text-slate-700">
      <td className="px-3 py-2 font-medium text-[#16273E]">{label}</td>
      <td className="px-3 py-2 text-right">{net}</td>
      <td className="px-3 py-2 text-right font-medium text-[#16273E]">{gross}</td>
      <td className="px-3 py-2 text-right">
        {steel ? (
          <span className="rounded-full bg-teal-50 px-2.5 py-0.5 font-semibold text-[#218C90]">
            {steel.commercial_bars_12m} barras de {steel.bar_length_m} m
          </span>
        ) : (
          <span className="text-slate-400">-</span>
        )}
      </td>
    </tr>
  );
}
