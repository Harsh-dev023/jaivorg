import { Image } from 'expo-image';
import React, { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useOverview, useRecordJeevamrutham } from '../../api/hooks';
import type { PlantTableRow } from '../../api/types';
import { DateField, toISODate } from '../../components/DateField';
import { ForestMap } from '../../components/ForestMap';
import { Screen } from '../../components/Screen';
import { Banner, Body, Button, Card, ErrorView, H1, H2, Loading, Row, Tile } from '../../components/ui';
import { choiceLabel, formatDate, formatNumber } from '../../i18n';
import { colors, radius, space } from '../../theme';

export function OverviewScreen({ navigation, route }: any) {
  const forestId: number = route.params.forestId;
  const { t } = useTranslation();
  const q = useOverview(forestId);
  const jeeva = useRecordJeevamrutham(forestId);
  const [editingJ, setEditingJ] = useState(false);
  const [showMap, setShowMap] = useState(false);

  if (q.isLoading) return <Screen title={t('home.myForest')}><Loading /></Screen>;
  if (q.error || !q.data) return <Screen title={t('home.myForest')}><ErrorView onRetry={q.refetch} /></Screen>;
  const o = q.data;

  return (
    <Screen title={o.name} showSync>
      <H1>{o.name}</H1>
      <Body muted style={{ marginBottom: space.md }}>
        {o.code} · {choiceLabel('present_stage', o.present_stage)}
      </Body>
      {o.status === 'draft' && <Banner tone="warning" message={t('overview.draft')} />}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
        <Tile icon="leaf" label={t('overview.species')} value={o.species_count} />
        <Tile icon="calendar" color={colors.info} label={t('overview.daysPlanted')} value={o.days_since_planted ?? '—'} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
        <Tile
          icon="flask"
          color="#B26A00"
          label={t('overview.jeevamrutham')}
          value={o.days_since_jeevamrutham ?? t('overview.jeevamruthamNever')}
          onPress={() => setEditingJ((v) => !v)}
          footer={<Body muted style={{ fontSize: 13 }}>{o.last_jeevamrutham ? formatDate(o.last_jeevamrutham) : ''} ✎</Body>}
        />
        <Tile icon="water" color="#2F6F95" label={t('overview.avgWater')} value={o.average_water_usage != null ? t('common.litres', { value: formatNumber(o.average_water_usage) }) : '—'} />
      </View>
      {editingJ && (
        <Card>
          <DateField
            label={t('overview.jeevamruthamSet')}
            value={o.last_jeevamrutham ?? toISODate(new Date())}
            maximumDate={new Date()}
            onChange={(d) => jeeva.mutate(d, { onSuccess: () => setEditingJ(false) })}
          />
        </Card>
      )}

      <Row style={{ marginVertical: space.md, flexWrap: 'wrap' }}>
        <Button title={t('overview.soilTest')} icon="analytics" onPress={() => navigation.navigate('SoilTest', { forestId })} style={{ flex: 1, minWidth: 140 }} />
        <Button title={t('overview.photographs')} icon="images" onPress={() => navigation.navigate('Photos', { forestId })} style={{ flex: 1, minWidth: 140 }} />
      </Row>
      <Button title={t('overview.updateForest')} icon="create" variant="secondary" onPress={() => navigation.navigate('Registration', { forestId, mode: 'edit' })} style={{ marginBottom: space.lg }} />

      <Card>
        <H2>{t('overview.plantTable')}</H2>
        <PlantTable rows={o.plant_table} />
      </Card>

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <H2>{t('overview.fieldMap')}</H2>
          <Button title={t('overview.showFieldMap')} variant="ghost" onPress={() => setShowMap((v) => !v)} />
        </Row>
        {o.field_sketch ? <Image source={{ uri: o.field_sketch }} style={{ width: '100%', height: 240, borderRadius: radius.sm, backgroundColor: colors.mint }} contentFit="contain" /> : null}
        {showMap && o.latitude && o.longitude ? (
          <ForestMap points={[{ id: o.id, latitude: Number(o.latitude), longitude: Number(o.longitude), title: o.name }]} />
        ) : null}
      </Card>
    </Screen>
  );
}

export function PlantTable({ rows }: { rows: PlantTableRow[] }) {
  const { t } = useTranslation();
  const tiers = ['big', 'medium', 'small', 'nurse'] as const;
  return (
    <View>
      {tiers.map((tier) => {
        const list = rows.filter((r) => r.tier === tier);
        if (!list.length) return null;
        return (
          <View key={tier} style={{ marginBottom: space.md }}>
            <Body style={{ fontWeight: '700', color: colors.forest, marginBottom: 4 }}>{t(`tiers.${tier}`)}</Body>
            <TableRow cells={[t('registration.plant'), t('registration.breed'), t('registration.count')]} header />
            {list.map((r, i) => (
              <TableRow key={i} cells={[r.plant, r.breed || '—', String(r.count)]} />
            ))}
          </View>
        );
      })}
    </View>
  );
}

export function TableRow({ cells, header, widths }: { cells: React.ReactNode[]; header?: boolean; widths?: number[] }) {
  return (
    <View style={{ flexDirection: 'row', backgroundColor: header ? colors.leaf : 'transparent', borderBottomWidth: 1, borderBottomColor: colors.border }}>
      {cells.map((c, i) => (
        <View key={i} style={{ flex: widths?.[i] ?? 1, padding: 8 }}>
          {typeof c === 'string' || typeof c === 'number' ? <Body style={{ color: header ? colors.white : colors.text, fontWeight: header ? '700' : '400', fontSize: 15 }}>{c}</Body> : c}
        </View>
      ))}
    </View>
  );
}
