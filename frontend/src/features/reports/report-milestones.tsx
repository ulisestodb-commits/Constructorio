import { StyleSheet, Text, View } from "@react-pdf/renderer";
import { PROJECT_TYPE_META, resolveProjectType } from "@/features/projects/status-badges";
import { formatDateAr, REPORT_COLORS, reportStyles } from "@/features/reports/report-styles";
import type { MilestoneItem, MilestoneStatus, ProjectType } from "@/lib/types";

const STATUS_STYLE: Record<MilestoneStatus, { label: string; color: string; bg: string }> = {
  completed: { label: "Completado", color: REPORT_COLORS.emerald, bg: REPORT_COLORS.emeraldBg },
  in_progress: { label: "En progreso", color: REPORT_COLORS.terracotta, bg: REPORT_COLORS.terracottaLight },
  pending: { label: "Pendiente", color: REPORT_COLORS.textMuted, bg: REPORT_COLORS.stoneMuted },
};

const s = StyleSheet.create({
  groupWrap: { marginBottom: 8 },
  groupHeader: {
    backgroundColor: REPORT_COLORS.stoneMuted, borderRadius: 4,
    paddingHorizontal: 8, paddingVertical: 4, marginBottom: 4,
    flexDirection: "row", justifyContent: "space-between",
  },
  groupTitle: { fontSize: 7.5, fontFamily: "Helvetica-Bold", color: REPORT_COLORS.charcoal, letterSpacing: 0.4 },
  row: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingVertical: 4, paddingHorizontal: 6,
    borderBottomWidth: 0.5, borderBottomColor: REPORT_COLORS.border,
  },
  indexBadge: {
    width: 15, height: 15, borderRadius: 8, backgroundColor: REPORT_COLORS.stoneMuted,
    alignItems: "center", justifyContent: "center",
  },
  indexText: { fontSize: 7, fontFamily: "Helvetica-Bold", color: REPORT_COLORS.textSecondary },
  nameCol: { flex: 1 },
  nameText: { fontSize: 8.2, fontFamily: "Helvetica-Bold", color: REPORT_COLORS.text },
  dateText: { fontSize: 6.8, color: REPORT_COLORS.textMuted, marginTop: 1 },
  statusPill: { width: 58, borderRadius: 6, paddingVertical: 2, alignItems: "center" },
  statusText: { fontSize: 6.8, fontFamily: "Helvetica-Bold" },
  barCol: { width: 78 },
  pctText: { width: 28, textAlign: "right", fontSize: 8, fontFamily: "Helvetica-Bold", color: REPORT_COLORS.charcoal },
});

function MilestoneGroup({
  title, items, startIndex,
}: {
  title: string; items: MilestoneItem[]; startIndex: number;
}) {
  if (!items.length) return null;
  return (
    <View style={s.groupWrap}>
      <View style={s.groupHeader} wrap={false}>
        <Text style={s.groupTitle}>{title}</Text>
        <Text style={s.groupTitle}>{items.length} hitos</Text>
      </View>
      {items.map((item, idx) => {
        const pct = item.status === "completed" ? 100 : Math.round(item.progress_percentage ?? 0);
        const badge = STATUS_STYLE[item.status] ?? STATUS_STYLE.pending;
        const dateLabel = item.completed_at
          ? `Finalizado: ${formatDateAr(item.completed_at)}`
          : `Previsto: ${formatDateAr(item.projected_date ?? item.planned_date)}`;
        return (
          <View key={item.id} style={s.row} wrap={false}>
            <View style={s.indexBadge}>
              <Text style={s.indexText}>{startIndex + idx + 1}</Text>
            </View>
            <View style={s.nameCol}>
              <Text style={s.nameText}>{item.name}</Text>
              <Text style={s.dateText}>{dateLabel}</Text>
            </View>
            <View style={[s.statusPill, { backgroundColor: badge.bg }]}>
              <Text style={[s.statusText, { color: badge.color }]}>{badge.label}</Text>
            </View>
            <View style={s.barCol}>
              <View style={reportStyles.progressTrack}>
                <View style={[reportStyles.progressFill, { width: `${pct}%` }]} />
              </View>
            </View>
            <Text style={s.pctText}>{pct}%</Text>
          </View>
        );
      })}
    </View>
  );
}

export function ReportMilestones({
  milestones, projectType,
}: {
  milestones: MilestoneItem[]; projectType: ProjectType;
}) {
  if (!milestones.length) return null;
  const typeMeta = PROJECT_TYPE_META[resolveProjectType(projectType)];
  const baseItems = milestones.filter((m) => (m.phase ?? "obra_gris") !== "terminaciones");
  const finItems = milestones.filter((m) => m.phase === "terminaciones");

  return (
    <View style={reportStyles.section}>
      <View style={reportStyles.sectionHeader} wrap={false}>
        <Text style={reportStyles.sectionTitle}>ESTADO DE HITOS DEL CRONOGRAMA</Text>
        <Text style={reportStyles.sectionSubtitle}>{milestones.length} hitos planificados</Text>
      </View>
      <MilestoneGroup title={typeMeta.baseWeightLabel} items={baseItems} startIndex={0} />
      <MilestoneGroup title={typeMeta.finishingWeightLabel} items={finItems} startIndex={baseItems.length} />
    </View>
  );
}
