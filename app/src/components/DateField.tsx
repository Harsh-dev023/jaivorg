import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import React, { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { formatDate } from '../i18n';
import { colors } from '../theme';
import { Label, styles } from './ui';

export function toISODate(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function DateField({ label, value, onChange, error, maximumDate }: { label?: string; value?: string | null; onChange: (v: string) => void; error?: string; maximumDate?: Date }) {
  const { t } = useTranslation();
  const [iosOpen, setIosOpen] = useState(false);
  const current = value ? new Date(`${value}T00:00:00`) : new Date();
  const open = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({ value: current, mode: 'date', maximumDate, onChange: (e, d) => e.type === 'set' && d && onChange(toISODate(d)) });
    } else setIosOpen(true);
  };
  return (
    <View style={{ marginBottom: 12 }}>
      {label ? <Label>{label}</Label> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={open} style={[styles.inputWrap, { minHeight: 52, paddingHorizontal: 12 }, error ? { borderColor: colors.danger } : null]}>
        <Text style={{ fontSize: 17, color: value ? colors.text : '#8C9486' }}>{value ? formatDate(value) : t('common.chooseDate')}</Text>
      </Pressable>
      {iosOpen && (
        <DateTimePicker
          value={current}
          mode="date"
          display="inline"
          maximumDate={maximumDate}
          onChange={(_, d) => {
            setIosOpen(false);
            if (d) onChange(toISODate(d));
          }}
        />
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}
