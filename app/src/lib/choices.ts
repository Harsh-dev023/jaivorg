import { choiceLabel } from '../i18n';
import type { Option } from '../components/ui';

/** Option values exactly as the server's enums (apps/forests/choices.py), in wireframe order. */
export const CHOICES = {
  land_type: ['flat', 'multitier', 'sloped'],
  slope_details: ['flat', 'slightly_sloped', 'medium_sloped', 'high_sloped'],
  present_stage: ['initial_stage', 'composted', 'land_preparation', 'planted', 'running'],
  water_source: ['well', 'pond', 'borewell', 'river'],
  irrigation_method: ['drip', 'tap'],
  soil_type: ['coastal_alluvium', 'mixed_alluvium', 'acid_saline', 'laterite', 'black_cotton', 'red', 'hill', 'forest', 'kari'],
  wind_condition: ['low', 'medium', 'high'],
  boundary_protection: [
    'electric_fence', 'metal_fence', 'wooden_fence', 'stone_wall', 'bio_fence_gliricidia', 'bio_fence_premna',
    'bio_fence_hibiscus', 'cement_wall', 'no_fencing',
  ],
  compost_vendor: ['self', 'jaivorg'],
  food_forest_type: ['stand_alone', 'surrounding_house'],
  addons: ['apiculture', 'fish_farming', 'electric_fence', 'bio_fence', 'live_shading_repetition'],
} as const;

export type ChoiceField = keyof typeof CHOICES;
export const NURSE_PLANTS = ['Banana', 'Papaya'] as const;
export const TIERS = ['big', 'medium', 'small', 'nurse'] as const;
export const SYMPTOMS = ['yellow_leaves', 'wilting', 'spots', 'pest_damage', 'fungus'] as const;
export const ALERT_TYPES = ['irrigation', 'pruning', 'water_logging', 'fire', 'planting', 'filter_cleaning', 'other'] as const;

export function options(field: ChoiceField): Option[] {
  return CHOICES[field].map((value) => ({ value, label: choiceLabel(field, value) }));
}
