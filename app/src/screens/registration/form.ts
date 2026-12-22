import type { FoodForest, ForestFields, PlantRow, Tier } from '../../api/types';

export interface PlantInput {
  tier: Tier;
  plant: string;
  breed: string;
  count: string;
  is_existing: boolean;
}

export interface FormValues {
  plot_address: string;
  location: string;
  latitude: string;
  longitude: string;
  plot_area_cents: string;
  starting_date: string;
  land_type: string;
  slope_details: string;
  present_stage: string;
  water_source: string;
  irrigation_method: string;
  daily_water_usage_litres: string;
  soil_type: string;
  wind_condition: string;
  boundary_protection: string[];
  compost_vendor: string;
  total_expenditure: string;
  food_forest_type: string;
  addons: string[];
  min_temperature_c: string;
  max_temperature_c: string;
  humidity_percent: string;
  max_wind_speed_kmph: string;
  annual_rainfall_cm: string;
  elevation_feet: string;
  uses_water_filter: boolean;
  water_logging_area: boolean;
  fire_prone_area: boolean;
  field_sketch: string;
  plants: PlantInput[];
}

export const EMPTY: FormValues = {
  plot_address: '', location: '', latitude: '', longitude: '', plot_area_cents: '', starting_date: '', land_type: '', slope_details: '',
  present_stage: '', water_source: '', irrigation_method: '', daily_water_usage_litres: '', soil_type: '', wind_condition: '',
  boundary_protection: [], compost_vendor: '', total_expenditure: '', food_forest_type: '', addons: [],
  min_temperature_c: '', max_temperature_c: '', humidity_percent: '', max_wind_speed_kmph: '', annual_rainfall_cm: '', elevation_feet: '',
  uses_water_filter: false, water_logging_area: false, fire_prone_area: false, field_sketch: '', plants: [],
};

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));

/** Server or saved draft -> form (numbers become text, nulls become ''). */
export function toForm(data: Partial<ForestFields> | Partial<FoodForest>): FormValues {
  const out: any = { ...EMPTY };
  for (const k of Object.keys(EMPTY) as (keyof FormValues)[]) {
    const v = (data as any)[k];
    if (v === undefined) continue;
    if (k === 'plants') out.plants = ((v as PlantRow[]) ?? []).map((p) => ({ tier: p.tier, plant: p.plant, breed: p.breed ?? '', count: str(p.count), is_existing: !!p.is_existing }));
    else if (Array.isArray(EMPTY[k])) out[k] = v ?? [];
    else if (typeof EMPTY[k] === 'boolean') out[k] = !!v;
    else out[k] = str(v);
  }
  return out;
}

/** Form -> draft data stored on the phone and sent to the server. */
export function fromForm(v: FormValues): Partial<ForestFields> {
  return {
    ...(v as any),
    plants: v.plants.map((p) => ({ ...p, count: Number(p.count) || 0 })),
  };
}

// The wizard has 9 screens; the wireframe labels them Page 1..7 (site/climate sits with page 3,
// the review screen follows page 7).
export type StepKey = 'p1' | 'p2' | 'p3' | 'climate' | Tier | 'review';
export const STEPS: { key: StepKey; page: number }[] = [
  { key: 'p1', page: 1 },
  { key: 'p2', page: 2 },
  { key: 'p3', page: 3 },
  { key: 'climate', page: 3 },
  { key: 'big', page: 4 },
  { key: 'medium', page: 5 },
  { key: 'small', page: 6 },
  { key: 'nurse', page: 7 },
  { key: 'review', page: 7 },
];

export const REQUIRED: Partial<Record<StepKey, (keyof FormValues)[]>> = {
  p1: ['plot_address', 'latitude', 'plot_area_cents', 'starting_date', 'land_type', 'slope_details'],
  p2: ['present_stage', 'water_source', 'irrigation_method', 'daily_water_usage_litres', 'soil_type', 'wind_condition'],
  p3: ['boundary_protection', 'compost_vendor', 'total_expenditure', 'food_forest_type'],
};

export function stepOfField(field: string) {
  if (field === 'plants') return STEPS.findIndex((s) => s.key === 'big');
  if (field === 'longitude') field = 'latitude';
  const idx = STEPS.findIndex((s) => REQUIRED[s.key]?.includes(field as keyof FormValues));
  if (idx >= 0) return idx;
  if (['min_temperature_c', 'max_temperature_c', 'humidity_percent', 'max_wind_speed_kmph', 'annual_rainfall_cm', 'elevation_feet', 'field_sketch'].includes(field)) return 3;
  if (['location'].includes(field)) return 0;
  if (['addons'].includes(field)) return 2;
  return 0;
}

export function missingOnStep(step: StepKey, v: FormValues) {
  return (REQUIRED[step] ?? []).filter((f) => {
    const val = v[f];
    return Array.isArray(val) ? val.length === 0 : val === '' || val === null || val === undefined;
  });
}

export function plantErrors(p: PlantInput, t: (k: string) => string) {
  const e: { plant?: string; breed?: string; count?: string } = {};
  if (!p.plant.trim()) e.plant = t('validation.plantName');
  if (p.tier === 'nurse' && p.plant && !['banana', 'papaya'].includes(p.plant.toLowerCase())) e.plant = t('validation.nursePlant');
  if (p.tier === 'nurse' && !p.breed.trim()) e.breed = t('validation.variety');
  const n = Number(p.count);
  if (!p.count || !Number.isInteger(n) || n < 1) e.count = t('validation.count');
  return e;
}

export function expenditurePerPit(v: FormValues) {
  const total = Number(v.total_expenditure);
  const pits = v.plants.filter((p) => !p.is_existing).reduce((s, p) => s + (Number(p.count) || 0), 0);
  if (!total || !pits) return null;
  return (total / pits).toFixed(2);
}
