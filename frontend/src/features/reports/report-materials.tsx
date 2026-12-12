import { StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatMaterialLabel } from "@/lib/material-labels";
import { REPORT_COLORS, reportStyles } from "@/features/reports/report-styles";
import type { CalculatedMaterialBreakdown, ProjectMaterialsSummary } from "@/lib/types";

const s = StyleSheet.create({
  table: { borderWidth: 0.75, borderColor: REPORT_COLORS.border, borderRadius: 6, overflow: "hidden" },
  headRow: {
    flexDirection: "row", backgroundColor: REPORT_COLORS.stoneMuted,
    paddingVertical: 5, paddingHorizontal: 8,
    borderBottomWidth: 0.75, borderBottomColor: REPORT_COLORS.border,
  },
  th: { fontSize: 7, fontFamily: "Helvetica-Bold", color: REPORT_COLORS.textSecondary, letterSpacing: 0.3 },
  row: {
    flexDirection: "row", alignItems: "center", paddingVertical: 5, paddingHorizontal: 8,
    borderBottomWidth: 0.5, borderBottomColor: REPORT_COLORS.border,
  },
  rowAlt: { backgroundColor: REPORT_COLORS.stoneBg },
  colName: { flex: 2.3 },
  colConsumed: { flex: 1.4, alignItems: "flex-end" },
  colTotal: { flex: 1, textAlign: "right" },
  colPack: { flex: 1.6, alignItems: "flex-end" },
  nameText: { fontSize: 8, fontFamily: "Helvetica-Bold", color: REPORT_COLORS.text },
  numText: { fontSize: 8, color: REPORT_COLORS.text },
  numBold: { fontSize: 8, fontFamily: "Helvetica-Bold", color: REPORT_COLORS.charcoal },
  subPct: { fontSize: 6.8, color: REPORT_COLORS.textMuted },
  miniTrack: { width: 52, height: 3.5, backgroundColor: REPORT_COLORS.border, borderRadius: 2, marginTop: 2 },
  miniFill: { height: 3.5, backgroundColor: REPORT_COLORS.terracotta, borderRadius: 2 },
  packPill: {
    backgroundColor: REPORT_COLORS.terracottaLight, borderRadius: 6,
    paddingHorizontal: 6, paddingVertical: 2,
  },
  packText: { fontSize: 7.2, fontFamily: "Helvetica-Bold", color: REPORT_COLORS.terracotta },
});

function resolveCommercialLabel(
  key: string, item: CalculatedMaterialBreakdown, summary: ProjectMaterialsSummary
): string {
  if (item.commercial_presentation && item.commercial_presentation !== "-") {
    return item.commercial_presentation;
  }
  const steel = summary.steel_bars_12m[key];
  if (steel) return `${steel.commercial_bars_12m} barras (${steel.bar_length_m} m)`;
  const mesh = summary.mesh_panels?.[key];
  if (mesh) return `${mesh.commercial_panels} paneles (2,40x6 m)`;
  return "-";
}

export function ReportMaterials({
  summary, includeMaterials,
}: {
  summary: ProjectMaterialsSummary; includeMaterials: boolean;
}) {
  const entries = Object.entries(summary.totals ?? {});
  if (!includeMaterials || entries.length === 0) return null;

  return (
    <View style={reportStyles.section}>
      <View style={reportStyles.sectionHeader} wrap={false}>
        <Text style={reportStyles.sectionTitle}>MATERIALES PROYECTADOS (CON DESPERDICIO)</Text>
        <Text style={reportStyles.sectionSubtitle}>{entries.length} insumos consolidados</Text>
      </View>
      <View style={s.table}>
        <View style={s.headRow} wrap={false}>
          <Text style={[s.th, s.colName]}>INSUMO</Text>
          <Text style={[s.th, { flex: 1.4, textAlign: "right" }]}>CONSUMIDO EST.</Text>
          <Text style={[s.th, s.colTotal]}>TOTAL 100%</Text>
          <Text style={[s.th, { flex: 1.6, textAlign: "right" }]}>PRESENTACIÓN COMERCIAL</Text>
        </View>
        {entries.map(([key, item], idx) => {
          const consumedQty = item.consumed_quantity ?? 0;
          const consumedPct = Math.max(0, Math.min(100, item.consumed_percentage ?? 0));
          const pack = resolveCommercialLabel(key, item, summary);
          return (
            <View key={key} style={[s.row, idx % 2 === 1 ? s.rowAlt : {}]} wrap={false}>
              <View style={s.colName}>
                <Text style={s.nameText}>{formatMaterialLabel(key)}</Text>
              </View>
              <View style={s.colConsumed}>
                <Text style={s.numText}>
                  {consumedQty} <Text style={s.subPct}>({consumedPct}%)</Text>
                </Text>
                <View style={s.miniTrack}>
                  <View style={[s.miniFill, { width: `${consumedPct}%` }]} />
                </View>
              </View>
              <Text style={[s.numBold, s.colTotal]}>{item.gross_quantity}</Text>
              <View style={s.colPack}>
                {pack !== "-" ? (
                  <View style={s.packPill}><Text style={s.packText}>{pack}</Text></View>
                ) : (
                  <Text style={s.subPct}>-</Text>
                )}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}
