import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './en.json';
import ml from './ml.json';

const LANG_KEY = 'jaivorg.language';
export type Lang = 'en' | 'ml';

const deviceLang = getLocales()[0]?.languageCode === 'ml' ? 'ml' : 'en';

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ml: { translation: ml } },
  lng: deviceLang,
  fallbackLng: 'en', // admin-only strings are English; any missing Malayalam key falls back too
  interpolation: { escapeValue: false },
  returnNull: false,
});

AsyncStorage.getItem(LANG_KEY).then((saved) => {
  if (saved === 'en' || saved === 'ml') i18n.changeLanguage(saved);
});

export async function setLanguage(lang: Lang) {
  await AsyncStorage.setItem(LANG_KEY, lang);
  await i18n.changeLanguage(lang);
}

/** Label for a server enum value, e.g. choiceLabel('soil_type', 'laterite'). */
export function choiceLabel(field: string, value?: string | null) {
  if (!value) return i18n.t('common.notSet');
  return i18n.t(`choices.${field}.${value}`, { defaultValue: value });
}

export function stageLabel(key: string) {
  const m = /^year_(\d+)$/.exec(key);
  if (m) return i18n.t('stages.year_n', { count: Number(m[1]) });
  return i18n.t(`stages.${key}`, { defaultValue: key });
}

export function formatDate(value?: string | null) {
  if (!value) return i18n.t('common.notSet');
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  const months = i18n.t('months', { returnObjects: true }) as string[];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatNumber(value?: number | string | null, digits = 0) {
  if (value === null || value === undefined || value === '') return i18n.t('common.notSet');
  const n = Number(value);
  return n.toLocaleString('en-IN', { maximumFractionDigits: digits });
}

export default i18n;
