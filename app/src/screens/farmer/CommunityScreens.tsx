import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { api, errorMessage } from '../../api/client';
import { useMyPlants, usePost, usePosts } from '../../api/hooks';
import type { Post, PostStatus } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { pickImage } from '../../components/pickImage';
import { Screen } from '../../components/Screen';
import { Badge, Banner, Body, Button, Card, Checkbox, ChipSelect, Empty, ErrorView, Field, H2, IconButton, Loading, MultiChipSelect, Row } from '../../components/ui';
import { formatDate } from '../../i18n';
import { SYMPTOMS } from '../../lib/choices';
import { compressImage, uploadToStorage } from '../../lib/upload';
import { colors, radius, space } from '../../theme';

const STATUS_COLORS: Record<PostStatus, string> = { open: colors.warning, answered: colors.info, resolved: colors.forest };

export function timeAgo(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days < 1) return 'today';
  if (days < 7) return `${days} days ago`;
  if (days < 30) return `${Math.floor(days / 7)} week${days >= 14 ? 's' : ''} ago`;
  return formatDate(iso);
}

export function PostCard({ post, onPress }: { post: Post; onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Card onPress={onPress}>
      <Row style={{ justifyContent: 'space-between' }}>
        <H2 style={{ marginBottom: 0, flex: 1 }}>{post.plant_label}</H2>
        <Badge text={t(`community.status.${post.status}`)} color={STATUS_COLORS[post.status]} />
      </Row>
      <Body numberOfLines={2} style={{ marginTop: 4 }}>{post.description}</Body>
      <Body muted style={{ fontSize: 13, marginTop: 4 }}>
        {post.author_name} · {timeAgo(post.created_at)} · {t('community.replies', { count: post.reply_count })}
      </Body>
    </Card>
  );
}

export function CommunityScreen({ navigation }: any) {
  const { t } = useTranslation();
  const [mine, setMine] = useState(false);
  const [status, setStatus] = useState('');
  const q = usePosts(status || undefined, mine);
  const items = q.data?.pages.flatMap((p) => p.results) ?? [];
  return (
    <Screen title={t('community.title')}>
      <Button big title={t('community.postIssue')} icon="add-circle" onPress={() => navigation.navigate('PostIssue')} style={{ marginBottom: space.md }} />
      <Row style={{ marginBottom: space.sm }}>
        <Button title={t('community.allPosts')} variant={!mine ? 'primary' : 'secondary'} onPress={() => setMine(false)} style={{ flex: 1 }} />
        <Button title={t('community.myPosts')} variant={mine ? 'primary' : 'secondary'} onPress={() => setMine(true)} style={{ flex: 1 }} />
      </Row>
      <ChipSelect options={[{ value: '', label: t('common.all') }, ...(['open', 'answered', 'resolved'] as const).map((s) => ({ value: s, label: t(`community.status.${s}`) }))]} value={status} onChange={setStatus} />
      {q.isLoading ? <Loading /> : q.error ? <ErrorView onRetry={q.refetch} /> : !items.length ? <Empty message={t('common.noResults')} /> : items.map((p) => (
        <PostCard key={p.id} post={p} onPress={() => navigation.navigate('Thread', { postId: p.id })} />
      ))}
      {q.hasNextPage && <Button title={t('common.loadMore')} variant="secondary" onPress={() => q.fetchNextPage()} />}
    </Screen>
  );
}

export function PostIssueScreen({ navigation }: any) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const plants = useMyPlants();
  const [plantId, setPlantId] = useState<string>('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [photos, setPhotos] = useState<{ uri: string; width?: number }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);

  const descError = touched && description.trim().length < 5 ? t('community.describe') : undefined;

  const addPhoto = async (source: 'camera' | 'library') => {
    const p = await pickImage(source);
    if (p) setPhotos((list) => [...list, p].slice(0, 3));
  };

  const post = async () => {
    setTouched(true);
    if (!plantId || description.trim().length < 5) return;
    setBusy(true);
    setError(null);
    try {
      const keys: string[] = [];
      for (const p of photos) keys.push(await uploadToStorage(await compressImage(p.uri, p.width), 'post_photo'));
      const created = await api.post<Post>('/api/community/posts/', { plant_id: Number(plantId), description: description.trim(), symptom_tags: tags, photo_keys: keys });
      qc.invalidateQueries({ queryKey: ['posts'] });
      navigation.replace('Thread', { postId: created.id });
    } catch (err) {
      setError(errorMessage(err, t('common.offline')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={t('community.postIssue')}>
      {error && <Banner tone="error" message={error} />}
      {plants.isLoading ? <Loading /> : !plants.data?.length ? <Banner tone="warning" message={t('community.noPlants')} /> : (
        <ChipSelect label={t('community.plantTree')} hint={t('community.choosePlant')} options={plants.data.map((p) => ({ value: String(p.id), label: p.label }))} value={plantId} onChange={setPlantId} error={touched && !plantId ? t('common.required') : undefined} />
      )}
      <Field label={t('community.describe')} placeholder={t('community.describePlaceholder')} multiline value={description} onChangeText={setDescription} onBlur={() => setTouched(true)} error={descError} />
      <H2 style={{ fontSize: 14 }}>{t('community.addPhotos')}</H2>
      <Row style={{ marginBottom: space.md, flexWrap: 'wrap' }}>
        {photos.map((p, i) => (
          <View key={i}>
            <Image source={{ uri: p.uri }} style={{ width: 96, height: 96, borderRadius: radius.sm }} />
            <View style={{ position: 'absolute', top: -6, right: -6, backgroundColor: colors.white, borderRadius: 16 }}>
              <IconButton icon="close-circle" color={colors.danger} label={t('common.delete')} onPress={() => setPhotos(photos.filter((_, j) => j !== i))} />
            </View>
          </View>
        ))}
        {photos.length < 3 && (
          <>
            <Pressable onPress={() => addPhoto('camera')} style={addStyle} accessibilityLabel={t('registration.takePhoto')}><Ionicons name="camera" size={30} color={colors.forest} /></Pressable>
            <Pressable onPress={() => addPhoto('library')} style={addStyle} accessibilityLabel={t('registration.pickImage')}><Ionicons name="images" size={30} color={colors.forest} /></Pressable>
          </>
        )}
      </Row>
      <MultiChipSelect label={t('community.symptoms')} options={SYMPTOMS.map((s) => ({ value: s, label: t(`community.symptom.${s}`) }))} value={tags} onChange={setTags} />
      <Button big title={t('community.postButton')} icon="send" onPress={post} loading={busy} disabled={!plants.data?.length} />
    </Screen>
  );
}

const addStyle = { width: 96, height: 96, borderRadius: radius.sm, borderWidth: 2, borderStyle: 'dashed' as const, borderColor: colors.leaf, alignItems: 'center' as const, justifyContent: 'center' as const };

/** Issue thread, shared by farmers and admins (admins can reply as expert). */
export function ThreadScreen({ route }: any) {
  const postId: number = route.params.postId;
  const admin: boolean = !!route.params?.admin;
  const { t } = useTranslation();
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const q = usePost(postId, admin);
  const [reply, setReply] = useState('');
  const [asExpert, setAsExpert] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const base = admin ? `/api/admin/community/posts/${postId}` : `/api/community/posts/${postId}`;

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['post', postId] });
    qc.invalidateQueries({ queryKey: ['posts'] });
  };
  const send = async () => {
    if (!reply.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await api.post(`${base}/replies/`, admin ? { body: reply.trim(), as_expert: asExpert } : { body: reply.trim() });
      setReply('');
      refresh();
    } catch (err) {
      setError(errorMessage(err, t('common.offline')));
    } finally {
      setBusy(false);
    }
  };
  const resolve = async () => {
    try {
      await api.post(`${base}/resolve/`);
      refresh();
    } catch (err) {
      setError(errorMessage(err, t('common.error')));
    }
  };

  if (q.isLoading) return <Screen title={t('community.thread')}><Loading /></Screen>;
  if (q.error || !q.data) return <Screen title={t('community.thread')}><ErrorView onRetry={q.refetch} /></Screen>;
  const p = q.data;
  return (
    <Screen title={t('community.thread')} maxWidth={760}>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <H2 style={{ flex: 1, marginBottom: 0 }}>{p.plant_label}</H2>
          <Badge text={t(`community.status.${p.status}`)} color={STATUS_COLORS[p.status]} />
        </Row>
        <Body muted style={{ fontSize: 13, marginVertical: 4 }}>{t('community.postedBy', { name: p.author_name })} · {timeAgo(p.created_at)}</Body>
        <Body>{p.description}</Body>
        {!!p.symptom_tags.length && <Row style={{ flexWrap: 'wrap', marginTop: space.sm }}>{p.symptom_tags.map((s) => <Badge key={s} text={t(`community.symptom.${s}`)} />)}</Row>}
        {!!p.photos.length && (
          <ScrollView horizontal style={{ marginTop: space.sm }}>
            {p.photos.map((u) => <Image key={u} source={{ uri: u }} style={{ width: 200, height: 150, borderRadius: radius.sm, marginRight: space.sm }} contentFit="cover" />)}
          </ScrollView>
        )}
      </Card>
      {(p.replies ?? []).map((r) => (
        <Card key={r.id} style={r.is_expert ? { borderLeftWidth: 5, borderLeftColor: colors.forest } : { marginLeft: space.xl }}>
          <Row>
            <Body style={{ fontWeight: '700' }}>{r.author_name}</Body>
            {r.is_expert && (
              <Row gap={4}>
                <Ionicons name="checkmark-circle" size={16} color={colors.forest} />
                <Body style={{ color: colors.forest, fontSize: 13, fontWeight: '700' }}>{t('community.expertVerified')}</Body>
              </Row>
            )}
          </Row>
          <Body style={{ marginTop: 4 }}>{r.body}</Body>
          <Body muted style={{ fontSize: 12, marginTop: 4 }}>{timeAgo(r.created_at)}</Body>
        </Card>
      ))}
      {error && <Banner tone="error" message={error} />}
      <Field label={t('community.typeReply')} placeholder={t('community.typeReply')} value={reply} onChangeText={setReply} multiline />
      {admin && <Checkbox label={t('community.replyAsExpert')} value={asExpert} onChange={setAsExpert} />}
      <Row>
        <Button title={t('community.sendReply')} icon="send" onPress={send} loading={busy} disabled={!reply.trim()} style={{ flex: 1 }} />
        {p.status !== 'resolved' && (p.is_mine || isAdmin) && <Button title={t('community.markResolved')} icon="checkmark-done" variant="secondary" onPress={resolve} style={{ flex: 1 }} />}
      </Row>
    </Screen>
  );
}
