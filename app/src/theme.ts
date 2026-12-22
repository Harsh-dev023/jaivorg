import { Platform } from 'react-native';

export const colors = {
  leaf: '#5B8C3A', // primary leaf green
  forest: '#3F6B26', // dark green buttons
  forestDark: '#2C4D1A',
  mint: '#EEF4E8',
  sky: '#E7F1F7',
  white: '#FFFFFF',
  input: '#F1F2EF', // light grey input fields
  border: '#D9DDD3',
  text: '#1F2A17',
  muted: '#5F6B57',
  danger: '#B3261E',
  warning: '#B26A00',
  critical: '#C62828',
  info: '#2F6F95',
  bg: '#F7F8F4',
};

export const fonts = {
  heading: 'Lora_700Bold',
  headingSemi: 'Lora_600SemiBold',
  body: Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui' }) as string,
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 8, md: 12, lg: 18 };
// Large tap targets for farmers using the app outdoors.
export const touch = { minHeight: 52 };
export const WIDE_BREAKPOINT = 900;
