import Constants from 'expo-constants';
import { Platform } from 'react-native';

function defaultApiUrl() {
  // Android emulator reaches the host machine at 10.0.2.2
  if (Platform.OS === 'android' && !Constants.isDevice) return 'http://10.0.2.2:8000';
  return 'http://localhost:8000';
}

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || defaultApiUrl()).replace(/\/$/, '');
