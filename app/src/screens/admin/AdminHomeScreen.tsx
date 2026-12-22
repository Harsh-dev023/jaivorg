import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../auth/AuthContext';
import { Screen } from '../../components/Screen';
import { Button } from '../../components/ui';
import { colors, radius, space } from '../../theme';
import { ADMIN_MENU, useWide } from './AdminShell';
import { AnalyticsScreen } from './AnalyticsScreen';

/** Admin dashboard menu (phone). On desktop the sidebar is always visible, so land on Overview. */
export function AdminHomeScreen({ navigation }: any) {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const wide = useWide();
  if (wide) return <AnalyticsScreen navigation={navigation} route={{ params: {} }} />;
  return (
    <Screen title={t('admin.dashboard')} showBack={false} showHome={false}>
      {ADMIN_MENU.filter((m) => !m.superOnly || user?.role === 'super_admin').map((m) => (
        <Pressable key={m.route} onPress={() => navigation.navigate(m.route)} style={({ pressed }) => [styles.item, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <Ionicons name={m.icon} size={26} color={colors.white} />
          <Text style={styles.text}>{t(m.label)}</Text>
        </Pressable>
      ))}
      <Button title={t('admin.logout')} variant="danger" icon="log-out-outline" onPress={logout} style={{ marginTop: space.md }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.forest, borderRadius: radius.md, padding: space.lg, marginBottom: space.md, minHeight: 64 },
  text: { color: colors.white, fontSize: 18, fontWeight: '700' },
});
