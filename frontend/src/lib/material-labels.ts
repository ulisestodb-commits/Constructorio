export const MATERIAL_LABELS: Record<string, string> = {
  cemento_bolsas_25kg: "Cemento (bolsas 25 kg)",
  cemento_bolsas_50kg: "Cemento (bolsas 50 kg)",
  cal_hidraulica_bolsas_25kg: "Cal hidráulica (bolsas 25 kg)",
  revoque_monocapa_bolsas_30kg: "Revoque monocapa (bolsas 30 kg)",
  arena_m3: "Arena (m\u00B3)",
  piedra_partida_m3: "Piedra partida (m\u00B3)",
  cascote_triturado_m3: "Cascote triturado (m\u00B3)",
  acero_6mm_ml: "Acero \u00D86 mm (ml)",
  acero_8mm_ml: "Acero \u00D88 mm (ml)",
  acero_10mm_ml: "Acero \u00D810 mm (ml)",
  acero_12mm_ml: "Acero \u00D812 mm (ml)",
  acero_16mm_ml: "Acero \u00D816 mm (ml)",
  malla_electrosoldada_6mm_m2: "Malla electrosoldada \u00D86 (m\u00B2)",
  malla_electrosoldada_42mm_m2: "Malla electrosoldada \u00D84.2 (m\u00B2)",
  alambre_negro_kg: "Alambre negro (kg)",
  ladrillo_hueco_18_u: "Ladrillo hueco 18 (u.)",
  ladrillo_hueco_12_u: "Ladrillo hueco 12 (u.)",
  ladrillo_comun_u: "Ladrillo común (u.)",
  vigueta_pretensada_ml: "Vigueta pretensada (ml)",
  bloque_telgopor_u: "Bloque EPS / Telgopor (u.)",
  placa_eps_30mm_m2: "Placa EPS 30 mm (m\u00B2)",
  film_polietileno_200mic_m2: "Film polietileno 200 mic (m\u00B2)",
  hidrofugo_quimico_litros: "Hidrófugo químico (litros)",
  chapa_galvanizada_c25_m2: "Chapa galvanizada C25 (m\u00B2)",
  aislante_termico_m2: "Aislante térmico (m\u00B2)",
  perfil_c_galvanizado_ml: "Perfil C galvanizado (ml)",
  tornillo_autoperforante_u: "Tornillo autoperforante (u.)",
};

export const MATERIAL_OPTIONS = Object.entries(MATERIAL_LABELS);

const VOLUME_AGGREGATE_ALIASES: Record<string, string> = {
  arena: MATERIAL_LABELS.arena_m3,
  arena_m2: MATERIAL_LABELS.arena_m3,
  piedra_partida: MATERIAL_LABELS.piedra_partida_m3,
  piedra_partida_m2: MATERIAL_LABELS.piedra_partida_m3,
  cascote_triturado: MATERIAL_LABELS.cascote_triturado_m3,
  cascote_triturado_m2: MATERIAL_LABELS.cascote_triturado_m3,
};

export function formatMaterialLabel(key: string): string {
  const normalized = key.trim().toLowerCase();
  const mapped = MATERIAL_LABELS[normalized] ?? VOLUME_AGGREGATE_ALIASES[normalized];
  if (mapped) return mapped;
  const words = key.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
