import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useFaq, useKnowledge, usePublicConfig } from '../../api/hooks';
import type { KnowledgeItem } from '../../api/types';
import { Screen } from '../../components/Screen';
import { Body, Button, Card, Empty, ErrorView, H2, Loading } from '../../components/ui';
import { colors, fonts, radius, space } from '../../theme';

const TILES: { key: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
  { key: 'presentation', icon: 'easel' },
  { key: 'classes_tutorials', icon: 'logo-youtube' },
  { key: 'faq', icon: 'help-circle' },
  { key: 'study_reports', icon: 'document-text' },
  { key: 'seminar', icon: 'people' },
  { key: 'articles', icon: 'newspaper' },
  { key: 'food_preparation_videos', icon: 'restaurant' },
  { key: 'soil_testing_kit', icon: 'flask' },
  { key: 'drip_irrigation', icon: 'water' },
];

export function openLink(url: string) {
  if (!url) return;
  // YouTube and WhatsApp open in their apps when installed
  if (/youtube\.com|youtu\.be|whatsapp\.com|wa\.me/.test(url)) return Linking.openURL(url);
  return WebBrowser.openBrowserAsync(url).catch(() => Linking.openURL(url));
}

export function KnowledgeScreen({ navigation }: any) {
  const { t } = useTranslation();
  const config = usePublicConfig();
  return (
    <Screen title={t('knowledge.title')}>
      <Text style={styles.title}>{t('knowledge.title')}</Text>
      <View style={styles.banner}>
        <Ionicons name="calendar" size={28} color={colors.white} />
        <View>
          <Text style={styles.bannerTitle}>{t('knowledge.banner')}</Text>
          <Text style={styles.bannerDate}>{t('knowledge.bannerDate')}</Text>
        </View>
      </View>
      <View style={styles.grid}>
        {TILES.map((tile) => (
          <Pressable
            key={tile.key}
            accessibilityRole="button"
            style={({ pressed }) => [styles.tile, pressed && { opacity: 0.8 }]}
            onPress={() => {
              if (tile.key === 'faq') return navigation.navigate('FAQ');
              if (tile.key === 'classes_tutorials' && config.data?.youtube_url) return openLink(config.data.youtube_url);
              navigation.navigate('KnowledgeCategory', { category: tile.key });
            }}
          >
            <Ionicons name={tile.icon} size={34} color={colors.forest} />
            <Text style={styles.tileText}>{t(`knowledge.categories.${tile.key}`)}</Text>
          </Pressable>
        ))}
      </View>
      <Button title={config.data?.website_url?.replace(/^https?:\/\//, '') ?? t('knowledge.website')} icon="globe-outline" variant="ghost" onPress={() => openLink(config.data?.website_url ?? 'https://www.jaivorg.com')} />
      <Button title={t('knowledge.whatsapp')} icon="logo-whatsapp" onPress={() => config.data && openLink(config.data.whatsapp_url)} style={{ backgroundColor: '#25D366', borderColor: '#25D366' }} />
    </Screen>
  );
}

export function KnowledgeCategoryScreen({ route }: any) {
  const { t } = useTranslation();
  const category: string = route.params.category;
  const q = useKnowledge();
  const items = (q.data ?? []).filter((i) => i.category === category);
  return (
    <Screen title={t(`knowledge.categories.${category}`)}>
      {q.isLoading ? <Loading /> : q.error ? <ErrorView onRetry={q.refetch} /> : !items.length ? <Empty message={t('knowledge.empty')} /> : items.map((item) => <KnowledgeCard key={item.id} item={item} />)}
    </Screen>
  );
}

function KnowledgeCard({ item }: { item: KnowledgeItem }) {
  const icon = item.item_type === 'video' ? 'play-circle' : item.item_type === 'pdf' ? 'document' : 'open-outline';
  return (
    <Card onPress={() => openLink(item.file || item.url)}>
      {item.thumbnail ? <Image source={{ uri: item.thumbnail }} style={{ width: '100%', height: 160, borderRadius: radius.sm, marginBottom: space.sm }} contentFit="cover" /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Ionicons name={icon} size={26} color={colors.forest} />
        <H2 style={{ marginBottom: 0, flex: 1 }}>{item.title}</H2>
      </View>
      {item.description ? <Body muted style={{ marginTop: space.sm }}>{item.description}</Body> : null}
    </Card>
  );
}

/** Text with tappable links (FAQ answers may contain YouTube links). */
export function LinkedText({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/\S+)/g);
  return (
    <Text style={{ fontSize: 16, lineHeight: 23, color: colors.text }}>
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <Text key={i} style={{ color: colors.info, textDecorationLine: 'underline' }} onPress={() => openLink(p)}>
            {/youtu/.test(p) ? `▶ ${p}` : p}
          </Text>
        ) : (
          p
        ),
      )}
    </Text>
  );
}

export function FAQScreen() {
  const { t } = useTranslation();
  const q = useFaq();
  const [open, setOpen] = useState<number | null>(null);
  return (
    <Screen title={t('faq.title')}>
      <H2>{t('faq.title')}</H2>
      {q.isLoading ? <Loading /> : q.error ? <ErrorView onRetry={q.refetch} /> : !q.data?.length ? <Empty message={t('common.noResults')} /> : q.data.map((f) => (
        <Card key={f.id} onPress={() => setOpen(open === f.id ? null : f.id)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Text style={{ flex: 1, fontSize: 17, fontWeight: '700', color: colors.forestDark }}>{f.question}</Text>
            <Ionicons name={open === f.id ? 'chevron-up' : 'chevron-down'} size={22} color={colors.forest} />
          </View>
          {open === f.id && <View style={{ marginTop: space.sm }}><LinkedText text={f.answer} /></View>}
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.heading, fontSize: 24, color: colors.forestDark, marginBottom: space.md },
  banner: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.forest, borderRadius: radius.md, padding: space.lg, marginBottom: space.lg },
  bannerTitle: { color: colors.white, fontFamily: fonts.headingSemi, fontSize: 18 },
  bannerDate: { color: colors.mint, fontSize: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginBottom: space.lg },
  tile: { width: '30%', minWidth: 100, flexGrow: 1, aspectRatio: 1, backgroundColor: colors.white, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', padding: space.sm, elevation: 1 },
  tileText: { textAlign: 'center', marginTop: space.sm, fontSize: 13, fontWeight: '600', color: colors.text },
});
