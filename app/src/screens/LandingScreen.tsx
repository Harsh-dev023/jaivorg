import { Image } from 'expo-image';
import React from 'react';
import { ImageBackground, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Button } from '../components/ui';
import { setLanguage } from '../i18n';
import { colors, fonts, space } from '../theme';

export function LandingScreen({ navigation }: any) {
  const { t, i18n } = useTranslation();
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.logoRow}>
        <Image source={require('../../assets/logo.png')} style={{ width: 52, height: 52 }} contentFit="contain" accessibilityLabel="Jaivorg logo" />
        <Text style={styles.logoText}>Jaivorg</Text>
        <Pressable onPress={() => setLanguage(i18n.language === 'ml' ? 'en' : 'ml')} style={styles.lang} accessibilityRole="button">
          <Text style={{ color: colors.forest, fontWeight: '700' }}>{i18n.language === 'ml' ? 'English' : 'മലയാളം'}</Text>
        </Pressable>
      </View>
      <ImageBackground source={require('../../assets/hero.jpg')} style={styles.hero} imageStyle={{ borderRadius: 18 }} accessibilityLabel="food forest">
        <View style={styles.heroShade} />
      </ImageBackground>
      <Text style={styles.tagline}>{t('landing.tagline')}</Text>
      <View style={{ paddingHorizontal: space.xl, gap: space.md, width: '100%', maxWidth: 480, alignSelf: 'center' }}>
        <Button big title={t('landing.login')} onPress={() => navigation.navigate('Login')} />
        <Button big variant="secondary" title={t('landing.signup')} onPress={() => navigation.navigate('Signup')} />
        <Button variant="ghost" title={t('landing.staffLogin')} onPress={() => navigation.navigate('Login', { admin: true })} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.white },
  logoRow: { flexDirection: 'row', alignItems: 'center', padding: space.lg, gap: space.sm },
  logoText: { fontFamily: fonts.heading, fontSize: 30, color: colors.forestDark, flex: 1 },
  lang: { padding: space.sm, borderRadius: 16, backgroundColor: colors.mint },
  hero: { flex: 1, marginHorizontal: space.lg, minHeight: 220 },
  heroShade: { flex: 1, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.05)' },
  tagline: { fontFamily: fonts.heading, fontSize: 22, letterSpacing: 1, color: colors.forest, textAlign: 'center', marginVertical: space.xl },
});
