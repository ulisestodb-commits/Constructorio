import { StyleSheet } from "@react-pdf/renderer";

export const REPORT_COLORS = {
  charcoal: "#1A1918",
  charcoalSoft: "#292524",
  terracotta: "#C2410C",
  terracottaLight: "#FFF7ED",
  terracottaBorder: "#FDBA74",
  stoneBg: "#FAFAF9",
  stoneMuted: "#F5F5F4",
  border: "#E7E5E4",
  text: "#1C1917",
  textSecondary: "#57534E",
  textMuted: "#78716C",
  emerald: "#059669",
  emeraldBg: "#ECFDF5",
  red: "#DC2626",
  redBg: "#FEF2F2",
  amber: "#B45309",
  amberBg: "#FFFBEB",
  white: "#FFFFFF",
} as const;

export function formatDateAr(iso?: string | null): string {
  if (!iso) return "-";
  const raw = iso.slice(0, 10);
  const [y, m, d] = raw.split("-");
  if (!y || !m || !d) return raw;
  return `${d}/${m}/${y}`;
}

export const reportStyles = StyleSheet.create({
  page: {
    fontFamily: "Helvetica",
    fontSize: 9,
    color: REPORT_COLORS.text,
    backgroundColor: REPORT_COLORS.white,
    paddingTop: 28,
    paddingBottom: 46,
    paddingHorizontal: 30,
  },
  section: {
    marginTop: 14,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 7,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: REPORT_COLORS.border,
  },
  sectionTitle: {
    fontSize: 9.5,
    fontFamily: "Helvetica-Bold",
    color: REPORT_COLORS.charcoal,
    letterSpacing: 0.6,
  },
  sectionSubtitle: {
    fontSize: 7.5,
    color: REPORT_COLORS.textMuted,
  },
  progressTrack: {
    height: 5,
    backgroundColor: REPORT_COLORS.border,
    borderRadius: 3,
    overflow: "hidden",
  },
  progressFill: {
    height: 5,
    backgroundColor: REPORT_COLORS.terracotta,
    borderRadius: 3,
  },
  footer: {
    position: "absolute",
    bottom: 18,
    left: 30,
    right: 30,
    paddingTop: 6,
    borderTopWidth: 0.75,
    borderTopColor: REPORT_COLORS.border,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  footerBrand: {
    fontSize: 7.5,
    color: REPORT_COLORS.textMuted,
  },
  footerPage: {
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
    color: REPORT_COLORS.textSecondary,
  },
});
