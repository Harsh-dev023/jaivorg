import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Tier } from '../../api/types';
import { Banner, Body, ChipSelect, Field, H2, IconButton } from '../../components/ui';
import { choiceLabel } from '../../i18n';
import { NURSE_PLANTS } from '../../lib/choices';
import { colors, radius, space } from '../../theme';
import { PlantInput, plantErrors } from './form';

/** One tier page: rows of Plant / Breed / Count with a delete icon; + adds a new row. */
export function PlantsEditor({ tier, existing, plants, onChange, showErrors }: { tier: Tier; existing: boolean; plants: PlantInput[]; onChange: (p: PlantInput[]) => void; showErrors: boolean }) {
  const { t } = useTranslation();
  const [touched, setTouched] = useState<Set<number>>(new Set());
  const rows = plants.map((p, index) => ({ p, index })).filter(({ p }) => p.tier === tier && p.is_existing === existing);

  const update = (index: number, patch: Partial<PlantInput>) => {
    onChange(plants.map((p, i) => (i === index ? { ...p, ...patch } : p)));
    setTouched((s) => new Set(s).add(index));
  };
  const add = () => onChange([...plants, { tier, plant: tier === 'nurse' ? 'Banana' : '', breed: '', count: '', is_existing: existing }]);
  const remove = (index: number) => onChange(plants.filter((_, i) => i !== index));
  const total = rows.reduce((s, r) => s + (Number(r.p.count) || 0), 0);

  return (
    <View>
      <Body muted>{existing ? t('registration.existingPlants') : t('registration.newPlantation')}</Body>
      <H2>{t(`tiers.${tier}`)}</H2>
      {tier === 'nurse' && <Banner tone="info" message={t('registration.nurseOnly')} />}
      {rows.map(({ p, index }) => {
        const errors = showErrors || touched.has(index) ? plantErrors(p, t) : {};
        return (
          <View key={index} style={styles.row}>
            <View style={{ flex: 1 }}>
              {tier === 'nurse' ? (
                <ChipSelect
                  label={t('registration.plant')}
                  options={NURSE_PLANTS.map((v) => ({ value: v, label: choiceLabel('nurse_plants', v) }))}
                  value={p.plant}
                  onChange={(v) => update(index, { plant: v })}
                  error={errors.plant}
                />
              ) : (
                <Field label={t('registration.plant')} placeholder={t('registration.plantPlaceholder')} value={p.plant} onChangeText={(v) => update(index, { plant: v })} error={errors.plant} />
              )}
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                <Field
                  style={{ flex: 2 }}
                  label={t('registration.breed')}
                  placeholder={tier === 'nurse' ? (p.plant === 'Papaya' ? 'Red' : 'Poovan') : t('registration.breedPlaceholder')}
                  value={p.breed}
                  onChangeText={(v) => update(index, { breed: v })}
                  error={errors.breed}
                />
                <Field
                  style={{ flex: 1 }}
                  label={t('registration.count')}
                  keyboardType="number-pad"
                  value={p.count}
                  onChangeText={(v) => update(index, { count: v.replace(/[^0-9]/g, '') })}
                  error={errors.count}
                />
              </View>
            </View>
            <IconButton icon="trash-outline" color={colors.danger} label={t('registration.removeTree')} onPress={() => remove(index)} />
          </View>
        );
      })}
      <Pressable onPress={add} accessibilityRole="button" accessibilityLabel={t('registration.addTree')} style={styles.add}>
        <Text style={styles.plus}>＋</Text>
        <Text style={{ color: colors.forest, fontWeight: '700' }}>{t('registration.addTree')}</Text>
      </Pressable>
      {total > 0 && <Body muted style={{ textAlign: 'center' }}>{t('registration.plantsTotal', { count: total })}</Body>}
    </View>
  );
}

export function hasPlantErrors(plants: PlantInput[], tier: Tier, existing: boolean, t: (k: string) => string) {
  return plants.some((p) => p.tier === tier && p.is_existing === existing && Object.keys(plantErrors(p, t)).length > 0);
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: colors.white, borderRadius: radius.md, padding: space.md, marginBottom: space.md, gap: space.sm },
  add: { alignItems: 'center', justifyContent: 'center', padding: space.lg, borderRadius: radius.md, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.leaf, marginBottom: space.md },
  plus: { fontSize: 40, color: colors.forest, lineHeight: 44 },
});

