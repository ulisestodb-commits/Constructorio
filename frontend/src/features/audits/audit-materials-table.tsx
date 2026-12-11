import { formatMaterialLabel } from "@/lib/material-labels";
import type {
  AuditMaterialsSummary,
  MeshPanelRequirement,
  SteelBarRequirement,
} from "@/lib/types";

export function AuditMaterialsTable({ materials }: { materials: AuditMaterialsSummary }) {
  const entries = Object.entries(materials.totals);
  if (!entries.length) {
    return (
      <p className="rounded-lg bg-[#FAFAF9] px-3 py-2 text-xs text-stone-500">
        Sin consumo teórico justificado en esta auditoría (avance delta {materials.progress_delta_percentage}%).
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-stone-600">
        Materiales teóricos justificados (avance del intervalo: +{materials.progress_delta_percentage}%)
      </p>
      <div className="overflow-x-auto rounded-lg border border-[#E7E5E4]">
        <table className="w-full text-left text-xs">
          <MaterialsTableHead />
          <tbody>
            {entries.map(([key, item]) => (
              <MaterialRow
                key={key}
                label={formatMaterialLabel(key)}
                net={item.net_quantity}
                gross={item.gross_quantity}
                steel={materials.steel_bars_12m[key]}
                mesh={materials.mesh_panels?.[key]}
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
    <thead className="bg-[#FAFAF9] text-[11px] font-semibold uppercase tracking-wide text-stone-500">
      <tr>
        <th className="px-3 py-2">Insumo</th>
        <th className="px-3 py-2 text-right">Neto</th>
        <th className="px-3 py-2 text-right">Con desperdicio</th>
        <th className="px-3 py-2 text-right">Presentación comercial</th>
      </tr>
    </thead>
  );
}

function MaterialRow({
  label, net, gross, steel, mesh,
}: {
  label: string; net: number; gross: number;
  steel?: SteelBarRequirement; mesh?: MeshPanelRequirement;
}) {
  return (
    <tr className="border-t border-stone-100 text-stone-700">
      <td className="px-3 py-2 font-medium text-[#1C1917]">{label}</td>
      <td className="px-3 py-2 text-right">{net}</td>
      <td className="px-3 py-2 text-right font-medium text-[#1C1917]">{gross}</td>
      <td className="px-3 py-2 text-right">
        {steel ? (
          <span className="rounded-full bg-[#FFF7ED] px-2.5 py-0.5 font-semibold text-[#C2410C]">
            {steel.commercial_bars_12m} barras de {steel.bar_length_m} m
          </span>
        ) : mesh ? (
          <span className="rounded-full bg-[#FFF7ED] px-2.5 py-0.5 font-semibold text-[#C2410C]">
            {mesh.commercial_panels} paneles (2,40x6m)
          </span>
        ) : (
          <span className="text-stone-400">-</span>
        )}
      </td>
    </tr>
  );
}
