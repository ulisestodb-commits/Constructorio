"""Civil engineering site-log prompt templates for Gemini Vision by project type."""

PROMPT_SPECS: dict[str, tuple[str, str]] = {
    "obra_nueva": (
        "Rubros en `category_progress` (0.0 a 100.0): `foundations` (Fundaciones), "
        "`structure` (Estructura), `masonry` (Mamposteria), `roofing` (Cubierta), "
        "`subfloors` (Pisos base), `plastering` (Revoques). "
        "Sin evidencia visual ni avance previo consolidado, el valor es 0.0.",
        "Redacta `ai_observations` como asiento de Libro de Obra: maximo 2 a 3 oraciones cortas, "
        "lenguaje tecnico seco y directo. PROHIBIDO usar descripciones literarias o de paisaje "
        "('terreno baldio con vegetacion herbacea espontanea', 'se observa', 'se aprecia', "
        "'se evidencia', 'parece'). "
        "Ej. Dia 0: 'Terreno nivelado y delimitado. Sin tareas preliminares ni acopio. "
        "Apto para inicio de replanteo y excavacion.' "
        "Ej. Obra avanzada: 'Estructura de H°A° y mamposteria portante completas. "
        "Revoque grueso interior y exterior ejecutado. "
        "Pendiente: cubierta de chapa y contrapisos.'",
    ),
    "remodelacion": (
        "Proyecto de REMODELACION / REFACCION (NO asumas cimientos, plateas ni techos nuevos). "
        "Enfocate en demolicion, tabiqueria, instalaciones, revoques, cielorrasos, pisos, "
        "aberturas, pintura y artefactos. Deja en 0.0 los rubros de `category_progress` ajenos.",
        "Redacta `ai_observations` como asiento de Libro de Obra de refaccion: maximo 2 a 3 "
        "oraciones cortas, lenguaje tecnico seco y directo. PROHIBIDO usar frases literarias "
        "o dudosas ('se observa', 'se aprecia', 'se evidencia', 'parece'). "
        "Ej.: 'Demolicion de revestimientos y picado de revoques completos. "
        "Canalizaciones sanitarias y electricas en ejecucion. Pendiente: carpetas y cielorraso.'",
    ),
}
