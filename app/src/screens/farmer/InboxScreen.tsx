import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { api } from '../../api/client';
import { useInbox } from '../../api/hooks';
import { Screen } from '../../components/Screen';
import { Badge, Body, Button, Card, Empty, ErrorView, H2, Loading, Row } from '../../components/ui';
import { formatDate } from '../../i18n';
import { colors, space } from '../../theme';

/** Every alert the farmer received, so it can be read again. */
export function InboxScreen() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const q = useInbox();
  const items = q.data?.pages.flatMap((p) => p.results) ?? [];
  const refresh = () => qc.invalidateQueries({ queryKey: ['inbox'] });
  return (
    <Screen title={t('inbox.title')}>
      {items.some((i) => !i.read_at) && <Button title={t('inbox.markAllRead')} variant="ghost" icon="checkmark-done" onPress={() => api.post('/api/notifications/read-all/').then(refresh)} />}
      {q.isLoading ? <Loading /> : q.error ? <ErrorView onRetry={q.refetch} /> : !items.length ? <Empty icon="notifications-outline" message={t('inbox.empty')} /> : items.map((n) => {
        const critical = n.category === 'critical';
        return (
          <Card key={n.id} onPress={() => !n.read_at && api.post(`/api/notifications/${n.id}/read/`).then(refresh)} style={[{ borderLeftWidth: 6, borderLeftColor: critical ? colors.critical : colors.leaf }, !n.read_at ? { backgroundColor: '#FBFDF8' } : {}]}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Row>
                <Ionicons name={critical ? 'warning' : 'information-circle'} size={22} color={critical ? colors.critical : colors.leaf} />
                <Badge text={critical ? t('inbox.critical') : t(`alertTypes.${n.alert_type}`)} color={critical ? colors.critical : colors.forest} />
              </Row>
              {!n.read_at && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.critical }} />}
            </Row>
            <H2 style={{ marginTop: space.sm, marginBottom: 2 }}>{n.title}</H2>
            {n.food_forest_name ? <Body muted style={{ fontSize: 13 }}>{n.food_forest_name}</Body> : null}
            <Body style={{ marginTop: 4 }}>{n.message}</Body>
            <Body muted style={{ fontSize: 12, marginTop: 6 }}>{formatDate(n.created_at)}</Body>
          </Card>
        );
      })}
      {q.hasNextPage && <Button title={t('common.loadMore')} variant="secondary" onPress={() => q.fetchNextPage()} />}
    </Screen>
  );
}
