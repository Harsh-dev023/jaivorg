import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import React, { useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { api, errorMessage } from '../../api/client';
import { useAdminForest } from '../../api/hooks';
import type { AdminFoodForest } from '../../api/types';
import { DateField } from '../../components/DateField';
import { ForestMap } from '../../components/ForestMap';
import { Banner, Body, Button, Card, Checkbox, ChipSelect, ErrorView, Field, H1, H2, KeyValue, Loading, MultiChipSelect, Row } from '../../components/ui';
import { choiceLabel, formatDate, formatNumber } from '../../i18n';
import { ChoiceField, options } from '../../lib/choices';
import { cleanNumber } from '../../lib/validation';
import { colors, radius, space } from '../../theme';
import { TableRow } from '../farmer/OverviewScreen';
import { PlantInput } from '../registration/form';
import { PlantsEditor } from '../registration/PlantsEditor';
import { AdminShell } from './AdminShell';

type Kind = 'text' | 'number' | 'date' | 'choice' | 'multi' | 'bool';
const FIELDS: { key: keyof AdminFoodForest; label: string; kind: Kind }[] = [
  { key: 'plot_address', label: 'registration.plotAddress', kind: 'text' },
  { key: 'location', label: 'registration.locationName', kind: 'text' },
  { key: 'plot_area_cents', label: 'registration.plotArea', kind: 'number' },
  { key: 'starting_date', label: 'registration.startingDate', kind: 'date' },
  { key: 'land_type', label: 'registration.landType', kind: 'choice' },
  { key: 'slope_details', label: 'registration.slopeDetails', kind: 'choice' },
  { key: 'present_stage', label: 'registration.presentStage', kind: 'choice' },
  { key: 'water_source', label: 'registration.waterSource', kind: 'choice' },
  { key: 'irrigation_method', label: 'registration.irrigationMethod', kind: 'choice' },
  { key: 'daily_water_usage_litres', label: 'registration.dailyWaterUsage', kind: 'number' },
  { key: 'soil_type', label: 'registration.soilType', kind: 'choice' },
  { key: 'wind_condition', label: 'registration.windCondition', kind: 'choice' },
  { key: 'boundary_protection', label: 'registration.boundaryProtection', kind: 'multi' },
  { key: 'compost_vendor', label: 'registration.compostVendor', kind: 'choice' },
  { key: 'total_expenditure', label: 'registration.totalExpenditure', kind: 'number' },
  { key: 'expenditure_per_pit', label: 'registration.expenditurePerPit', kind: 'text' },
  { key: 'food_forest_type', label: 'registration.forestType', kind: 'choice' },
  { key: 'addons', label: 'registration.addons', kind: 'multi' },
  { key: 'min_temperature_c', label: 'registration.minTemp', kind: 'number' },
  { key: 'max_temperature_c', label: 'registration.maxTemp', kind: 'number' },
  { key: 'humidity_percent', label: 'registration.humidity', kind: 'number' },
  { key: 'max_wind_speed_kmph', label: 'registration.maxWind', kind: 'number' },
  { key: 'annual_rainfall_cm', label: 'registration.rainfall', kind: 'number' },
  { key: 'elevation_feet', label: 'registration.elevation', kind: 'number' },
  { key: 'uses_water_filter', label: 'registration.waterFilter', kind: 'bool' },
  { key: 'water_logging_area', label: 'registration.waterLogging', kind: 'bool' },
  { key: 'fire_prone_area', label: 'registration.fireProne', kind: 'bool' },
];
const READ_ONLY = new Set(['expenditure_per_pit']);

function display(f: AdminFoodForest, key: keyof AdminFoodForest, kind: Kind, t: (k: string) => string) {
  const v = f[key] as any;
  if (kind === 'bool') return v ? t('common.yes') : t('common.no');
  if (kind === 'choice') return choiceLabel(key as string, v);
  if (kind === 'multi') return (v as string[]).map((x) => choiceLabel(key as string, x)).join(', ') || '—';
  if (kind === 'date') return formatDate(v);
  if (key === 'total_expenditure' || key === 'expenditure_per_pit') return v ? `₹ ${formatNumber(v, 2)}` : '—';
  return v === null || v === '' ? '—' : String(v);
}

/** Food Forest Details (admin): every registration field on one page, each with Update. */
export function ForestDetailScreen({ navigation, route }: any) {
  const id: number = route.params.forestId;
  const { t } = useTranslation();
  const qc = useQueryClient();
  const q = useAdminForest(id);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<any>(null);
  const [plants, setPlants] = useState<PlantInput[] | null>(null);
  const [showMap, setShowMap] = useState(false);
  const [showPlants, setShowPlants] = useState(true);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  const save = async (body: Record<string, unknown>) => {
    setMessage(null);
    try {
      await api.patch(`/api/admin/forests/${id}/`, body);
      await qc.invalidateQueries({ queryKey: ['admin-forest', id] });
      qc.invalidateQueries({ queryKey: ['admin-forests'] });
      setEditing(null);
      setPlants(null);
      setMessage({ tone: 'success', text: t('admin.updated') });
    } catch (err) {
      setMessage({ tone: 'error', text: errorMessage(err, t('common.error')) });
    }
  };

  const remove = async () => {
    const go = async () => {
      await api.del(`/api/admin/forests/${id}/`);
      qc.invalidateQueries({ queryKey: ['admin-forests'] });
      navigation.goBack();
    };
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(t('admin.confirmDeleteForest'))) await go();
    } else Alert.alert(t('admin.deleteForest'), t('admin.confirmDeleteForest'), [{ text: t('common.cancel') }, { text: t('common.delete'), style: 'destructive', onPress: go }]);
  };

  if (q.isLoading) return <AdminShell title={t('admin.details')}><Loading /></AdminShell>;
  if (q.error || !q.data) return <AdminShell title={t('admin.details')}><ErrorView onRetry={q.refetch} /></AdminShell>;
  const f = q.data;

  const editor = (key: string, kind: Kind) => {
    if (kind === 'choice') return <ChipSelect options={options(key as ChoiceField)} value={draft} onChange={setDraft} />;
    if (kind === 'multi') return <MultiChipSelect options={options(key as ChoiceField)} value={draft ?? []} onChange={setDraft} exclusive={key === 'boundary_protection' ? 'no_fencing' : undefined} />;
    if (kind === 'bool') return <Checkbox label={t('common.yes')} value={!!draft} onChange={setDraft} />;
    if (kind === 'date') return <DateField value={draft} onChange={setDraft} />;
    if (kind === 'number') return <Field keyboardType="decimal-pad" value={String(draft ?? '')} onChangeText={(v) => setDraft(cleanNumber(v, key.includes('temperature') || key === 'elevation_feet'))} />;
    return <Field value={draft ?? ''} onChangeText={setDraft} multiline={key === 'plot_address'} />;
  };

  return (
    <AdminShell title={t('admin.details')}>
      <Row style={{ flexWrap: 'wrap', marginBottom: space.md }}>
        <Button title={t('common.map')} icon="map" variant="secondary" onPress={() => setShowMap((v) => !v)} />
        <Button title={t('admin.showPlantDetails')} icon="leaf" variant="secondary" onPress={() => setShowPlants((v) => !v)} />
        <Button title={t('admin.viewPhotos')} icon="images" variant="secondary" onPress={() => navigation.navigate('AdminPhotos', { forestId: id, admin: true })} />
      </Row>
      {message && <Banner tone={message.tone} message={message.text} />}
      {showMap && f.latitude && f.longitude ? <ForestMap points={[{ id: f.id, latitude: Number(f.latitude), longitude: Number(f.longitude), title: f.name }]} /> : null}

      <H1>{f.name}</H1>
      <Card>
        <H2>{t('admin.details')}</H2>
        <KeyValue label={t('registration.forestId')} value={f.code} />
        <KeyValue label={t('admin.ownerName')} value={f.owner_name} />
        <KeyValue
          label={t('admin.phoneNo')}
          value={f.owner_phone}
          right={<Button title={t('common.dial')} icon="call" variant="light" onPress={() => Linking.openURL(`tel:${f.owner_phone}`)} />}
        />
        <KeyValue label="Token" value={f.registration_token_code ?? '—'} />
        <KeyValue label={t('overview.jeevamrutham')} value={f.last_jeevamrutham ? formatDate(f.last_jeevamrutham) : '—'} />
        {FIELDS.map(({ key, label, kind }) => (
          <View key={key}>
            <KeyValue
              label={t(label)}
              value={display(f, key, kind, t)}
              right={!READ_ONLY.has(key) && editing !== key ? (
                <Pressable onPress={() => { setEditing(key); setDraft(f[key] ?? (kind === 'multi' ? [] : '')); }} accessibilityRole="button">
                  <Text style={{ color: colors.forest, fontWeight: '700' }}>{t('common.update')}</Text>
                </Pressable>
              ) : null}
            />
            {editing === key && (
              <View style={{ backgroundColor: colors.mint, padding: space.md, borderRadius: radius.sm, marginVertical: space.sm }}>
                {editor(key, kind)}
                <Row>
                  <Button title={t('common.save')} onPress={() => save({ [key]: kind === 'number' && draft === '' ? null : draft })} style={{ flex: 1 }} />
                  <Button title={t('common.cancel')} variant="ghost" onPress={() => setEditing(null)} />
                </Row>
              </View>
            )}
          </View>
        ))}
      </Card>

      {showPlants && (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <H2>{t('admin.treeTable')}</H2>
            {plants === null ? (
              <Button title={t('common.update')} variant="ghost" onPress={() => setPlants(f.plants.map((p) => ({ ...p, count: String(p.count) })))} />
            ) : (
              <Row>
                <Button title={t('common.save')} onPress={() => save({ plants: plants.map((p) => ({ ...p, count: Number(p.count) })) })} />
                <Button title={t('common.cancel')} variant="ghost" onPress={() => setPlants(null)} />
              </Row>
            )}
          </Row>
          {plants !== null ? (
            (['big', 'medium', 'small', 'nurse'] as const).map((tier) => <PlantsEditor key={tier} tier={tier} existing={false} plants={plants} onChange={setPlants} showErrors={false} />)
          ) : (
            (['big', 'medium', 'small', 'nurse'] as const).map((tier) => {
              const rows = f.plants.filter((p) => p.tier === tier);
              return (
                <View key={tier} style={{ marginBottom: space.md }}>
                  <Body style={{ fontWeight: '700', color: colors.forest }}>{t(`tiers.${tier}`)}</Body>
                  <TableRow header cells={[t('registration.plant'), t('registration.breed'), t('registration.count')]} />
                  {rows.length ? rows.map((p, i) => <TableRow key={i} cells={[p.plant + (p.is_existing ? ' *' : ''), p.breed || '—', String(p.count)]} />) : <TableRow cells={['—', '', '']} />}
                </View>
              );
            })
          )}
        </Card>
      )}

      <Card>
        <H2>{t('overview.fieldMap')}</H2>
        {f.field_sketch ? <Image source={{ uri: f.field_sketch }} style={{ width: '100%', height: 280, borderRadius: radius.sm }} contentFit="contain" /> : <Body muted>—</Body>}
      </Card>

      <Card>
        <H2>{t('admin.soilTests')}</H2>
        <ScrollView horizontal>
          <View style={{ minWidth: 560 }}>
            <TableRow header cells={[t('soil.date'), t('soil.phShort'), t('soil.moistureShort'), t('soil.npk'), t('soil.phosphate'), t('soil.ocShort')]} />
            {f.soil_tests.map((s) => <TableRow key={s.id} cells={[formatDate(s.tested_on), s.ph, s.moisture ?? '—', s.npk || '—', s.phosphate ?? '—', s.organic_carbon ?? '—']} />)}
          </View>
        </ScrollView>
      </Card>

      <Button title={t('admin.deleteForest')} variant="danger" icon="trash" onPress={remove} />
    </AdminShell>
  );
}
