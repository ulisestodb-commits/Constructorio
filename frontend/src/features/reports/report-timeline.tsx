import { Image, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatDateAr, REPORT_COLORS, reportStyles } from "@/features/reports/report-styles";
import type { ReportAuditItem } from "@/features/reports/report-types";

const s = StyleSheet.create({
  emptyBox: {
    borderWidth: 0.75, borderColor: REPORT_COLORS.border, borderRadius: 6,
    backgroundColor: REPORT_COLORS.stoneBg, padding: 12,
  },
  emptyText: { fontSize: 8.5, color: REPORT_COLORS.textMuted },
  card: {
    borderWidth: 0.75, borderColor: REPORT_COLORS.border, borderRadius: 7,
    backgroundColor: REPORT_COLORS.white, marginBottom: 9, overflow: "hidden",
  },
  cardLatest: {
    borderWidth: 1.5, borderColor: REPORT_COLORS.terracotta,
  },
  cardHeader: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    backgroundColor: REPORT_COLORS.stoneBg, paddingHorizontal: 10, paddingVertical: 6,
    borderBottomWidth: 0.5, borderBottomColor: REPORT_COLORS.border,
  },
  cardHeaderLatest: {
    backgroundColor: REPORT_COLORS.terracottaLight,
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 6 },
  dateLabel: { fontSize: 8.5, fontFamily: "Helvetica-Bold", color: REPORT_COLORS.charcoal },
  indexLabel: { fontSize: 7.5, color: REPORT_COLORS.textMuted },
  badgesRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  latestPill: {
    backgroundColor: REPORT_COLORS.terracotta, borderRadius: 8,
    paddingHorizontal: 6, paddingVertical: 2,
  },
  latestPillText: { fontSize: 6.8, fontFamily: "Helvetica-Bold", color: REPORT_COLORS.white },
  modePill: {
    backgroundColor: REPORT_COLORS.white, borderWidth: 0.5, borderColor: REPORT_COLORS.border,
    borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2,
  },
  modePillText: { fontSize: 6.8, color: REPORT_COLORS.textSecondary },
  cardBody: { flexDirection: "row", gap: 10, padding: 10 },
  photoWrap: {
    width: 175, height: 125, borderRadius: 5, overflow: "hidden",
    backgroundColor: REPORT_COLORS.stoneMuted,
  },
  photo: { width: "100%", height: "100%", objectFit: "cover" },
  logCol: { flex: 1, justifyContent: "flex-start" },
  logLabel: {
    fontSize: 6.8, fontFamily: "Helvetica-Bold", color: REPORT_COLORS.textMuted,
    letterSpacing: 0.5, marginBottom: 4,
  },
  logText: { fontSize: 8.5, lineHeight: 1.45, color: REPORT_COLORS.text },
});

export function ReportTimeline({ audits }: { audits: ReportAuditItem[] }) {
  const total = audits.length;
  return (
    <View style={reportStyles.section}>
      <View style={reportStyles.sectionHeader} wrap={false}>
        <Text style={reportStyles.sectionTitle}>HISTORIA CLÍNICA DE OBRA</Text>
        <Text style={reportStyles.sectionSubtitle}>Orden inverso · Más reciente arriba</Text>
      </View>
      {total === 0 ? (
        <View style={s.emptyBox} wrap={false}>
          <Text style={s.emptyText}>Sin auditorías ni partes registrados a la fecha de emisión.</Text>
        </View>
      ) : (
        audits.map((audit, idx) => {
          const isLatest = idx === 0;
          const chronologicalNumber = total - idx;
          return (
            <View key={audit.id} style={[s.card, isLatest ? s.cardLatest : {}]} wrap={false}>
              <View style={[s.cardHeader, isLatest ? s.cardHeaderLatest : {}]}>
                <View style={s.headerLeft}>
                  <Text style={s.dateLabel}>{formatDateAr(audit.audit_date)}</Text>
                  <Text style={s.indexLabel}>· Registro #{chronologicalNumber}</Text>
                </View>
                <View style={s.badgesRow}>
                  <View style={s.modePill}>
                    <Text style={s.modePillText}>
                      {audit.has_photo ? "Con registro fotográfico" : "Parte manual"}
                    </Text>
                  </View>
                  {isLatest ? (
                    <View style={s.latestPill}>
                      <Text style={s.latestPillText}>Última actualización</Text>
                    </View>
                  ) : null}
                </View>
              </View>
              <View style={s.cardBody}>
                {audit.image_data_url ? (
                  <View style={s.photoWrap}>
                    {/* eslint-disable-next-line jsx-a11y/alt-text */}
                    <Image src={audit.image_data_url} style={s.photo} />
                  </View>
                ) : null}
                <View style={s.logCol}>
                  <Text style={s.logLabel}>ASIENTO DE LIBRO DE OBRA</Text>
                  <Text style={s.logText}>{audit.ai_observations}</Text>
                </View>
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}
