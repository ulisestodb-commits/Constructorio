"""Pure-Python PDF report generator for site progress audits using fpdf2."""

from collections.abc import Mapping
from datetime import date, datetime
from typing import Protocol

from fpdf import FPDF
from fpdf.enums import XPos, YPos

SCHEDULE_STATUS_LABELS: dict[str, str] = {
    "on_track": "En fecha",
    "at_risk": "En riesgo",
    "delayed": "Atrasada",
}


class PdfProjectInput(Protocol):
    """Minimal project metadata required to render the PDF header."""

    name: str
    total_m2: float


class PdfAuditInput(Protocol):
    """Minimal audit payload required to render progress, observations, and materials."""

    image_url: str | None
    progress_percentage: float | None
    ai_observations: str | None
    calculated_materials_json: object
    audit_date: date | None
    created_at: datetime


class PdfScheduleInput(Protocol):
    """Minimal schedule summary required to render delay and end-date status."""

    overall_delay_days: int
    projected_end_date: date
    schedule_status: str


def _safe_latin1(text: str) -> str:
    """Normalize text for built-in Helvetica Latin-1 fonts without raising encoding errors."""
    normalized = text.replace("\u2014", "-").replace("\u2013", "-").replace("\u2022", "*")
    return normalized.encode("latin-1", errors="replace").decode("latin-1")


def _next_line_cell(
    pdf: FPDF, width: float, height: float, text: str, border: int = 0, align: str = "L"
) -> None:
    """Render a cell and advance the cursor cleanly to the next line."""
    pdf.cell(
        width, height, _safe_latin1(text), border=border, align=align,
        new_x=XPos.LMARGIN, new_y=YPos.NEXT,
    )


def _render_header_and_schedule(
    pdf: FPDF, project: PdfProjectInput, audit: PdfAuditInput, schedule: PdfScheduleInput
) -> None:
    """Render document title, project metadata, and schedule health block."""
    pdf.set_font("Helvetica", "B", 16)
    _next_line_cell(pdf, 0, 10, "Constructorio - Reporte de Auditoría de Obra")
    pdf.ln(2)
    pdf.set_font("Helvetica", "", 11)
    status_label = SCHEDULE_STATUS_LABELS.get(schedule.schedule_status, schedule.schedule_status)
    display_date = audit.audit_date or audit.created_at.date()
    rows = [
        f"Obra: {project.name} ({project.total_m2:.2f} m2)",
        f"Fecha de auditoría: {display_date.strftime('%d/%m/%Y')}",
        f"Estado del cronograma: {status_label} (atraso: {schedule.overall_delay_days} días)",
        f"Fecha estimada de finalización: {schedule.projected_end_date.strftime('%d/%m/%Y')}",
    ]
    if not audit.image_url:
        rows.append("Modalidad: Parte manual sin fotografía")
    for line in rows:
        _next_line_cell(pdf, 0, 7, line)
    pdf.ln(3)


def _render_progress_and_observations(pdf: FPDF, audit: PdfAuditInput) -> None:
    """Render global physical progress and AI civil engineering observations."""
    progress = audit.progress_percentage if audit.progress_percentage is not None else 0.0
    pdf.set_font("Helvetica", "B", 13)
    _next_line_cell(pdf, 0, 8, f"Avance Físico Global: {progress:.1f}%")
    pdf.set_font("Helvetica", "B", 11)
    _next_line_cell(pdf, 0, 7, "Observaciones Técnicas:")
    pdf.set_font("Helvetica", "", 10)
    observations = audit.ai_observations or "Sin observaciones registradas."
    pdf.multi_cell(0, 6, _safe_latin1(observations))
    pdf.ln(4)


def _as_mapping(raw: object) -> Mapping[str, object]:
    """Normalize a Pydantic model or Mapping into a readable mapping."""
    if isinstance(raw, Mapping):
        return raw
    dump_fn = getattr(raw, "model_dump", None)
    if callable(dump_fn):
        dumped = dump_fn()
        if isinstance(dumped, Mapping):
            return dumped
    return {}


def _format_commercial_unit(
    key: str, steel_map: Mapping[str, object], mesh_map: Mapping[str, object]
) -> str:
    """Format commercial steel bars or welded mesh panels for PDF table cells."""
    bar_entry = steel_map.get(key)
    if isinstance(bar_entry, Mapping):
        return f"{int(bar_entry.get('commercial_bars_12m', 0))} barras 12 m"
    mesh_entry = mesh_map.get(key)
    if isinstance(mesh_entry, Mapping):
        return f"{int(mesh_entry.get('commercial_panels', 0))} paneles (2,40x6m)"
    return "-"


def _render_materials_table(pdf: FPDF, raw_materials: object) -> None:
    """Render theoretical justified materials, 12m bars, and 14.4 m2 mesh panels."""
    materials_json = _as_mapping(raw_materials)
    pdf.set_font("Helvetica", "B", 12)
    _next_line_cell(pdf, 0, 8, "Materiales Teóricos Justificados en esta Auditoría")
    totals = materials_json.get("totals")
    if not isinstance(totals, Mapping) or not totals:
        pdf.set_font("Helvetica", "", 10)
        _next_line_cell(pdf, 0, 7, "No se registraron consumos justificados en este avance.")
        return

    pdf.set_font("Helvetica", "B", 10)
    pdf.cell(74, 8, _safe_latin1("Material"), border=1)
    pdf.cell(32, 8, _safe_latin1("Neto"), border=1, align="R")
    pdf.cell(34, 8, _safe_latin1("Con desperdicio"), border=1, align="R")
    _next_line_cell(pdf, 50, 8, "Presentación comercial", border=1, align="R")

    pdf.set_font("Helvetica", "", 10)
    raw_steel = materials_json.get("steel_bars_12m")
    raw_mesh = materials_json.get("mesh_panels")
    steel_map = raw_steel if isinstance(raw_steel, Mapping) else {}
    mesh_map = raw_mesh if isinstance(raw_mesh, Mapping) else {}
    for key, values in totals.items():
        if not isinstance(values, Mapping):
            continue
        commercial_text = _format_commercial_unit(str(key), steel_map, mesh_map)
        pdf.cell(74, 7, _safe_latin1(str(key).replace("_", " ").capitalize()), border=1)
        pdf.cell(32, 7, f"{float(values.get('net_quantity', 0.0)):.2f}", border=1, align="R")
        pdf.cell(34, 7, f"{float(values.get('gross_quantity', 0.0)):.2f}", border=1, align="R")
        _next_line_cell(pdf, 50, 7, commercial_text, border=1, align="R")


def generate_audit_report_pdf(
    project: PdfProjectInput,
    audit: PdfAuditInput,
    schedule_summary: PdfScheduleInput,
    include_materials: bool = True,
) -> bytes:
    """Generate a Spanish PDF progress & optional materials report for the given site audit."""
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()
    _render_header_and_schedule(pdf, project, audit, schedule_summary)
    _render_progress_and_observations(pdf, audit)
    if include_materials:
        _render_materials_table(pdf, audit.calculated_materials_json)
    return bytes(pdf.output())
