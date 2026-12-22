import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

import { colors, fonts, radius, space, touch } from '../theme';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function H1({ children, style }: { children: React.ReactNode; style?: any }) {
  return <Text style={[styles.h1, style]}>{children}</Text>;
}

export function H2({ children, style }: { children: React.ReactNode; style?: any }) {
  return <Text style={[styles.h2, style]}>{children}</Text>;
}

export function Label({ children, style }: { children: React.ReactNode; style?: any }) {
  return <Text style={[styles.label, style]}>{children}</Text>;
}

export function Body({ children, style, muted, numberOfLines }: { children: React.ReactNode; style?: any; muted?: boolean; numberOfLines?: number }) {
  return (
    <Text style={[styles.body, muted && { color: colors.muted }, style]} numberOfLines={numberOfLines}>
      {children}
    </Text>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'light';

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  style,
  big,
  accessibilityLabel,
}: {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  big?: boolean;
  accessibilityLabel?: string;
}) {
  const v = buttonVariants[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: v.bg, borderColor: v.border },
        big && { minHeight: 72, paddingVertical: space.lg },
        (disabled || loading) && { opacity: 0.5 },
        pressed && { opacity: 0.8 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={big ? 26 : 20} color={v.fg} style={{ marginRight: space.sm }} />}
          <Text style={[styles.buttonText, { color: v.fg }, big && { fontSize: 18 }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

const buttonVariants: Record<ButtonVariant, { bg: string; fg: string; border: string }> = {
  primary: { bg: colors.forest, fg: colors.white, border: colors.forest },
  secondary: { bg: colors.white, fg: colors.forest, border: colors.forest },
  ghost: { bg: 'transparent', fg: colors.forest, border: 'transparent' },
  danger: { bg: colors.white, fg: colors.danger, border: colors.danger },
  light: { bg: colors.mint, fg: colors.forestDark, border: colors.mint },
};

export function IconButton({ icon, onPress, label, color = colors.forest, size = 26 }: { icon: IconName; onPress: () => void; label: string; color?: string; size?: number }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={10} style={styles.iconButton}>
      <Ionicons name={icon} size={size} color={color} />
    </Pressable>
  );
}

export function Field({
  label,
  error,
  hint,
  style,
  right,
  ...props
}: TextInputProps & { label?: string; error?: string; hint?: string; right?: React.ReactNode }) {
  return (
    <View style={[{ marginBottom: space.md }, style as any]}>
      {label ? <Label>{label}</Label> : null}
      <View style={[styles.inputWrap, error ? { borderColor: colors.danger } : null]}>
        <TextInput
          placeholderTextColor="#8C9486"
          style={[styles.input, props.multiline && { minHeight: 96, textAlignVertical: 'top' }]}
          accessibilityLabel={label}
          {...props}
        />
        {right}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export interface Option {
  value: string;
  label: string;
}

/** Big tappable chips instead of dropdowns: easier on small screens and for first-time users. */
export function ChipSelect({
  label,
  options,
  value,
  onChange,
  error,
  hint,
  allowClear,
}: {
  label?: string;
  options: Option[];
  value?: string | null;
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
  allowClear?: boolean;
}) {
  return (
    <View style={{ marginBottom: space.md }}>
      {label ? <Label>{label}</Label> : null}
      <View style={styles.chips}>
        {options.map((o) => {
          const active = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              onPress={() => onChange(active && allowClear ? '' : o.value)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function MultiChipSelect({
  label,
  options,
  value,
  onChange,
  error,
  hint,
  exclusive,
}: {
  label?: string;
  options: Option[];
  value: string[];
  onChange: (v: string[]) => void;
  error?: string;
  hint?: string;
  exclusive?: string; // an option that clears all others, e.g. "no_fencing"
}) {
  const toggle = (v: string) => {
    if (value.includes(v)) return onChange(value.filter((x) => x !== v));
    if (exclusive && v === exclusive) return onChange([v]);
    onChange([...value.filter((x) => x !== exclusive), v]);
  };
  return (
    <View style={{ marginBottom: space.md }}>
      {label ? <Label>{label}</Label> : null}
      <View style={styles.chips}>
        {options.map((o) => {
          const active = value.includes(o.value);
          return (
            <Pressable
              key={o.value}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: active }}
              onPress={() => toggle(o.value)}
              style={[styles.chip, active && styles.chipActive]}
            >
              {active && <Ionicons name="checkmark" size={16} color={colors.white} style={{ marginRight: 4 }} />}
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Checkbox({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={styles.checkRow}
    >
      <View style={[styles.checkBox, value && { backgroundColor: colors.forest, borderColor: colors.forest }]}>
        {value && <Ionicons name="checkmark" size={20} color={colors.white} />}
      </View>
      <Text style={[styles.body, { flex: 1 }]}>{label}</Text>
    </Pressable>
  );
}

export function Card({ children, style, onPress }: { children: React.ReactNode; style?: ViewStyle | ViewStyle[]; onPress?: () => void }) {
  if (onPress)
    return (
      <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.card, style as any, pressed && { opacity: 0.85 }]}>
        {children}
      </Pressable>
    );
  return <View style={[styles.card, style as any]}>{children}</View>;
}

export function Tile({ label, value, color = colors.leaf, icon, onPress, footer }: { label: string; value: React.ReactNode; color?: string; icon?: IconName; onPress?: () => void; footer?: React.ReactNode }) {
  return (
    <Card style={[styles.tile, { borderLeftColor: color }]} onPress={onPress}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {icon && <Ionicons name={icon} size={22} color={color} style={{ marginRight: space.sm }} />}
        <Text style={styles.tileLabel}>{label}</Text>
      </View>
      <Text style={styles.tileValue}>{value}</Text>
      {footer}
    </Card>
  );
}

export function Loading() {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={colors.forest} />
    </View>
  );
}

export function ErrorView({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.center}>
      <Ionicons name="cloud-offline-outline" size={40} color={colors.muted} />
      <Body muted style={{ textAlign: 'center', marginVertical: space.md }}>{message ?? t('common.error')}</Body>
      {onRetry && <Button title={t('common.retry')} onPress={onRetry} variant="secondary" />}
    </View>
  );
}

export function Empty({ message, icon = 'leaf-outline' }: { message: string; icon?: IconName }) {
  return (
    <View style={[styles.center, { paddingVertical: space.xxl }]}>
      <Ionicons name={icon} size={40} color={colors.leaf} />
      <Body muted style={{ textAlign: 'center', marginTop: space.md }}>{message}</Body>
    </View>
  );
}

export function Banner({ message, tone = 'info' }: { message: string; tone?: 'info' | 'error' | 'success' | 'warning' }) {
  const c = { info: colors.info, error: colors.danger, success: colors.forest, warning: colors.warning }[tone];
  return (
    <View style={[styles.banner, { borderColor: c, backgroundColor: `${c}14` }]} accessibilityLiveRegion="polite">
      <Text style={{ color: c, fontSize: 15 }}>{message}</Text>
    </View>
  );
}

export function Badge({ text, color = colors.leaf }: { text: string; color?: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: `${color}22` }]}>
      <Text style={{ color, fontSize: 12, fontWeight: '700' }}>{text}</Text>
    </View>
  );
}

export function Row({ children, style, gap = space.sm }: { children: React.ReactNode; style?: ViewStyle; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function KeyValue({ label, value, right }: { label: string; value: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={styles.kv}>
      <Text style={styles.kvLabel}>{label}</Text>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={styles.kvValue}>{value}</Text>
        {right}
      </View>
    </View>
  );
}

export const styles = StyleSheet.create({
  h1: { fontFamily: fonts.heading, fontSize: 26, color: colors.forestDark, marginBottom: space.md },
  h2: { fontFamily: fonts.headingSemi, fontSize: 20, color: colors.forestDark, marginBottom: space.sm },
  label: { fontSize: 13, fontWeight: '700', letterSpacing: 0.5, color: colors.muted, marginBottom: 6, textTransform: 'uppercase' },
  body: { fontSize: 16, color: colors.text, lineHeight: 22 },
  button: {
    minHeight: touch.minHeight,
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 16, fontWeight: '700' },
  iconButton: { padding: 6, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.input,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  input: { flex: 1, minHeight: touch.minHeight, paddingHorizontal: space.md, fontSize: 17, color: colors.text },
  error: { color: colors.danger, marginTop: 4, fontSize: 14 },
  hint: { color: colors.muted, marginTop: 4, fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: 22,
    backgroundColor: colors.input,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  chipActive: { backgroundColor: colors.forest, borderColor: colors.forest },
  chipText: { fontSize: 15, color: colors.text },
  chipTextActive: { color: colors.white, fontWeight: '700' },
  checkRow: { flexDirection: 'row', alignItems: 'center', minHeight: 52, gap: space.md },
  checkBox: { width: 30, height: 30, borderRadius: 6, borderWidth: 2, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.md,
    padding: space.lg,
    marginBottom: space.md,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  tile: { borderLeftWidth: 6, flex: 1, minWidth: 150 },
  tileLabel: { fontSize: 14, color: colors.muted, flex: 1 },
  tileValue: { fontFamily: fonts.heading, fontSize: 28, color: colors.forestDark, marginTop: space.sm },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl },
  banner: { borderWidth: 1, borderRadius: radius.sm, padding: space.md, marginBottom: space.md },
  badge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12, alignSelf: 'flex-start' },
  kv: { flexDirection: 'row', paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, gap: space.md },
  kvLabel: { width: 150, fontSize: 13, fontWeight: '700', color: colors.muted, textTransform: 'uppercase' },
  kvValue: { fontSize: 16, color: colors.text, flexShrink: 1 },
});
