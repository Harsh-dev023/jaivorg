import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { api } from '../api/client';

// Must match apps/notifications/push.py CHANNELS on the server.
export const CHANNELS = { critical: 'critical_alerts', informative: 'general_alerts' } as const;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }),
});

export async function setupChannels() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNELS.critical, {
    name: 'Critical alerts (fire, water logging)',
    importance: Notifications.AndroidImportance.MAX, // heads-up
    vibrationPattern: [0, 400, 200, 400],
    sound: 'default',
    lightColor: '#C62828',
  });
  await Notifications.setNotificationChannelAsync(CHANNELS.informative, {
    name: 'Reminders (irrigation, pruning, planting, filter)',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

/** Asks permission and sends this phone's FCM token to the server. Safe to call on every login. */
export async function registerForPush() {
  if (Platform.OS === 'web' || !Device.isDevice) return null;
  try {
    await setupChannels();
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return null;
    const token = await Notifications.getDevicePushTokenAsync();
    await api.post('/api/auth/devices/', { token: String(token.data), platform: Platform.OS, kind: 'registration_token' });
    return String(token.data);
  } catch (err) {
    console.warn('push registration failed', err);
    return null;
  }
}
