import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { api, errorMessage } from '../../api/client';
import { fetchAllIds, toQuery, useAdminForests } from '../../api/hooks';
import type { ExportJob, ForestListItem } from '../../api/types';
import { ForestCard } from '../../components/ForestCard';
import { ForestMap } from '../../components/ForestMap';
import { Banner, Body, Button, Card, ChipSelect, Empty, ErrorView, Field, Loading, Row } from '../../components/ui';
import { choiceLabel, formatNumber } from '../../i18n';
import { colors, radius, space } from '../../theme';
import { activeFilterCount, adminStore, currentQuery } from './adminStore';
import { AdminShell, useWide } from './AdminShell';

const SORTS = ['id', 'name', 'location', 'plot_area', 'stage', 'land_type'] as const;
const SORT_LABEL: Record<(typeof SORTS)[number], string> = { id: 'fields.id', name: 'fields.name', location: 'fields.location', plot_area: 'fields.plotArea', stage: 'fields.stage', land_type: 'fields.landType' };

/** Show Food Forests: all by default, search, sort (ID default), multi-select, export, notify. */
export function ForestsScreen({ navigation }: any) {
  const { t } = useTranslation();
  const wide = useWide();
  const filters = adminStore.use((s) => s.filters);
  const sort = adminStore.use((s) => s.sort);
  const selected = adminStore.use((s) => s.selected);
  const [search, setSearch] = useState(adminStore.get().search);
  const [showMap, setShowMap] = useState(false);
  const [exportJob, setExportJob] = useState<ExportJob | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const id = setTimeout(() => adminStore.set({ search }), 350);
    return () => clearTimeout(id);
  }, [search]);
  useEffect(() => () => { if (poll.current) clearInterval(poll.current); }, []);

  const query = { ...filters, search: adminStore.get().search || undefined, sort };
  const q = useAdminForests(query);
  const items = q.data?.pages.flatMap((p) => p.results) ?? [];
  const total = q.data?.pages[0]?.count ?? 0;
  const toggle = (id: number) => adminStore.set((s) => ({ selected: s.selected.includes(id) ? s.selected.filter((x) => x !== id) : [...s.selected, id] }));
  const nFilters = activeFilterCount(filters);

  const startExport = async (format: 'pdf' | 'xlsx') => {
    setExportError(null);
    try {
      const { sort: s, search: sr, ...rest } = currentQuery();
      const job = await api.post<ExportJob>('/api/admin/exports/', { format, filters: { ...toQuery(rest), search: sr }, sort: s, ids: selected });
      setExportJob(job);
      if (poll.current) clearInterval(poll.current);
      poll.current = setInterval(async () => {
        const latest = await api.get<ExportJob>(`/api/admin/exports/${job.id}/`);
        setExportJob(latest);
        if (latest.status === 'done' || latest.status === 'failed') clearInterval(poll.current!);
      }, 1500);
    } catch (err) {
      setExportError(errorMessage(err, t('common.error')));
    }
  };

  const download = (url: string) => (Platform.OS === 'web' ? globalThis.open?.(url, '_blank') : Linking.openURL(url));

  const footer = selected.length ? (
    <Row style={{ flexWrap: 'wrap' }}>
      <Body style={{ fontWeight: '700' }}>{t('admin.selected', { count: selected.length })}</Body>
      <Button title={t('admin.notifySelected')} icon="notifications" onPress={() => navigation.navigate('AdminNotify', { mode: 'selected' })} />
      <Button title={t('admin.clearSelection')} variant="ghost" onPress={() => adminStore.set({ selected: [] })} />
    </Row>
  ) : undefined;

  return (
    <AdminShell title={t('admin.showForests')} footer={footer}>
      <Row style={{ flexWrap: 'wrap', marginBottom: space.sm }}>
        <Field style={{ flex: 1, minWidth: 220, marginBottom: 0 }} placeholder={t('common.search')} value={search} onChangeText={setSearch} returnKeyType="search" />
        <Button title={nFilters ? `${t('admin.filters')} (${nFilters})` : t('admin.filters')} icon="funnel" variant={nFilters ? 'primary' : 'secondary'} onPress={() => navigation.navigate('AdminFilters')} />
        <Button title={t('common.map')} icon="map" variant="secondary" onPress={() => setShowMap((v) => !v)} />
      </Row>
      <ChipSelect label={t('admin.sortBy')} options={SORTS.map((s) => ({ value: s, label: t(SORT_LABEL[s]) }))} value={sort.replace('-', '')} onChange={(v) => adminStore.set({ sort: v === sort.replace('-', '') ? (sort.startsWith('-') ? v : `-${v}`) : v })} />
      <Row style={{ flexWrap: 'wrap', marginBottom: space.md }}>
        <Body muted>{t('admin.results', { count: total })}{sort.startsWith('-') ? ' ↓' : ' ↑'}</Body>
        <Button title={t('admin.selectAll')} variant="ghost" onPress={async () => adminStore.set({ selected: (await fetchAllIds(currentQuery())).ids })} />
        <Text style={{ marginLeft: 'auto', color: colors.muted }}>{t('admin.export')}:</Text>
        <Button title={t('admin.exportPdf')} icon="document" variant="secondary" onPress={() => startExport('pdf')} />
        <Button title={t('admin.exportExcel')} icon="grid" variant="secondary" onPress={() => startExport('xlsx')} />
      </Row>
      {exportError && <Banner tone="error" message={exportError} />}
      {exportJob && (
        <Card style={{ backgroundColor: colors.mint }}>
          {exportJob.status === 'done' && exportJob.download_url ? (
            <Row>
              <Body style={{ flex: 1 }}>{t('admin.exportReady', { count: exportJob.row_count })}</Body>
              <Button title={t('admin.download')} icon="download" onPress={() => download(exportJob.download_url!)} />
            </Row>
          ) : exportJob.status === 'failed' ? (
            <Body style={{ color: colors.danger }}>{exportJob.error || t('common.error')}</Body>
          ) : (
            <Body>{t('admin.exportRunning')}</Body>
          )}
        </Card>
      )}
      {showMap && (
        <ForestMap
          height={360}
          points={items.filter((f) => f.latitude).map((f) => ({ id: f.id, latitude: Number(f.latitude), longitude: Number(f.longitude), title: f.owner_name, description: f.location }))}
          onPressPoint={(id) => navigation.navigate('AdminForestDetail', { forestId: id })}
        />
      )}
      {q.isLoading ? <Loading /> : q.error ? <ErrorView message={errorMessage(q.error, t('common.error'))} onRetry={q.refetch} /> : !items.length ? <Empty message={t('common.noResults')} /> : wide ? (
        <ForestTable items={items} selected={selected} onToggle={toggle} onOpen={(id) => navigation.navigate('AdminForestDetail', { forestId: id })} />
      ) : (
        items.map((f) => (
          <ForestCard key={f.id} forest={f} selected={selected.includes(f.id)} onToggle={() => toggle(f.id)} onPress={() => navigation.navigate('AdminForestDetail', { forestId: f.id })} onPin={() => Linking.openURL(`https://www.google.com/maps?q=${f.latitude},${f.longitude}`)} />
        ))
      )}
      {q.hasNextPage && <Button title={t('common.loadMore')} variant="secondary" onPress={() => q.fetchNextPage()} loading={q.isFetchingNextPage} />}
    </AdminShell>
  );
}

function ForestTable({ items, selected, onToggle, onOpen }: { items: ForestListItem[]; selected: number[]; onToggle: (id: number) => void; onOpen: (id: number) => void }) {
  const { t } = useTranslation();
  const cols = [0.4, 0.7, 0.9, 1.6, 0.8, 1.1, 1, 1, 0.5];
  const head = ['', '', t('fields.id'), t('fields.owner'), t('fields.plotArea'), t('fields.location'), t('fields.stage'), t('fields.landType'), ''];
  return (
    <ScrollView horizontal contentContainerStyle={{ minWidth: '100%' }}>
      <View style={{ flex: 1, minWidth: 900, backgroundColor: colors.white, borderRadius: radius.md, overflow: 'hidden' }}>
        <View style={[styles.tr, { backgroundColor: colors.leaf }]}>
          {head.map((h, i) => <Text key={i} style={[styles.th, { flex: cols[i] }]}>{h}</Text>)}
        </View>
        {items.map((f) => {
          const sel = selected.includes(f.id);
          return (
            <Pressable key={f.id} onPress={() => onOpen(f.id)} style={({ hovered }: any) => [styles.tr, sel && { backgroundColor: colors.mint }, hovered && { backgroundColor: '#F4F8EF' }]}>
              <Pressable onPress={() => onToggle(f.id)} style={{ flex: cols[0] }} accessibilityRole="checkbox" accessibilityState={{ checked: sel }}>
                <Ionicons name={sel ? 'checkbox' : 'square-outline'} size={22} color={colors.forest} />
              </Pressable>
              <View style={{ flex: cols[1] }}>
                {f.cover_photo ? <Image source={{ uri: f.cover_photo }} style={{ width: 44, height: 44, borderRadius: 6 }} /> : <Ionicons name="leaf" size={24} color={colors.leaf} />}
              </View>
              <Text style={[styles.td, { flex: cols[2] }]}>{f.code}</Text>
              <View style={{ flex: cols[3] }}>
                <Text style={[styles.td, { fontWeight: '700' }]}>{f.owner_name}</Text>
                <Text style={{ color: colors.muted, fontSize: 12 }}>{f.owner_phone}</Text>
              </View>
              <Text style={[styles.td, { flex: cols[4] }]}>{formatNumber(f.plot_area_cents, 1)} c</Text>
              <Text style={[styles.td, { flex: cols[5] }]}>{f.location}</Text>
              <Text style={[styles.td, { flex: cols[6] }]}>{choiceLabel('present_stage', f.present_stage)}</Text>
              <Text style={[styles.td, { flex: cols[7] }]}>{choiceLabel('land_type', f.land_type)}</Text>
              <Pressable style={{ flex: cols[8] }} onPress={() => f.latitude && Linking.openURL(`https://www.google.com/maps?q=${f.latitude},${f.longitude}`)} accessibilityLabel={t('common.map')}>
                <Ionicons name="location" size={22} color={f.latitude ? colors.forest : colors.border} />
              </Pressable>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tr: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border, gap: space.sm },
  th: { color: colors.white, fontWeight: '700', fontSize: 13 },
  td: { fontSize: 14, color: colors.text },
});
