import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { api, errorMessage } from '../../api/client';
import { keys, usePhotoStages } from '../../api/hooks';
import type { Photo, PhotoStage } from '../../api/types';
import { toISODate } from '../../components/DateField';
import { pickImage } from '../../components/pickImage';
import { Screen } from '../../components/Screen';
import { Banner, Body, Button, Card, ErrorView, H2, Loading, Row } from '../../components/ui';
import { formatDate, stageLabel } from '../../i18n';
import { syncStore } from '../../lib/store';
import { enqueuePhoto, onPhotoUploaded, processQueue, QueuedPhoto, queuedPhotos, retryFailed } from '../../lib/uploadQueue';
import { colors, radius, space } from '../../theme';

/**
 * Photo timeline. Stages open only on their date (the server refuses early uploads too).
 * Pictures go into a queue on the phone and upload when there is signal.
 */
export function PhotosScreen({ route }: any) {
  const forestId: number = route.params.forestId;
  const admin: boolean = !!route.params?.admin;
  const { t } = useTranslation();
  const qc = useQueryClient();
  const q = usePhotoStages(forestId, admin);
  const uploads = syncStore.use((s) => s.uploads);
  const online = syncStore.use((s) => s.online);
  const [queue, setQueue] = useState<QueuedPhoto[]>([]);
  const [picker, setPicker] = useState<{ stage: string; slot: number } | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // admins pick weekly highlight pictures for the farmer home screen
  const feature = async (photo: Photo) => {
    try {
      await api.post('/api/admin/highlights/', { photo_id: photo.id, week_start: toISODate(new Date()) });
      setNotice({ tone: 'success', text: t('admin.featured') });
    } catch (err) {
      setNotice({ tone: 'error', text: errorMessage(err, t('common.error')) });
    }
  };

  const reloadQueue = () => queuedPhotos(forestId).then(setQueue);
  useEffect(() => {
    void reloadQueue();
    const off = onPhotoUploaded((id) => {
      if (id === forestId) {
        void reloadQueue();
        qc.invalidateQueries({ queryKey: keys.photoStages(forestId) });
      }
    });
    return () => {
      off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forestId]);
  useEffect(() => {
    void reloadQueue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uploads]);

  const choose = async (source: 'camera' | 'library') => {
    if (!picker) return;
    const target = picker;
    setPicker(null);
    const picked = await pickImage(source);
    if (!picked) return;
    await enqueuePhoto(forestId, target.stage, target.slot, picked.uri, picked.width);
    void reloadQueue();
  };

  if (q.isLoading) return <Screen title={t('photos.title')}><Loading /></Screen>;
  if (q.error || !q.data) return <Screen title={t('photos.title')}><ErrorView onRetry={q.refetch} /></Screen>;

  const failed = queue.filter((i) => i.error).length;
  return (
    <Screen
      title={t('photos.title')}
      showSync={!admin}
      footer={
        !admin && (
          <Button
            big
            icon="cloud-upload"
            title={queue.length ? `${t('photos.submit')} (${queue.length})` : t('photos.submit')}
            onPress={() => (failed ? retryFailed() : processQueue())}
            disabled={!queue.length}
          />
        )
      }
    >
      {notice && <Banner tone={notice.tone} message={notice.text} />}
      {admin && <Body muted style={{ marginBottom: space.sm }}>{t('admin.featureHighlight')}: tap a photo</Body>}
      <Banner tone="info" message={t('photos.unlockOnly')} />
      {!q.data.starting_date && <Banner tone="warning" message={t('photos.setStartDate')} />}
      {queue.length > 0 && <Banner tone={online ? 'info' : 'warning'} message={t('photos.pendingCount', { count: queue.length })} />}
      {queue.length === 0 && !admin && <Body muted style={{ marginBottom: space.md }}>{t('photos.allSent')}</Body>}

      {q.data.stages.map((stage) => (
        <StageCard
          key={stage.key}
          stage={stage}
          queue={queue.filter((i) => i.stage === stage.key)}
          uploads={uploads}
          readOnly={admin}
          onPick={(slot) => setPicker({ stage: stage.key, slot })}
          onRetry={() => retryFailed()}
          onFeature={admin ? feature : undefined}
        />
      ))}

      {picker && (
        <View style={styles.sheet}>
          <H2>{stageLabel(picker.stage)}</H2>
          <Row>
            <Button title={t('registration.takePhoto')} icon="camera" onPress={() => choose('camera')} style={{ flex: 1 }} />
            <Button title={t('registration.pickImage')} icon="images" variant="secondary" onPress={() => choose('library')} style={{ flex: 1 }} />
          </Row>
          <Button title={t('common.cancel')} variant="ghost" onPress={() => setPicker(null)} />
        </View>
      )}
    </Screen>
  );
}

function StageCard({ stage, queue, uploads, readOnly, onPick, onRetry, onFeature }: { stage: PhotoStage; queue: QueuedPhoto[]; uploads: Record<string, { progress: number; status: string; error?: string }>; readOnly: boolean; onPick: (slot: number) => void; onRetry: () => void; onFeature?: (p: Photo) => void }) {
  const { t } = useTranslation();
  return (
    <Card style={!stage.unlocked ? { opacity: 0.75 } : undefined}>
      <Row style={{ justifyContent: 'space-between', marginBottom: space.sm }}>
        <H2 style={{ marginBottom: 0, flex: 1 }}>{stageLabel(stage.key)}</H2>
        {!stage.unlocked && (
          <Row gap={4}>
            <Ionicons name="lock-closed" size={18} color={colors.muted} />
            <Body muted style={{ fontSize: 14 }}>{stage.unlock_date ? t('photos.lockedUntil', { date: formatDate(stage.unlock_date) }) : t('photos.setStartDate')}</Body>
          </Row>
        )}
      </Row>
      <View style={styles.grid}>
        {stage.slots.map((photo, i) => {
          const slot = i + 1;
          const queued = queue.find((qi) => qi.slot === slot);
          const status = queued ? uploads[queued.id] : undefined;
          const uri = queued?.uri ?? photo?.thumb_url;
          return (
            <Pressable
              key={slot}
              disabled={onFeature ? !photo : !stage.unlocked || readOnly}
              onPress={() => (onFeature && photo ? onFeature(photo) : queued?.error ? onRetry() : onPick(slot))}
              accessibilityRole="button"
              accessibilityLabel={`${stageLabel(stage.key)} ${slot}: ${photo || queued ? t('photos.changePhoto') : t('photos.addPhoto')}`}
              style={styles.slot}
            >
              {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
              {!uri && <Ionicons name={stage.unlocked ? 'camera-outline' : 'lock-closed'} size={28} color={colors.muted} />}
              {queued && (
                <View style={styles.overlay}>
                  {status?.status === 'uploading' ? (
                    <>
                      <Text style={styles.overlayText}>{t('photos.uploading', { percent: Math.round((status.progress ?? 0) * 100) })}</Text>
                      <View style={styles.progressTrack}><View style={[styles.progressBar, { width: `${Math.round((status.progress ?? 0) * 100)}%` }]} /></View>
                    </>
                  ) : (
                    <Text style={styles.overlayText}>{queued.error ? t('photos.failed') : t('photos.queued')}</Text>
                  )}
                </View>
              )}
              {photo && !queued && stage.unlocked && !readOnly && (
                <View style={styles.change}><Ionicons name="swap-horizontal" size={14} color={colors.white} /></View>
              )}
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  slot: { width: '48%', aspectRatio: 4 / 3, borderRadius: radius.sm, backgroundColor: colors.input, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  overlay: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)', padding: 6 },
  overlayText: { color: colors.white, fontSize: 12, fontWeight: '700' },
  progressTrack: { height: 6, backgroundColor: 'rgba(255,255,255,0.3)', borderRadius: 3, marginTop: 4 },
  progressBar: { height: 6, backgroundColor: colors.white, borderRadius: 3 },
  change: { position: 'absolute', top: 6, right: 6, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 10, padding: 4 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.white, padding: space.lg, borderTopLeftRadius: 16, borderTopRightRadius: 16, elevation: 8, shadowOpacity: 0.2, shadowRadius: 10 },
});
