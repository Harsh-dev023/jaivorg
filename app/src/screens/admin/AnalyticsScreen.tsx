import React, { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useAnalytics } from '../../api/hooks';
import { BarChart, PieChart } from '../../components/Charts';
import { Card, ChipSelect, ErrorView, H2, Loading, Tile } from '../../components/ui';
import { choiceLabel, formatNumber } from '../../i18n';
import { options } from '../../lib/choices';
import { colors, space } from '../../theme';
import { AdminShell } from './AdminShell';

/** Overview / Data Analytics: stat tiles, water usage bars, plant diversity pie; filter by year and stage. */
export function AnalyticsScreen({ route }: any) {
  const { t } = useTranslation();
  const [year, setYear] = useState<string>('');
  const [stage, setStage] = useState<string>('');
  const q = useAnalytics(year ? Number(year) : undefined, stage || undefined);
  const months = t('months', { returnObjects: true }) as string[];
  const title = route?.name === 'AdminAnalytics' ? t('admin.analytics') : t('admin.overview');

  return (
    <AdminShell title={title}>
      {q.isLoading ? <Loading /> : q.error || !q.data ? <ErrorView onRetry={q.refetch} /> : (
        <>
          <ChipSelect label={t('admin.filterYear')} options={[{ value: '', label: t('common.all') }, ...q.data.years.map((y) => ({ value: String(y), label: String(y) }))]} value={year} onChange={setYear} />
          <ChipSelect label={t('admin.filterStage')} options={[{ value: '', label: t('common.all') }, ...options('present_stage')]} value={stage} onChange={setStage} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
            <Tile icon="leaf" label={t('admin.tiles.diversity')} value={q.data.tiles.species_diversity} />
            <Tile icon="git-network" color="#7FA653" label={t('admin.tiles.trees')} value={formatNumber(q.data.tiles.trees_planted)} />
            <Tile icon="water" color={colors.info} label={t('admin.tiles.water')} value={q.data.tiles.average_water_usage != null ? `${formatNumber(q.data.tiles.average_water_usage)} L` : '—'} />
            <Tile icon="resize" color="#B26A00" label={t('admin.tiles.area')} value={`${formatNumber(q.data.tiles.total_area_cents, 1)} c`} />
            <Tile icon="apps" color="#A35C2E" label={t('admin.tiles.avgSize')} value={`${formatNumber(q.data.tiles.average_plot_size_cents, 1)} c`} />
            <Tile icon="calendar" color="#6C8E7B" label={t('admin.tiles.days')} value={q.data.tiles.average_days_since_planted ?? '—'} />
            <Tile icon="albums" color={colors.forest} label={t('admin.tiles.count')} value={q.data.tiles.food_forest_count} />
          </View>
          <Card style={{ marginTop: space.md }}>
            <H2>{t('admin.tiles.newPlantation')}</H2>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
              {(['big', 'medium', 'small', 'nurse'] as const).map((tier) => (
                <Tile key={tier} label={t(`tiers.${tier}`)} value={formatNumber(q.data!.tiles.new_plantation[tier])} />
              ))}
            </View>
          </Card>
          <Card>
            <H2>{t('admin.waterTrend')} · {q.data.water_usage_trend.year}</H2>
            <BarChart data={q.data.water_usage_trend.months.map((m) => ({ label: months[m.month - 1], value: m.litres }))} />
          </Card>
          <Card>
            <H2>{t('admin.plantDiversity')}</H2>
            {q.data.plant_diversity.length ? <PieChart data={q.data.plant_diversity.map((d) => ({ label: d.plant, value: d.count }))} /> : null}
          </Card>
          <Card>
            <H2>{t('fields.stage')}</H2>
            <BarChart color={colors.forest} data={q.data.stages.map((s) => ({ label: choiceLabel('present_stage', s.stage).split(' ')[0], value: s.count }))} />
          </Card>
        </>
      )}
    </AdminShell>
  );
}
