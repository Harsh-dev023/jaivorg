import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { ForestFilters } from '../../api/types';
import { Button, ChipSelect, Field, Label, MultiChipSelect, Row } from '../../components/ui';
import { ChoiceField, options } from '../../lib/choices';
import { cleanNumber } from '../../lib/validation';
import { space } from '../../theme';
import { adminStore } from './adminStore';
import { AdminShell } from './AdminShell';

const MULTI: [ChoiceField, string][] = [
  ['present_stage', 'registration.presentStage'],
  ['water_source', 'registration.waterSource'],
  ['irrigation_method', 'registration.irrigationMethod'],
  ['soil_type', 'registration.soilType'],
  ['wind_condition', 'registration.windCondition'],
  ['land_type', 'registration.landType'],
  ['slope_details', 'registration.slopeDetails'],
  ['boundary_protection', 'registration.boundaryProtection'],
  ['compost_vendor', 'registration.compostVendor'],
  ['food_forest_type', 'registration.forestType'],
];

/** Filter Food Forests: every filter on one scrollable page. */
export function FilterScreen({ navigation }: any) {
  const { t } = useTranslation();
  const [f, setF] = useState<ForestFilters>({ ...adminStore.get().filters });
  const set = (k: string, v: any) => setF((prev) => ({ ...prev, [k]: v }));
  const yesNo = [{ value: '', label: t('admin.anyValue') }, { value: 'true', label: t('common.yes') }, { value: 'false', label: t('common.no') }];

  const range = (label: string, minKey: string, maxKey: string) => (
    <View style={{ marginBottom: space.sm }}>
      <Label>{label}</Label>
      <Row>
        <Field style={{ flex: 1 }} placeholder={t('admin.from')} keyboardType="decimal-pad" value={String(f[minKey] ?? '')} onChangeText={(v) => set(minKey, cleanNumber(v))} />
        <Field style={{ flex: 1 }} placeholder={t('admin.to')} keyboardType="decimal-pad" value={String(f[maxKey] ?? '')} onChangeText={(v) => set(maxKey, cleanNumber(v))} />
      </Row>
    </View>
  );

  const apply = () => {
    adminStore.set({ filters: f, selected: [] });
    navigation.goBack();
  };

  return (
    <AdminShell
      title={t('admin.filterTitle')}
      footer={
        <Row>
          <Button title={t('admin.clearFilters')} variant="secondary" onPress={() => setF({})} style={{ flex: 1 }} />
          <Button title={t('admin.applyFilters')} icon="checkmark" onPress={apply} style={{ flex: 2 }} />
        </Row>
      }
    >
      {range(t('admin.sizeRange'), 'plot_area_min', 'plot_area_max')}
      {MULTI.slice(0, 3).map(([k, label]) => <MultiChipSelect key={k} label={t(label)} options={options(k)} value={(f[k] as string[]) ?? []} onChange={(v) => set(k, v)} />)}
      {range(t('admin.waterRange'), 'water_usage_min', 'water_usage_max')}
      {MULTI.slice(3, 9).map(([k, label]) => <MultiChipSelect key={k} label={t(label)} options={options(k)} value={(f[k] as string[]) ?? []} onChange={(v) => set(k, v)} />)}
      {range(t('admin.expenseRange'), 'expense_min', 'expense_max')}
      {MULTI.slice(9).map(([k, label]) => <MultiChipSelect key={k} label={t(label)} options={options(k)} value={(f[k] as string[]) ?? []} onChange={(v) => set(k, v)} />)}
      <ChipSelect label={t('registration.waterLogging')} options={yesNo} value={String(f.water_logging_area ?? '')} onChange={(v) => set('water_logging_area', v)} />
      <ChipSelect label={t('registration.fireProne')} options={yesNo} value={String(f.fire_prone_area ?? '')} onChange={(v) => set('fire_prone_area', v)} />
      <ChipSelect label={t('registration.waterFilter')} options={yesNo} value={String(f.uses_water_filter ?? '')} onChange={(v) => set('uses_water_filter', v)} />
      {range(t('admin.ageYears'), 'age_min', 'age_max')}
    </AdminShell>
  );
}
