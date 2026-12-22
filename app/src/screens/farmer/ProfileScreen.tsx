import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { api } from '../../api/client';
import { useMyForests } from '../../api/hooks';
import type { PhotoStage } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { Screen } from '../../components/Screen';
import { Badge, Body, Button, Card, H1, H2, KeyValue, Row } from '../../components/ui';
import { setLanguage } from '../../i18n';
import { colors, radius, space } from '../../theme';
import { ProfileForm } from '../ProfileForm';

export function ProfileScreen({ navigation }: any) {
  const { t, i18n } = useTranslation();
  const { user, logout } = useAuth();
  const forests = useMyForests();
  const submitted = (forests.data?.results ?? []).filter((f) => f.status === 'submitted');
  const photos = useQuery({
    queryKey: ['profile-photos', submitted.map((f) => f.id)],
    enabled: submitted.length > 0,
    queryFn: async () => {
      const all = await Promise.all(submitted.slice(0, 3).map((f) => api.get<{ stages: PhotoStage[] }>(`/api/forests/${f.id}/photo-stages/`)));
      return all.flatMap((r, i) => r.stages.flatMap((s) => s.slots.filter(Boolean).map((p) => ({ ...p!, forestId: submitted[i].id })))).slice(0, 24);
    },
  });
  if (!user) return null;
  return (
    <Screen title={t('profile.title')}>
      <Row style={{ marginBottom: space.lg }} gap={space.lg}>
        {user.photo ? <Image source={{ uri: user.photo }} style={{ width: 88, height: 88, borderRadius: 44 }} /> : <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: colors.mint }} />}
        <View style={{ flex: 1 }}>
          <H1 style={{ marginBottom: 4 }}>{user.name}</H1>
          <Row style={{ flexWrap: 'wrap' }}>{user.tags.map((tag) => <Badge key={tag} text={tag} />)}</Row>
        </View>
      </Row>
      <Card>
        <KeyValue label={t('profile.phone')} value={user.phone} />
        <KeyValue label={t('profile.email')} value={user.email || t('common.notSet')} />
        <KeyValue label={t('profile.address')} value={user.address} />
        <KeyValue label={t('profile.work')} value={user.work_description || t('common.notSet')} />
      </Card>
      {user.work_photo ? <Image source={{ uri: user.work_photo }} style={{ width: '100%', height: 180, borderRadius: radius.md, marginBottom: space.md }} contentFit="cover" /> : null}
      <Row style={{ marginBottom: space.md }}>
        <Button title={t('profile.editProfile')} icon="create-outline" onPress={() => navigation.navigate('EditProfile')} style={{ flex: 1 }} />
        <Button title={t('profile.logout')} icon="log-out-outline" variant="danger" onPress={logout} style={{ flex: 1 }} />
      </Row>
      <Card>
        <Body muted>{t('common.language')}</Body>
        <Row style={{ marginTop: space.sm }}>
          <Button title="English" variant={i18n.language === 'en' ? 'primary' : 'secondary'} onPress={() => setLanguage('en')} style={{ flex: 1 }} />
          <Button title="മലയാളം" variant={i18n.language === 'ml' ? 'primary' : 'secondary'} onPress={() => setLanguage('ml')} style={{ flex: 1 }} />
        </Row>
      </Card>
      {!!photos.data?.length && (
        <>
          <H2>{t('profile.myForestPhotos')}</H2>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {photos.data.map((p) => (
              <Pressable key={p.id} onPress={() => navigation.navigate('Photos', { forestId: p.forestId })}>
                <Image source={{ uri: p.thumb_url }} style={{ width: 104, height: 104, borderRadius: 6, backgroundColor: colors.mint }} contentFit="cover" />
              </Pressable>
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}

export function EditProfileScreen({ navigation }: any) {
  const { t } = useTranslation();
  const { user, setUser } = useAuth();
  return (
    <Screen title={t('profile.editProfile')} maxWidth={560}>
      <ProfileForm
        initial={user}
        withPassword={false}
        submitLabel={t('common.save')}
        onSubmit={async (body: Record<string, unknown>) => {
          setUser(await api.patch('/api/auth/me/', body));
          navigation.goBack();
        }}
      />
    </Screen>
  );
}
