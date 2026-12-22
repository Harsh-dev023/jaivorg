import { useQueryClient } from '@tanstack/react-query';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { api, errorMessage } from '../../api/client';
import { toQuery, useNotificationLog } from '../../api/hooks';
import { Badge, Banner, Body, Button, Card, Checkbox, ChipSelect, Field, H2, Label, Row } from '../../components/ui';
import { formatDate } from '../../i18n';
import { ALERT_TYPES } from '../../lib/choices';
import { colors, space } from '../../theme';
import { activeFilterCount, adminStore } from './adminStore';
import { AdminShell } from './AdminShell';

type Mode = 'filters' | 'selected' | 'age';

/** Generate Notifications (Set Notifications). */
export function NotifyScreen({ route }: any) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const log = useNotificationLog();
  const selected = adminStore.use((s) => s.selected);
  const filters = adminStore.use((s) => s.filters);
  const search = adminStore.use((s) => s.search);
  const [alertType, setAlertType] = useState<string>('irrigation');
  const [mode, setMode] = useState<Mode>(route.params?.mode ?? (selected.length ? 'selected' : 'filters'));
  const [years, setYears] = useState(1);
  const [critical, setCritical] = useState(false);
  const [message, setMessage] = useState('');
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const target = () =>
    mode === 'selected' ? { mode, ids: selected } : mode === 'age' ? { mode, years } : { mode, filters: { ...toQuery(filters), search: search || undefined } };

  useEffect(() => {
    setCritical(alertType === 'fire' || alertType === 'water_logging');
  }, [alertType]);

  useEffect(() => {
    if (mode === 'selected' && !selected.length) return setCount(0);
    let alive = true;
    api.post<{ count: number }>('/api/admin/notifications/preview/', target()).then((r) => alive && setCount(r.count)).catch(() => alive && setCount(null));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, years, selected, filters, search]);

  const send = async () => {
    setBusy(true);
    setResult(null);
    try {
      const res = await api.post<{ recipient_count: number }>('/api/admin/notifications/send/', { alert_type: alertType, critical, message, target: target() });
      setResult({ tone: 'success', text: t('admin.sent', { count: res.recipient_count }) });
      setMessage('');
      qc.invalidateQueries({ queryKey: ['notification-log'] });
    } catch (err) {
      setResult({ tone: 'error', text: errorMessage(err, t('common.error')) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminShell title={t('admin.setNotifications')}>
      <Banner tone="info" message={t('admin.autoNote')} />
      <ChipSelect label={t('admin.alertType')} options={ALERT_TYPES.map((a) => ({ value: a, label: t(`alertTypes.${a}`) }))} value={alertType} onChange={setAlertType} />
      <ChipSelect
        label={t('admin.target')}
        options={[
          { value: 'filters', label: `${t('admin.targetFilters')}${activeFilterCount(filters) ? ` (${activeFilterCount(filters)})` : ''}` },
          { value: 'selected', label: `${t('admin.targetSelected')} (${selected.length})` },
          { value: 'age', label: t('admin.targetAge') },
        ]}
        value={mode}
        onChange={(v) => setMode(v as Mode)}
      />
      {mode === 'age' && (
        <View style={{ marginBottom: space.md }}>
          <Label>{t('admin.year')}</Label>
          {/* year slider 1..5+ as large steps, easier to hit than a thin slider */}
          <Row gap={0}>
            {[1, 2, 3, 4, 5].map((y) => (
              <Button key={y} title={y === 5 ? '5+' : String(y)} variant={years === y ? 'primary' : 'secondary'} onPress={() => setYears(y)} style={{ flex: 1, borderRadius: 0 }} />
            ))}
          </Row>
        </View>
      )}
      {count !== null && <Body muted style={{ marginBottom: space.md }}>{t('admin.willReach', { count })}</Body>}
      <Checkbox label={t('admin.criticalAlert')} value={critical} onChange={setCritical} />
      <Field label={t('admin.message')} value={message} onChangeText={setMessage} multiline maxLength={1000} error={message.length > 0 && !message.trim() ? t('common.required') : undefined} />
      {result && <Banner tone={result.tone} message={result.text} />}
      <Button big title={t('admin.sendAlert')} icon="send" onPress={send} loading={busy} disabled={!message.trim() || !count} style={critical ? { backgroundColor: colors.critical, borderColor: colors.critical } : undefined} />

      <H2 style={{ marginTop: space.xl }}>{t('admin.history')}</H2>
      {(log.data?.results ?? []).map((n) => (
        <Card key={n.id} style={{ borderLeftWidth: 5, borderLeftColor: n.category === 'critical' ? colors.critical : colors.leaf }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Body style={{ fontWeight: '700', flex: 1 }}>{n.title}</Body>
            <Badge text={n.source === 'auto' ? 'AUTO' : n.created_by_name ?? 'ADMIN'} color={n.source === 'auto' ? colors.info : colors.forest} />
          </Row>
          <Body muted>{n.message}</Body>
          <Body muted style={{ fontSize: 12, marginTop: 4 }}>
            {formatDate(n.created_at)} · {n.recipient_count} → {n.delivered} delivered · {n.read} read
          </Body>
        </Card>
      ))}
    </AdminShell>
  );
}
