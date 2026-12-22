import { Image } from 'expo-image';
import React, { useState } from 'react';
import { Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { compressImage, uploadToStorage, UploadPurpose } from '../lib/upload';
import { colors, radius, space } from '../theme';
import { pickImage } from './pickImage';
import { Banner, Button, Label, Row } from './ui';

/** Picks, compresses and uploads one image right away; reports the storage key. */
export function ImageInput({ label, value, purpose, onChange }: { label: string; value?: string | null; purpose: UploadPurpose; onChange: (key: string, localUri: string) => void }) {
  const { t } = useTranslation();
  const [preview, setPreview] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const choose = async (source: 'camera' | 'library') => {
    const picked = await pickImage(source);
    if (!picked) return;
    setError(null);
    setPreview(picked.uri);
    try {
      setProgress(0);
      const small = await compressImage(picked.uri, picked.width);
      const key = await uploadToStorage(small, purpose, setProgress);
      onChange(key, small);
    } catch {
      setError(t('common.offline'));
    } finally {
      setProgress(null);
    }
  };

  const shown = preview ?? value;
  return (
    <View style={{ marginBottom: space.md }}>
      <Label>{label}</Label>
      {shown ? <Image source={{ uri: shown }} style={{ width: '100%', height: 180, borderRadius: radius.sm, backgroundColor: colors.input }} contentFit="cover" /> : null}
      {progress !== null && (
        <View style={{ height: 8, backgroundColor: colors.input, borderRadius: 4, marginTop: space.sm, overflow: 'hidden' }}>
          <View style={{ width: `${Math.round(progress * 100)}%`, height: 8, backgroundColor: colors.leaf }} />
        </View>
      )}
      {error && <Banner tone="error" message={error} />}
      <Row style={{ marginTop: space.sm }}>
        {Platform.OS !== 'web' && <Button title={t('registration.takePhoto')} icon="camera" variant="secondary" onPress={() => choose('camera')} style={{ flex: 1 }} />}
        <Button title={t('registration.pickImage')} icon="images" variant="secondary" onPress={() => choose('library')} style={{ flex: 1 }} />
      </Row>
    </View>
  );
}
