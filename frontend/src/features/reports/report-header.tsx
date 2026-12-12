import { Path, Rect, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import { PROJECT_TYPE_META, resolveProjectType } from "@/features/projects/status-badges";
import { formatDateAr, REPORT_COLORS, reportStyles } from "@/features/reports/report-styles";
import type { ProjectReportData } from "@/features/reports/report-types";
import type { ScheduleStatus } from "@/lib/types";

const SCHEDULE_BADGE: Record<ScheduleStatus, { label: string; color: string; bg: string }> = {
  on_track: { label: "En fecha", color: REPORT_COLORS.emerald, bg: REPORT_COLORS.emeraldBg },
  at_risk: { label: "En riesgo", color: REPORT_COLORS.amber, bg: REPORT_COLORS.amberBg },
  delayed: { label: "Con atraso", color: REPORT_COLORS.red, bg: REPORT_COLORS.redBg },
};

const s = StyleSheet.create({
  banner: {
    backgroundColor: REPORT_COLORS.charcoal, borderRadius: 8, padding: 14, marginBottom: 10,
  },
  bannerTop: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  brandText: { fontSize: 10, fontFamily: "Helvetica-Bold", color: REPORT_COLORS.white, letterSpacing: 1 },
  issueDate: { fontSize: 7.5, color: "#D6D3D1" },
  titleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", gap: 8 },
  projectName: { fontSize: 15, fontFamily: "Helvetica-Bold", color: REPORT_COLORS.white },
  metaLine: { fontSize: 8, color: "#D6D3D1", marginTop: 3 },
  typePill: {
    backgroundColor: REPORT_COLORS.terracotta, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3,
  },
  typePillText: { fontSize: 7.5, fontFamily: "Helvetica-Bold", color: REPORT_COLORS.white },
  kpiRow: { flexDirection: "row", gap: 7 },
  kpiCard: {
    flex: 1, backgroundColor: REPORT_COLORS.stoneBg, borderWidth: 0.75,
    borderColor: REPORT_COLORS.border, borderRadius: 6, padding: 8,
  },
  kpiLabel: {
    fontSize: 6.5, fontFamily: "Helvetica-Bold", color: REPORT_COLORS.textMuted,
    letterSpacing: 0.4, marginBottom: 4,
  },
  kpiValue: { fontSize: 13, fontFamily: "Helvetica-Bold", color: REPORT_COLORS.charcoal },
  kpiAccent: { fontSize: 13, fontFamily: "Helvetica-Bold", color: REPORT_COLORS.terracotta },
  kpiSub: { fontSize: 7, color: REPORT_COLORS.textSecondary, marginTop: 3 },
  statusPill: { alignSelf: "flex-start", borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  statusText: { fontSize: 8, fontFamily: "Helvetica-Bold" },
});

function BrandMark() {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24">
      <Rect x={2} y={3} width={9} height={5} rx={1} fill={REPORT_COLORS.terracotta} />
      <Rect x={13} y={3} width={9} height={5} rx={1} fill="#EA580C" />
      <Rect x={2} y={10} width={14} height={5} rx={1} fill="#EA580C" />
      <Path d="M18 10 H22 V15 H18 Z" fill={REPORT_COLORS.terracotta} />
      <Rect x={2} y={17} width={9} height={4} rx={1} fill={REPORT_COLORS.terracotta} />
      <Rect x={13} y={17} width={9} height={4} rx={1} fill="#F97316" />
    </Svg>
  );
}

export function ReportHeader({ data }: { data: ProjectReportData }) {
  const typeMeta = PROJECT_TYPE_META[resolveProjectType(data.project_type)];
  const badge = SCHEDULE_BADGE[data.schedule_summary.schedule_status] ?? SCHEDULE_BADGE.on_track;
  const pct = Math.max(0, Math.min(100, data.global_progress_percentage));
  const latestDate = data.audits.length ? formatDateAr(data.audits[0].audit_date) : "Sin registros";

  return (
    <View wrap={false}>
      <View style={s.banner}>
        <View style={s.bannerTop}>
          <View style={s.brandRow}>
            <BrandMark />
            <Text style={s.brandText}>CONSTRUCTORIO</Text>
          </View>
          <Text style={s.issueDate}>Informe emitido: {formatDateAr(data.generated_at)}</Text>
        </View>
        <View style={s.titleRow}>
          <View>
            <Text style={s.projectName}>{data.name}</Text>
            <Text style={s.metaLine}>
              Superficie: {data.total_m2} m² · Inicio: {formatDateAr(data.start_date)} · Plazo: {data.target_days} días
            </Text>
          </View>
          <View style={s.typePill}>
            <Text style={s.typePillText}>{typeMeta.label}</Text>
          </View>
        </View>
      </View>

      <View style={s.kpiRow}>
        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>AVANCE GLOBAL REAL</Text>
          <Text style={s.kpiAccent}>{pct}%</Text>
          <View style={[reportStyles.progressTrack, { marginTop: 4 }]}>
            <View style={[reportStyles.progressFill, { width: `${pct}%` }]} />
          </View>
          <Text style={s.kpiSub}>
            {typeMeta.basePhaseLabel}: {data.obra_gris_pct}% · Term.: {data.terminaciones_pct}%
          </Text>
        </View>

        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>ESTADO DEL CRONOGRAMA</Text>
          <View style={[s.statusPill, { backgroundColor: badge.bg }]}>
            <Text style={[s.statusText, { color: badge.color }]}>{badge.label}</Text>
          </View>
          <Text style={s.kpiSub}>
            {data.schedule_summary.overall_delay_days > 0
              ? `+${data.schedule_summary.overall_delay_days} días de atraso activo`
              : "0 días de atraso acumulado"}
          </Text>
        </View>

        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>FIN ESTIMADO</Text>
          <Text style={s.kpiValue}>{formatDateAr(data.schedule_summary.projected_end_date)}</Text>
          <Text style={s.kpiSub}>Plan original: {formatDateAr(data.schedule_summary.planned_end_date)}</Text>
        </View>

        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>AUDITORÍAS REGISTRADAS</Text>
          <Text style={s.kpiValue}>{data.audits.length}</Text>
          <Text style={s.kpiSub}>Última: {latestDate}</Text>
        </View>
      </View>
    </View>
  );
}
