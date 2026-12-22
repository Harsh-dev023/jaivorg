import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../auth/AuthContext';
import { Screen } from '../../components/Screen';
import type { IconName } from '../../components/ui';
import { colors, fonts, space, WIDE_BREAKPOINT } from '../../theme';

export const ADMIN_MENU: { route: string; label: string; icon: IconName; superOnly?: boolean }[] = [
  { route: 'AdminOverview', label: 'admin.overview', icon: 'speedometer' },
  { route: 'AdminForests', label: 'admin.showForests', icon: 'leaf' },
  { route: 'AdminNotify', label: 'admin.generateNotifications', icon: 'notifications' },
  { route: 'AdminFaq', label: 'admin.manageFaq', icon: 'help-circle' },
  { route: 'AdminAnalytics', label: 'admin.analytics', icon: 'bar-chart' },
  { route: 'AdminCommunity', label: 'admin.communityPosts', icon: 'chatbubbles' },
  { route: 'AdminTokens', label: 'admin.tokens', icon: 'key' },
  { route: 'AdminKnowledge', label: 'admin.knowledge', icon: 'book' },
  { route: 'AdminSeason', label: 'admin.season.title', icon: 'rainy' },
  { route: 'AdminUsers', label: 'admin.users', icon: 'people', superOnly: true },
];

export function useWide() {
  return useWindowDimensions().width >= WIDE_BREAKPOINT;
}

/** Desktop: a fixed sidebar with the admin menu. Phone: the normal screen with top bar. */
export function AdminShell({ title, children, scroll = true, footer }: { title: string; children: React.ReactNode; scroll?: boolean; footer?: React.ReactNode }) {
  const wide = useWide();
  const nav = useNavigation<any>();
  const route = useRoute();
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  if (!wide) return <Screen title={title} scroll={scroll} footer={footer} maxWidth={900}>{children}</Screen>;
  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.sidebar}>
        <Text style={styles.brand}>Jaivorg</Text>
        <Text style={styles.who}>{user?.name}</Text>
        <ScrollView>
          {ADMIN_MENU.filter((m) => !m.superOnly || user?.role === 'super_admin').map((m) => {
            const active = route.name === m.route || (m.route === 'AdminForests' && ['AdminForestDetail', 'AdminFilters'].includes(route.name));
            return (
              <Pressable key={m.route} onPress={() => nav.navigate(m.route)} style={[styles.item, active && styles.itemActive]} accessibilityRole="link">
                <Ionicons name={m.icon} size={20} color={active ? colors.white : colors.mint} />
                <Text style={[styles.itemText, active && { color: colors.white, fontWeight: '700' }]}>{t(m.label)}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <Pressable onPress={logout} style={styles.item} accessibilityRole="button">
          <Ionicons name="log-out" size={20} color={colors.mint} />
          <Text style={styles.itemText}>{t('admin.logout')}</Text>
        </Pressable>
      </View>
      <View style={{ flex: 1 }}>
        <View style={styles.header}>
          {nav.canGoBack() && (
            <Pressable onPress={() => nav.goBack()} accessibilityLabel={t('common.back')} style={{ marginRight: space.md }}>
              <Ionicons name="arrow-back" size={24} color={colors.forestDark} />
            </Pressable>
          )}
          <Text style={styles.title}>{title}</Text>
        </View>
        {scroll ? <ScrollView contentContainerStyle={{ padding: space.xl }}>{children}</ScrollView> : <View style={{ flex: 1, padding: space.xl }}>{children}</View>}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row', backgroundColor: colors.bg },
  sidebar: { width: 250, backgroundColor: colors.forestDark, paddingVertical: space.lg },
  brand: { fontFamily: fonts.heading, fontSize: 26, color: colors.white, paddingHorizontal: space.lg },
  who: { color: colors.mint, paddingHorizontal: space.lg, marginBottom: space.lg },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: 12 },
  itemActive: { backgroundColor: colors.forest },
  itemText: { color: colors.mint, fontSize: 15 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xl, paddingVertical: space.lg, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.white },
  title: { fontFamily: fonts.headingSemi, fontSize: 22, color: colors.forestDark },
  footer: { borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.white, padding: space.md },
});
