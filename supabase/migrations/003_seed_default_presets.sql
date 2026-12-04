-- Idempotent seed of default Argentine traditional wet-construction presets
-- Standard Argentine Portland cement bag = 25 kg (cemento_bolsas_25kg).
-- All steel quantities are broken down by diameter in linear meters (acero_*_ml)
-- including ~10% overlap/anchorage on longitudinal bars and stirrups perimeter + hooks.

CREATE UNIQUE INDEX IF NOT EXISTS uq_presets_default_category_name
    ON public.presets (category, name)
    WHERE user_id IS NULL AND is_default = true;

INSERT INTO public.presets (
    user_id,
    name,
    category,
    unit,
    base_consumption_json,
    waste_percentage,
    is_default
)
VALUES
    -- 1. Foundations
    (
        NULL,
        'Zapata corrida',
        'foundations',
        'ml',
        '{
            "cemento_bolsas_25kg": 2.10,
            "arena_m3": 0.105,
            "piedra_partida_m3": 0.105,
            "acero_10mm_ml": 4.4,
            "acero_6mm_ml": 5.5,
            "alambre_negro_kg": 0.12
        }'::jsonb,
        5.00,
        true
    ),
    (
        NULL,
        'Platea de fundación',
        'foundations',
        'm2',
        '{
            "cemento_bolsas_25kg": 1.96,
            "arena_m3": 0.098,
            "piedra_partida_m3": 0.098,
            "acero_10mm_ml": 2.2,
            "acero_8mm_ml": 14.7,
            "alambre_negro_kg": 0.25,
            "film_polietileno_200mic_m2": 1.1
        }'::jsonb,
        5.00,
        true
    ),
    (
        NULL,
        'Bases aisladas + encadenado',
        'foundations',
        'm3',
        '{
            "cemento_bolsas_25kg": 14.0,
            "arena_m3": 0.70,
            "piedra_partida_m3": 0.70,
            "acero_12mm_ml": 38.5,
            "acero_10mm_ml": 22.0,
            "acero_6mm_ml": 24.0,
            "alambre_negro_kg": 0.90
        }'::jsonb,
        5.00,
        true
    ),

    -- 2. Structure (columns & tie beams)
    (
        NULL,
        'Columna H°A° 20x20 1 planta',
        'structure',
        'ml',
        '{
            "cemento_bolsas_25kg": 0.56,
            "arena_m3": 0.028,
            "piedra_partida_m3": 0.028,
            "acero_10mm_ml": 4.4,
            "acero_6mm_ml": 4.8,
            "alambre_negro_kg": 0.12
        }'::jsonb,
        5.00,
        true
    ),
    (
        NULL,
        'Columna H°A° 20x20 2 plantas',
        'structure',
        'ml',
        '{
            "cemento_bolsas_25kg": 0.56,
            "arena_m3": 0.028,
            "piedra_partida_m3": 0.028,
            "acero_12mm_ml": 4.4,
            "acero_6mm_ml": 4.8,
            "alambre_negro_kg": 0.14
        }'::jsonb,
        5.00,
        true
    ),
    (
        NULL,
        'Viga de encadenado 20x20',
        'structure',
        'ml',
        '{
            "cemento_bolsas_25kg": 0.56,
            "arena_m3": 0.028,
            "piedra_partida_m3": 0.028,
            "acero_10mm_ml": 4.4,
            "acero_6mm_ml": 4.8,
            "alambre_negro_kg": 0.12
        }'::jsonb,
        5.00,
        true
    ),

    -- 3. Masonry
    (
        NULL,
        'Ladrillo hueco 18',
        'masonry',
        'm2',
        '{
            "ladrillo_hueco_18_u": 15.0,
            "cemento_bolsas_25kg": 0.22,
            "cal_hidraulica_bolsas_25kg": 0.22,
            "arena_m3": 0.025
        }'::jsonb,
        8.00,
        true
    ),
    (
        NULL,
        'Ladrillo hueco 12',
        'masonry',
        'm2',
        '{
            "ladrillo_hueco_12_u": 15.0,
            "cemento_bolsas_25kg": 0.16,
            "cal_hidraulica_bolsas_25kg": 0.16,
            "arena_m3": 0.018
        }'::jsonb,
        8.00,
        true
    ),
    (
        NULL,
        'Ladrillo común 15',
        'masonry',
        'm2',
        '{
            "ladrillo_comun_u": 60.0,
            "cemento_bolsas_25kg": 0.28,
            "cal_hidraulica_bolsas_25kg": 0.36,
            "arena_m3": 0.038
        }'::jsonb,
        10.00,
        true
    ),
    (
        NULL,
        'Doble muro con aislante',
        'masonry',
        'm2',
        '{
            "ladrillo_hueco_12_u": 30.0,
            "placa_eps_30mm_m2": 1.0,
            "cemento_bolsas_25kg": 0.32,
            "cal_hidraulica_bolsas_25kg": 0.32,
            "arena_m3": 0.036,
            "acero_6mm_ml": 1.5
        }'::jsonb,
        8.00,
        true
    ),

    -- 4. Roofing
    (
        NULL,
        'Losa de viguetas y telgopor',
        'roofing',
        'm2',
        '{
            "vigueta_pretensada_ml": 2.0,
            "bloque_telgopor_u": 2.0,
            "cemento_bolsas_25kg": 0.84,
            "arena_m3": 0.042,
            "piedra_partida_m3": 0.042,
            "acero_6mm_ml": 8.8,
            "alambre_negro_kg": 0.10
        }'::jsonb,
        6.00,
        true
    ),
    (
        NULL,
        'Losa maciza H°A°',
        'roofing',
        'm2',
        '{
            "cemento_bolsas_25kg": 1.68,
            "arena_m3": 0.084,
            "piedra_partida_m3": 0.084,
            "acero_8mm_ml": 14.7,
            "acero_6mm_ml": 4.4,
            "alambre_negro_kg": 0.25
        }'::jsonb,
        5.00,
        true
    ),
    (
        NULL,
        'Techo de chapa con aislante',
        'roofing',
        'm2',
        '{
            "chapa_galvanizada_c25_m2": 1.08,
            "aislante_termico_m2": 1.05,
            "perfil_c_galvanizado_ml": 1.25,
            "tornillo_autoperforante_u": 8.0
        }'::jsonb,
        7.00,
        true
    ),

    -- 5. Subfloors
    (
        NULL,
        'Contrapiso hormigón pobre',
        'subfloors',
        'm2',
        '{
            "cemento_bolsas_25kg": 0.16,
            "cal_hidraulica_bolsas_25kg": 0.36,
            "arena_m3": 0.055,
            "cascote_triturado_m3": 0.095
        }'::jsonb,
        8.00,
        true
    ),
    (
        NULL,
        'Carpeta niveladora hidrófuga',
        'subfloors',
        'm2',
        '{
            "cemento_bolsas_25kg": 0.48,
            "arena_m3": 0.028,
            "hidrofugo_quimico_litros": 0.25
        }'::jsonb,
        7.00,
        true
    ),

    -- 6. Plastering
    (
        NULL,
        'Azotado + Grueso + Fino',
        'plastering',
        'm2',
        '{
            "cemento_bolsas_25kg": 0.32,
            "cal_hidraulica_bolsas_25kg": 0.28,
            "arena_m3": 0.032,
            "hidrofugo_quimico_litros": 0.15
        }'::jsonb,
        8.00,
        true
    ),
    (
        NULL,
        'Revoque premezclado monocapa',
        'plastering',
        'm2',
        '{
            "revoque_monocapa_bolsas_30kg": 0.85
        }'::jsonb,
        5.00,
        true
    )
ON CONFLICT (category, name) WHERE user_id IS NULL AND is_default = true
DO UPDATE SET
    unit = EXCLUDED.unit,
    base_consumption_json = EXCLUDED.base_consumption_json,
    waste_percentage = EXCLUDED.waste_percentage,
    updated_at = now();
