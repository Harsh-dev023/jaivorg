export type Role = 'user' | 'admin' | 'super_admin';

export interface User {
  id: number;
  name: string;
  email: string | null;
  phone: string;
  address: string;
  photo: string | null;
  work_photo: string | null;
  work_description: string;
  tags: string[];
  role: Role;
  preferred_language: 'en' | 'ml';
  date_joined: string;
}

export interface AuthResponse {
  access: string;
  refresh: string;
  user: User;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export type Tier = 'big' | 'medium' | 'small' | 'nurse';

export interface PlantRow {
  id?: number;
  tier: Tier;
  plant: string;
  breed: string;
  count: number;
  is_existing: boolean;
}

/** Every registration field; numbers travel as strings (Django decimals). */
export interface ForestFields {
  plot_address: string;
  location: string;
  latitude: string | null;
  longitude: string | null;
  plot_area_cents: string | null;
  starting_date: string | null;
  land_type: string;
  slope_details: string;
  present_stage: string;
  water_source: string;
  irrigation_method: string;
  daily_water_usage_litres: string | null;
  soil_type: string;
  wind_condition: string;
  boundary_protection: string[];
  compost_vendor: string;
  total_expenditure: string | null;
  food_forest_type: string;
  addons: string[];
  min_temperature_c: string | null;
  max_temperature_c: string | null;
  humidity_percent: string | null;
  max_wind_speed_kmph: string | null;
  annual_rainfall_cm: string | null;
  elevation_feet: string | null;
  uses_water_filter: boolean;
  water_logging_area: boolean;
  fire_prone_area: boolean;
  field_sketch: string | null;
  plants: PlantRow[];
}

export interface FoodForest extends ForestFields {
  id: number;
  code: string;
  name: string;
  owner_name: string;
  status: 'draft' | 'submitted';
  draft_step: number;
  expenditure_per_pit: string | null;
  created_at: string;
  updated_at: string;
  submitted_at: string | null;
}

export interface AdminFoodForest extends FoodForest {
  owner_id: number;
  owner_phone: string;
  owner_email: string | null;
  registration_token_code: string | null;
  soil_tests: SoilTest[];
  last_jeevamrutham: string | null;
  age_days: number | null;
}

export interface ForestListItem {
  id: number;
  code: string;
  name: string;
  owner_name: string;
  owner_phone?: string;
  status: 'draft' | 'submitted';
  draft_step?: number;
  plot_area_cents: string | null;
  location: string;
  plot_address?: string;
  present_stage: string;
  land_type: string;
  latitude: string | null;
  longitude: string | null;
  starting_date: string | null;
  cover_photo: string | null;
  tree_count: number;
  species_count: number;
  distance_km?: number | null;
}

export interface PlantTableRow {
  tier: Tier;
  plant: string;
  breed: string;
  count: number;
}

export interface Overview {
  id: number;
  code: string;
  name: string;
  status: string;
  present_stage: string;
  species_count: number;
  tree_count: number;
  days_since_planted: number | null;
  starting_date: string | null;
  last_jeevamrutham: string | null;
  days_since_jeevamrutham: number | null;
  average_water_usage: number | null;
  field_sketch: string | null;
  latitude: string | null;
  longitude: string | null;
  plant_table: PlantTableRow[];
}

export interface Photo {
  id: number;
  stage: string;
  slot: number;
  url: string;
  thumb_url: string;
  taken_at: string | null;
}

export interface PhotoStage {
  key: string;
  label: string;
  unlocked: boolean;
  unlock_date: string | null;
  slots: (Photo | null)[];
}

export interface SoilTest {
  id: number;
  tested_on: string;
  ph: string;
  moisture: string | null;
  npk: string;
  phosphate: string | null;
  organic_carbon: string | null;
}

export interface KnowledgeItem {
  id: number;
  title: string;
  category: string;
  category_label: string;
  item_type: 'video' | 'pdf' | 'link' | 'article';
  description: string;
  url: string;
  file: string | null;
  thumbnail: string | null;
  order: number;
  is_published: boolean;
}

export interface FAQ {
  id: number;
  question: string;
  answer: string;
  order: number;
  is_published: boolean;
}

export interface Highlight {
  id: number;
  week_start: string;
  image: string | null;
  caption: string;
  food_forest: number | null;
  food_forest_name: string | null;
  owner_name: string | null;
  location: string | null;
}

export type PostStatus = 'open' | 'answered' | 'resolved';

export interface Reply {
  id: number;
  author_name: string;
  author_role: Role;
  body: string;
  is_expert: boolean;
  created_at: string;
}

export interface Post {
  id: number;
  author_name: string;
  plant_label: string;
  food_forest: number | null;
  description: string;
  symptom_tags: string[];
  status: PostStatus;
  photos: string[];
  reply_count: number;
  is_mine: boolean;
  created_at: string;
  resolved_at: string | null;
  replies?: Reply[];
}

export interface InboxItem {
  id: number;
  alert_type: string;
  category: 'critical' | 'informative';
  title: string;
  message: string;
  food_forest: number | null;
  food_forest_name: string | null;
  created_at: string;
  read_at: string | null;
}

export interface NotificationLog {
  id: number;
  alert_type: string;
  category: 'critical' | 'informative';
  title: string;
  message: string;
  source: 'auto' | 'manual';
  created_by_name: string | null;
  recipient_count: number;
  delivered: number;
  read: number;
  created_at: string;
}

export interface ExportJob {
  id: number;
  format: 'pdf' | 'xlsx';
  status: 'pending' | 'running' | 'done' | 'failed';
  row_count: number;
  error: string;
  download_url: string | null;
}

export interface RegistrationToken {
  id: number;
  code: string;
  note: string;
  issued_by_name: string | null;
  issued_at: string;
  used_by_name: string | null;
  used_at: string | null;
  status: 'unused' | 'used' | 'expired';
}

export interface SeasonConfig {
  monsoon_start_month: number;
  monsoon_start_day: number;
  monsoon_end_month: number;
  monsoon_end_day: number;
  summer_start_month: number;
  summer_start_day: number;
  summer_end_month: number;
  summer_end_day: number;
  pre_monsoon_days: number;
}

export interface AlertRule {
  id: number;
  alert_type: string;
  label: string;
  enabled: boolean;
  interval_days: number | null;
  title: string;
  message: string;
  last_run_at: string | null;
}

export interface AdminUser {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  role: Role;
  is_active: boolean;
  is_locked: boolean;
  forest_count: number;
}

export interface Analytics {
  tiles: {
    food_forest_count: number;
    species_diversity: number;
    trees_planted: number;
    average_water_usage: number | null;
    total_area_cents: number | null;
    average_plot_size_cents: number | null;
    average_days_since_planted: number | null;
    new_plantation: Record<Tier, number>;
  };
  water_usage_trend: { year: number; months: { month: number; litres: number | null }[] };
  plant_diversity: { plant: string; count: number }[];
  stages: { stage: string; label: string; count: number }[];
  years: number[];
}

export type FilterValue = string | string[] | boolean | number | undefined | null;
export type ForestFilters = Record<string, FilterValue>;
