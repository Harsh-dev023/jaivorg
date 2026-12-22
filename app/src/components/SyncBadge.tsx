import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { syncStore } from '../lib/store';
import { flush } from '../lib/sync';
import { colors, space } from '../theme';

/** Shows whether drafts and photos have reached the server. Tapping retries. */
export function SyncBadge() {
  const { t } = useTranslation();
  const online = syncStore.use((s) => s.online);
  const pendingDrafts = syncStore.use((s) => s.pendingDrafts);
  const syncing = syncStore.use((s) => s.syncingDrafts);
  const uploads = syncStore.use((s) => s.uploads);
  const uploadList = Object.values(uploads);
  const pending = pendingDrafts + uploadList.length;
  const failed = uploadList.filter((u) => u.status === 'failed').length;
  const uploading = uploadList.some((u) => u.status === 'uploading');

  let text = t('sync.synced');
  let color = colors.forest;
  let icon: React.ComponentProps<typeof Ionicons>['name'] = 'cloud-done-outline';
  if (!online) {
    text = pending ? `${t('sync.offline')} · ${t('sync.pending', { count: pending })}` : t('sync.offline');
    color = colors.warning;
    icon = 'cloud-offline-outline';
  } else if (failed) {
    text = t('sync.failed');
    color = colors.danger;
    icon = 'alert-circle-outline';
  } else if (syncing || uploading) {
    text = t('sync.syncing');
    color = colors.info;
    icon = 'sync-outline';
  } else if (pending) {
    text = t('sync.pending', { count: pending });
    color = colors.warning;
    icon = 'time-outline';
  }
  return (
    <Pressable onPress={flush} accessibilityRole="button" accessibilityLabel={text} style={[styles.badge, { backgroundColor: `${color}18` }]}>
      <Ionicons name={icon} size={16} color={color} />
      <Text style={[styles.text, { color }]}>{text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.lg, paddingVertical: 6 },
  text: { fontSize: 13, fontWeight: '600' },
});
