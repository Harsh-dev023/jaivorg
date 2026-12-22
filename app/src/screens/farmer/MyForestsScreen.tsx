import React from 'react';
import { useTranslation } from 'react-i18next';

import { useMyForests } from '../../api/hooks';
import { ForestCard } from '../../components/ForestCard';
import { Screen } from '../../components/Screen';
import { Empty, ErrorView, Loading } from '../../components/ui';

export function MyForestsScreen({ navigation }: any) {
  const { t } = useTranslation();
  const q = useMyForests();
  if (q.isLoading) return <Screen title={t('home.myForest')}><Loading /></Screen>;
  if (q.error) return <Screen title={t('home.myForest')}><ErrorView onRetry={q.refetch} /></Screen>;
  const items = (q.data?.results ?? []).filter((f) => f.status === 'submitted');
  return (
    <Screen title={t('home.myForest')}>
      {!items.length && <Empty message={t('common.noResults')} />}
      {items.map((f) => (
        <ForestCard key={f.id} forest={{ ...f, owner_name: f.name }} onPress={() => navigation.navigate('Overview', { forestId: f.id })} />
      ))}
    </Screen>
  );
}
