import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { ForestListItem } from '../api/types';
import { choiceLabel, formatNumber } from '../i18n';
import { colors, radius, space } from '../theme';
import { Badge } from './ui';

/** Card from the wireframe: photo, owner name, cents, location, stage, map pin. */
export function ForestCard({ forest, onPress, selected, onToggle, onPin }: { forest: ForestListItem; onPress: () => void; selected?: boolean; onToggle?: () => void; onPin?: () => void }) {
  const { t } = useTranslation();
  return (
    <Pressable onPress={onPress} onLongPress={onToggle} accessibilityRole="button" style={({ pressed }) => [styles.card, selected && styles.selected, pressed && { opacity: 0.85 }]}>
      {onToggle && (
        <Pressable onPress={onToggle} accessibilityRole="checkbox" accessibilityState={{ checked: !!selected }} style={styles.check} hitSlop={8}>
          <Ionicons name={selected ? 'checkbox' : 'square-outline'} size={26} color={colors.forest} />
        </Pressable>
      )}
      {forest.cover_photo ? (
        <Image source={{ uri: forest.cover_photo }} style={styles.photo} contentFit="cover" transition={150} />
      ) : (
        <View style={[styles.photo, { alignItems: 'center', justifyContent: 'center' }]}>
          <Ionicons name="leaf" size={32} color={colors.leaf} />
        </View>
      )}
      <View style={{ flex: 1, padding: space.md }}>
        <Text style={styles.name} numberOfLines={1}>
          {forest.owner_name}
        </Text>
        <Text style={styles.meta}>{t('common.cents', { value: formatNumber(forest.plot_area_cents, 1) })}</Text>
        <Text style={styles.meta} numberOfLines={1}>
          {forest.location || forest.code}
          {forest.distance_km != null ? ` · ${t('nearby.kmAway', { km: forest.distance_km })}` : ''}
        </Text>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
          {forest.present_stage ? <Badge text={choiceLabel('present_stage', forest.present_stage)} /> : null}
          {forest.status === 'draft' ? <Badge text="Draft" color={colors.warning} /> : null}
        </View>
      </View>
      {onPin && forest.latitude ? (
        <Pressable onPress={onPin} accessibilityLabel={t('common.map')} style={styles.pin} hitSlop={8}>
          <Ionicons name="location" size={26} color={colors.forest} />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: radius.md,
    marginBottom: space.md,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
    elevation: 1,
  },
  selected: { borderColor: colors.forest, backgroundColor: colors.mint },
  photo: { width: 96, height: 104, backgroundColor: colors.mint },
  name: { fontSize: 17, fontWeight: '700', color: colors.text },
  meta: { fontSize: 14, color: colors.muted, marginTop: 2 },
  check: { paddingLeft: space.sm },
  pin: { padding: space.md },
});
