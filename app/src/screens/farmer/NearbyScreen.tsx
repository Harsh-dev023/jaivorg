import * as Location from 'expo-location';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useNearby, usePublicForest } from '../../api/hooks';
import { ForestCard } from '../../components/ForestCard';
import { ForestMap } from '../../components/ForestMap';
import { Screen } from '../../components/Screen';
import { Body, Button, Card, Empty, ErrorView, Field, H1, Loading, Row, Tile } from '../../components/ui';
import { choiceLabel, formatNumber } from '../../i18n';
import { colors, space } from '../../theme';
import { PlantTable } from './OverviewScreen';

export function NearbyScreen({ navigation }: any) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [view, setView] = useState<'list' | 'map'>('list');
  const [autoText, setAutoText] = useState<string | null>(null);

  // default to the phone's location (e.g. "Palakkad") and sort by distance
  useEffect(() => {
    (async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (!perm.granted) return;
        const pos = await Location.getLastKnownPositionAsync() ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
        if (!pos) return;
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        try {
          const [place] = await Location.reverseGeocodeAsync(pos.coords);
          const town = place?.city || place?.subregion || place?.district;
          if (town) {
            setText((v) => v || town);
            setAutoText(town);
          }
        } catch {}
      } catch {}
    })();
  }, []);

  useEffect(() => {
    const id = setTimeout(() => setQuery(text), 400);
    return () => clearTimeout(id);
  }, [text]);

  // The GPS-filled town is only a hint: all food forests are shown by default, nearest first.
  // Typing a place or name filters the list.
  const q = useNearby({ q: coords && query === autoText ? undefined : query, lat: coords?.lat, lng: coords?.lng });
  const items = q.data?.pages.flatMap((p) => p.results) ?? [];
  const points = items.filter((f) => f.latitude && f.longitude).map((f) => ({ id: f.id, latitude: Number(f.latitude), longitude: Number(f.longitude), title: f.owner_name, description: `${f.location} · ${t('common.cents', { value: f.plot_area_cents })}` }));

  return (
    <Screen title={t('nearby.title')}>
      <Field label={t('nearby.enterLocation')} placeholder={t('nearby.locationPlaceholder')} value={text} onChangeText={setText} returnKeyType="search" />
      <Row style={{ marginBottom: space.md }}>
        <Button title={t('nearby.list')} icon="list" variant={view === 'list' ? 'primary' : 'secondary'} onPress={() => setView('list')} style={{ flex: 1 }} />
        <Button title={t('nearby.map')} icon="map" variant={view === 'map' ? 'primary' : 'secondary'} onPress={() => setView('map')} style={{ flex: 1 }} />
      </Row>
      {q.isLoading ? <Loading /> : q.error ? <ErrorView onRetry={q.refetch} /> : (
        <>
          {view === 'map' && points.length > 0 && <ForestMap points={points} height={380} onPressPoint={(id) => navigation.navigate('PublicForest', { forestId: id })} />}
          {!items.length && <Empty message={t('common.noResults')} />}
          {view === 'list' && items.map((f) => <ForestCard key={f.id} forest={f} onPress={() => navigation.navigate('PublicForest', { forestId: f.id })} />)}
          {q.hasNextPage && <Button title={t('common.loadMore')} variant="secondary" onPress={() => q.fetchNextPage()} loading={q.isFetchingNextPage} />}
        </>
      )}
    </Screen>
  );
}

export function PublicForestScreen({ route }: any) {
  const { t } = useTranslation();
  const q = usePublicForest(route.params.forestId);
  if (q.isLoading) return <Screen title={t('nearby.title')}><Loading /></Screen>;
  if (q.error || !q.data) return <Screen title={t('nearby.title')}><ErrorView onRetry={q.refetch} /></Screen>;
  const f = q.data;
  return (
    <Screen title={f.name}>
      <H1>{f.name}</H1>
      <Body muted style={{ marginBottom: space.md }}>{f.owner_name} · {f.location} · {choiceLabel('present_stage', f.present_stage)}</Body>
      <Row style={{ flexWrap: 'wrap', gap: space.md }}>
        <Tile icon="leaf" label={t('nearby.noTrees')} value={formatNumber(f.tree_count)} />
        <Tile icon="git-branch" color={colors.info} label={t('overview.species')} value={f.species_count} />
      </Row>
      <Card>
        <PlantTable rows={f.plant_table} />
      </Card>
      {f.latitude && f.longitude ? <ForestMap points={[{ id: f.id, latitude: Number(f.latitude), longitude: Number(f.longitude), title: f.name }]} /> : null}
    </Screen>
  );
}
