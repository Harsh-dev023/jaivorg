import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { colors, fonts, space } from '../theme';
import { SyncBadge } from './SyncBadge';

/** Every screen: top bar with Home and Back icons, a title, optional sync status, scrollable body. */
export function Screen({
  title,
  children,
  scroll = true,
  footer,
  right,
  showHome = true,
  showBack = true,
  showSync = false,
  maxWidth = 720,
  padded = true,
}: {
  title?: string;
  children: React.ReactNode;
  scroll?: boolean;
  footer?: React.ReactNode;
  right?: React.ReactNode;
  showHome?: boolean;
  showBack?: boolean;
  showSync?: boolean;
  maxWidth?: number;
  padded?: boolean;
}) {
  const nav = useNavigation<any>();
  const { t } = useTranslation();
  const canGoBack = nav.canGoBack();
  const body = <View style={[{ width: '100%', maxWidth, alignSelf: 'center' }, padded && { padding: space.lg }]}>{children}</View>;
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.bar}>
        {showBack && canGoBack ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => nav.goBack()} style={styles.barButton} hitSlop={8}>
            <Ionicons name="arrow-back" size={26} color={colors.white} />
          </Pressable>
        ) : (
          <View style={styles.barButton} />
        )}
        {showHome && (
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.home')} onPress={() => nav.popToTop()} style={styles.barButton} hitSlop={8}>
            <Ionicons name="home" size={24} color={colors.white} />
          </Pressable>
        )}
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {right}
      </View>
      {showSync && <SyncBadge />}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {scroll ? (
          <ScrollView contentContainerStyle={{ paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
            {body}
          </ScrollView>
        ) : (
          <View style={{ flex: 1, width: '100%', maxWidth, alignSelf: 'center' }}>{children}</View>
        )}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Back / Next arrows with "Page X of 7" for multi-step pages. */
export function PagerFooter({ page, total, onBack, onNext, nextLabel, nextLoading, label }: { page: number; total: number; onBack?: () => void; onNext?: () => void; nextLabel?: string; nextLoading?: boolean; label?: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.pager}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={onBack} disabled={!onBack} style={[styles.arrow, !onBack && { opacity: 0.3 }]}>
        <Ionicons name="arrow-back" size={28} color={colors.white} />
      </Pressable>
      <Text style={styles.pageText}>{label ?? t('common.pageOf', { page, total })}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={nextLabel ?? t('common.next')} onPress={onNext} disabled={!onNext || nextLoading} style={[styles.arrow, (!onNext || nextLoading) && { opacity: 0.3 }]}>
        <Ionicons name="arrow-forward" size={28} color={colors.white} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  bar: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.leaf, paddingHorizontal: space.sm, minHeight: 56 },
  barButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, color: colors.white, fontFamily: fonts.headingSemi, fontSize: 19, marginLeft: space.sm },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.white, padding: space.md },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: 60, height: 52, borderRadius: 26, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center' },
  pageText: { fontSize: 16, fontWeight: '700', color: colors.forestDark },
});
