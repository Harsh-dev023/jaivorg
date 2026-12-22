import React from 'react';
import { Text, View } from 'react-native';

import { colors } from '../theme';
import { Label, styles } from './ui';

export function toISODate(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function DateField({ label, value, onChange, error, maximumDate }: { label?: string; value?: string | null; onChange: (v: string) => void; error?: string; maximumDate?: Date }) {
  return (
    <View style={{ marginBottom: 12 }}>
      {label ? <Label>{label}</Label> : null}
      <View style={[styles.inputWrap, { minHeight: 52, paddingHorizontal: 12 }, error ? { borderColor: colors.danger } : null]}>
        {React.createElement('input', {
          type: 'date',
          value: value ?? '',
          max: maximumDate ? toISODate(maximumDate) : undefined,
          'aria-label': label,
          onChange: (e: any) => onChange(e.target.value),
          style: { border: 'none', background: 'transparent', fontSize: 17, width: '100%', height: 48, color: colors.text, fontFamily: 'inherit' },
        })}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}
