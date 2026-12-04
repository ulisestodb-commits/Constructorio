"""Atomic 1-story Argentine residential construction presets template."""

from app.features.presets.schemas import PresetCreateRequest

DEFAULT_PRESETS: tuple[PresetCreateRequest, ...] = (
    PresetCreateRequest(
        name="Bases aisladas",
        category="foundations",
        unit="m3",
        base_consumption_json={
            "cemento_bolsas_25kg": 14.0, "arena_m3": 0.70, "piedra_partida_m3": 0.70,
            "acero_10mm_ml": 55.0, "acero_6mm_ml": 28.0, "alambre_negro_kg": 0.90,
        },
        waste_percentage=5.0,
    ),
    PresetCreateRequest(
        name="Zapata corrida",
        category="foundations",
        unit="ml",
        base_consumption_json={
            "cemento_bolsas_25kg": 2.10, "arena_m3": 0.105, "piedra_partida_m3": 0.105,
            "acero_8mm_ml": 4.4, "acero_6mm_ml": 5.5, "alambre_negro_kg": 0.12,
        },
        waste_percentage=5.0,
    ),
    PresetCreateRequest(
        name="Platea de fundación 15 cm",
        category="foundations",
        unit="m2",
        base_consumption_json={
            "cemento_bolsas_25kg": 2.10, "arena_m3": 0.105, "piedra_partida_m3": 0.105,
            "malla_electrosoldada_6mm_m2": 1.05, "alambre_negro_kg": 0.15,
            "film_polietileno_200mic_m2": 1.1,
        },
        waste_percentage=5.0,
    ),
    PresetCreateRequest(
        name="Viga encadenado 15x20",
        category="structure",
        unit="ml",
        base_consumption_json={
            "cemento_bolsas_25kg": 0.42, "arena_m3": 0.021, "piedra_partida_m3": 0.021,
            "acero_8mm_ml": 4.4, "acero_6mm_ml": 4.2, "alambre_negro_kg": 0.10,
        },
        waste_percentage=5.0,
    ),
    PresetCreateRequest(
        name="Viga encadenado 20x20",
        category="structure",
        unit="ml",
        base_consumption_json={
            "cemento_bolsas_25kg": 0.56, "arena_m3": 0.028, "piedra_partida_m3": 0.028,
            "acero_10mm_ml": 4.4, "acero_6mm_ml": 4.8, "alambre_negro_kg": 0.12,
        },
        waste_percentage=5.0,
    ),
    PresetCreateRequest(
        name="Columna 20x20",
        category="structure",
        unit="ml",
        base_consumption_json={
            "cemento_bolsas_25kg": 0.56, "arena_m3": 0.028, "piedra_partida_m3": 0.028,
            "acero_10mm_ml": 4.4, "acero_6mm_ml": 4.8, "alambre_negro_kg": 0.12,
        },
        waste_percentage=5.0,
    ),
    PresetCreateRequest(
        name="Muro de ladrillo común 15 cm",
        category="masonry",
        unit="m2",
        base_consumption_json={
            "ladrillo_comun_u": 60.0, "cemento_bolsas_25kg": 0.28,
            "cal_hidraulica_bolsas_25kg": 0.36, "arena_m3": 0.038,
        },
        waste_percentage=10.0,
    ),
    PresetCreateRequest(
        name="Muro de ladrillo hueco 12 cm",
        category="masonry",
        unit="m2",
        base_consumption_json={
            "ladrillo_hueco_12_u": 15.0, "cemento_bolsas_25kg": 0.16,
            "cal_hidraulica_bolsas_25kg": 0.16, "arena_m3": 0.018,
        },
        waste_percentage=8.0,
    ),
    PresetCreateRequest(
        name="Muro de ladrillo hueco 18 cm",
        category="masonry",
        unit="m2",
        base_consumption_json={
            "ladrillo_hueco_18_u": 15.0, "cemento_bolsas_25kg": 0.22,
            "cal_hidraulica_bolsas_25kg": 0.22, "arena_m3": 0.025,
        },
        waste_percentage=8.0,
    ),
    PresetCreateRequest(
        name="Techo de chapa con aislante",
        category="roofing",
        unit="m2",
        base_consumption_json={
            "chapa_galvanizada_c25_m2": 1.08, "aislante_termico_m2": 1.05,
            "perfil_c_galvanizado_ml": 1.25, "tornillo_autoperforante_u": 8.0,
        },
        waste_percentage=7.0,
    ),
    PresetCreateRequest(
        name="Contrapiso 12 cm",
        category="subfloors",
        unit="m2",
        base_consumption_json={
            "cemento_bolsas_25kg": 0.20, "cal_hidraulica_bolsas_25kg": 0.42,
            "arena_m3": 0.065, "cascote_triturado_m3": 0.11,
        },
        waste_percentage=8.0,
    ),
    PresetCreateRequest(
        name="Carpeta niveladora 3 cm",
        category="subfloors",
        unit="m2",
        base_consumption_json={
            "cemento_bolsas_25kg": 0.48, "arena_m3": 0.030, "hidrofugo_quimico_litros": 0.25,
        },
        waste_percentage=7.0,
    ),
    PresetCreateRequest(
        name="Revoque grueso 2 cm",
        category="plastering",
        unit="m2",
        base_consumption_json={
            "cemento_bolsas_25kg": 0.30, "cal_hidraulica_bolsas_25kg": 0.24,
            "arena_m3": 0.026, "hidrofugo_quimico_litros": 0.15,
        },
        waste_percentage=8.0,
    ),
    PresetCreateRequest(
        name="Revoque fino",
        category="plastering",
        unit="m2",
        base_consumption_json={
            "cemento_bolsas_25kg": 0.04, "cal_hidraulica_bolsas_25kg": 0.08, "arena_m3": 0.006,
        },
        waste_percentage=5.0,
    ),
)
