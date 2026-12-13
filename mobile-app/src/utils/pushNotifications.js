import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { mobileAPI } from '../config/api';

const PUSH_TOKEN_KEY = '@salase_expo_push_token';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

/**
 * Requests notification permission, obtains the Expo Push Token,
 * and registers it with the backend for the logged-in user.
 */
export async function registerForPushNotificationsAsync() {
  if (Platform.OS === 'web') return null;

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Wholesale Updates',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#0284c7',
      });
    }

    if (!Device.isDevice) {
      return null;
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      return null;
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const tokenRes = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const pushToken = tokenRes?.data;

    if (pushToken) {
      await AsyncStorage.setItem(PUSH_TOKEN_KEY, pushToken);
      await mobileAPI.post('/notifications/register-token', { pushToken });
    }

    return pushToken || null;
  } catch (err) {
    console.warn('Push notification registration skipped:', err.message);
    return null;
  }
}

/**
 * Unregisters the saved Expo Push Token on logout.
 */
export async function unregisterPushTokenAsync() {
  try {
    const pushToken = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
    if (pushToken) {
      await mobileAPI.delete('/notifications/register-token', {
        data: { pushToken },
      });
      await AsyncStorage.removeItem(PUSH_TOKEN_KEY);
    }
  } catch (err) {
    console.warn('Push token cleanup skipped:', err.message);
  }
}
