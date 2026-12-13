import type { ReactElement } from "react";
import { Document, Page, Text, View, type DocumentProps } from "@react-pdf/renderer";
import { ReportHeader } from "@/features/reports/report-header";
import { ReportMaterials } from "@/features/reports/report-materials";
import { ReportMilestones } from "@/features/reports/report-milestones";
import { reportStyles } from "@/features/reports/report-styles";
import { ReportTimeline } from "@/features/reports/report-timeline";
import type { ProjectReportData } from "@/features/reports/report-types";

export function buildProjectReportDocument(
  data: ProjectReportData,
  includeMaterials: boolean,
  logoDataUrl?: string | null
): ReactElement<DocumentProps> {
  return (
    <Document
      title={`Informe de Obra - ${data.name}`}
      author="Constructorio"
      subject="Historia Clínica de Obra"
    >
      <Page size="A4" style={reportStyles.page}>
        <ReportHeader data={data} logoDataUrl={logoDataUrl} />
        <ReportMilestones milestones={data.milestones} projectType={data.project_type} />
        <ReportMaterials summary={data.projected_materials} includeMaterials={includeMaterials} />
        <ReportTimeline audits={data.audits} />
        <View style={reportStyles.footer} fixed>
          <Text style={reportStyles.footerBrand}>
            Generado con Constructorio · {data.name}
          </Text>
          <Text
            style={reportStyles.footerPage}
            render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`}
          />
        </View>
      </Page>
    </Document>
  );
}
