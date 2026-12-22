import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { Image } from 'expo-image';
import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { useHighlights, useMyForests, useUnreadCount } from '../../api/hooks';
import { useAuth } from '../../auth/AuthContext';
import { SyncBadge } from '../../components/SyncBadge';
import { Button, Card, H2 } from '../../components/ui';
import { listDrafts, LocalDraft } from '../../lib/drafts';
import { colors, fonts, radius, space } from '../../theme';

export function HomeScreen({ navigation }: any) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const forests = useMyForests();
  const highlights = useHighlights();
  const unread = useUnreadCount();
  const [localDrafts, setLocalDrafts] = useState<LocalDraft[]>([]);

  useFocusEffect(
    useCallback(() => {
      void forests.refetch();
      listDrafts().then((d) => setLocalDrafts(d.filter((x) => x.mode === 'register')));
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const submitted = (forests.data?.results ?? []).filter((f) => f.status === 'submitted');
  const serverDrafts = (forests.data?.results ?? []).filter((f) => f.status === 'draft');
  // a draft may exist only on the phone (made offline), only on the server, or both
  const drafts = [
    ...localDrafts.map((d) => ({ key: d.localId, localId: d.localId, forestId: d.serverId, step: d.step })),
    ...serverDrafts.filter((s) => !localDrafts.some((l) => l.serverId === s.id)).map((s) => ({ key: `s${s.id}`, localId: undefined, forestId: s.id, step: Math.max(0, (s.draft_step ?? 1) - 1) })),
  ];

  const openMyForest = () => {
    if (submitted.length === 1) navigation.navigate('Overview', { forestId: submitted[0].id });
    else navigation.navigate('MyForests');
  };
  const myForestLabel = submitted.length === 1 ? submitted[0].name : t('home.myForest');

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.top}>
        <Pressable style={styles.topButton} onPress={() => navigation.navigate('Community')} accessibilityRole="button">
          <Ionicons name="people" size={20} color={colors.white} />
          <Text style={styles.topText}>{t('home.communityHelp')}</Text>
        </Pressable>
        <Pressable style={styles.topButton} onPress={() => navigation.navigate('Knowledge')} accessibilityRole="button">
          <Ionicons name="book" size={20} color={colors.white} />
          <Text style={styles.topText}>{t('home.knowledgeBase')}</Text>
        </Pressable>
        <Pressable onPress={() => navigation.navigate('Inbox')} accessibilityLabel={t('home.notifications')} style={styles.iconBtn}>
          <Ionicons name="notifications" size={26} color={colors.white} />
          {!!unread.data?.unread && <View style={styles.dot}><Text style={styles.dotText}>{unread.data.unread}</Text></View>}
        </Pressable>
        <Pressable onPress={() => navigation.navigate('Profile')} accessibilityLabel={t('profile.title')} style={styles.iconBtn}>
          {user?.photo ? <Image source={{ uri: user.photo }} style={styles.avatar} /> : <Ionicons name="person-circle" size={34} color={colors.white} />}
        </Pressable>
      </View>
      <SyncBadge />
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        {drafts.map((d) => (
          <Button
            key={d.key}
            variant="light"
            icon="create-outline"
            title={t('home.continueDraft', { step: t('common.pageOf', { page: Math.min(7, Math.max(1, stepToPage(d.step))), total: 7 }) })}
            onPress={() => navigation.navigate('Registration', { localId: d.localId, forestId: d.forestId })}
            style={{ marginBottom: space.md }}
          />
        ))}
        <BigButton icon="add-circle" label={t('home.addForest')} onPress={() => navigation.navigate('Registration', {})} />
        <BigButton icon="leaf" label={myForestLabel} onPress={openMyForest} disabled={!submitted.length} />
        <BigButton icon="map" label={t('home.nearby')} onPress={() => navigation.navigate('Nearby')} />

        {!!highlights.data?.length && (
          <Card style={{ marginTop: space.md }}>
            <H2>{t('home.highlight')}</H2>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {highlights.data.map((h) => (
                <Pressable key={h.id} onPress={() => h.food_forest && navigation.navigate('PublicForest', { forestId: h.food_forest })} style={{ marginRight: space.md, width: 260 }}>
                  {h.image ? <Image source={{ uri: h.image }} style={styles.highlight} contentFit="cover" transition={200} /> : null}
                  <Text style={{ fontWeight: '700', marginTop: 6 }}>{h.caption || h.food_forest_name}</Text>
                  {h.location ? <Text style={{ color: colors.muted }}>{h.location}</Text> : null}
                </Pressable>
              ))}
            </ScrollView>
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Wizard screens 0..8 map to the wireframe's "Page X of 7". */
export function stepToPage(step: number) {
  return [1, 2, 3, 3, 4, 5, 6, 7, 7][Math.max(0, Math.min(8, step))];
}

function BigButton({ icon, label, onPress, disabled }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={({ pressed }) => [styles.big, disabled && { opacity: 0.45 }, pressed && { opacity: 0.85 }]}>
      <Ionicons name={icon} size={36} color={colors.white} />
      <Text style={styles.bigText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.leaf, padding: space.sm, gap: space.sm },
  topButton: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.forest, borderRadius: radius.sm, paddingHorizontal: space.md, minHeight: 44, flexShrink: 1 },
  topText: { color: colors.white, fontWeight: '700', fontSize: 14, flexShrink: 1 },
  iconBtn: { marginLeft: 'auto', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 34, height: 34, borderRadius: 17 },
  dot: { position: 'absolute', top: 2, right: 0, backgroundColor: colors.critical, borderRadius: 9, minWidth: 18, paddingHorizontal: 4, alignItems: 'center' },
  dotText: { color: colors.white, fontSize: 11, fontWeight: '700' },
  big: { flexDirection: 'row', alignItems: 'center', gap: space.lg, backgroundColor: colors.forest, borderRadius: radius.lg, padding: space.xl, marginBottom: space.md, minHeight: 96 },
  bigText: { color: colors.white, fontFamily: fonts.headingSemi, fontSize: 21, flexShrink: 1 },
  highlight: { width: 260, height: 170, borderRadius: radius.sm, backgroundColor: colors.mint },
});
