import React, { useState, useEffect, useRef } from 'react';
import { StatusBar, StyleSheet, View, Platform, ActivityIndicator, Alert, AppState } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as Updates from 'expo-updates';
import { setAuthToken, setDeviceId } from './src/config/api';
import { getUserSession, clearUserSession, getOrCreateInstallDeviceId } from './src/utils/offlineSync';
import { registerForPushNotificationsAsync, unregisterPushTokenAsync } from './src/utils/pushNotifications';

// Mobile Screens
import { LoginScreen } from './src/screens/LoginScreen';
import { TodayBeatScreen } from './src/screens/TodayBeatScreen';
import { ShopDetailScreen } from './src/screens/ShopDetailScreen';
import { NewOrderScreen } from './src/screens/NewOrderScreen';
import { CollectPaymentScreen } from './src/screens/CollectPaymentScreen';
import { RegisterShopScreen } from './src/screens/RegisterShopScreen';
import { ShopOwnerHomeScreen } from './src/screens/ShopOwnerHomeScreen';

export default function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [currentScreen, setCurrentScreen] = useState('TODAY_BEAT');
  const [selectedShop, setSelectedShop] = useState(null);
  const [initializingSession, setInitializingSession] = useState(true);
  const otaCheckingRef = useRef(false);
  const otaPromptedRef = useRef(false);

  // Silent background OTA check for EAS Updates (no Play Store needed)
  useEffect(() => {
    if (__DEV__ || Platform.OS === 'web' || !Updates.isEnabled) return;

    const checkForOtaUpdate = async () => {
      if (otaCheckingRef.current || otaPromptedRef.current) return;
      otaCheckingRef.current = true;
      try {
        const result = await Updates.checkForUpdateAsync();
        if (result.isAvailable) {
          await Updates.fetchUpdateAsync();
          otaPromptedRef.current = true;
          Alert.alert(
            'App Update Ready',
            'A new update has been downloaded. Restart the app now to apply the latest changes.',
            [
              { text: 'Later', style: 'cancel' },
              {
                text: 'Restart Now',
                onPress: () => Updates.reloadAsync().catch(() => {}),
              },
            ]
          );
        }
      } catch {
        // Offline or dev build without manifest — ignore silently
      } finally {
        otaCheckingRef.current = false;
      }
    };

    checkForOtaUpdate();
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') checkForOtaUpdate();
    });
    return () => sub.remove();
  }, []);

  // Restore persistent login session on startup (works with or without internet)
  useEffect(() => {
    const restoreSession = async () => {
      try {
        const installDeviceId = await getOrCreateInstallDeviceId();
        setDeviceId(installDeviceId);
        const session = await getUserSession();
        if (session.user) {
          if (session.token) setAuthToken(session.token);
          setCurrentUser(session.user);
          if (session.user.role === 'SHOP_OWNER') {
            setCurrentScreen('SHOP_OWNER_HOME');
            registerForPushNotificationsAsync();
          } else {
            setCurrentScreen('TODAY_BEAT');
          }
        }
      } catch (err) {
        console.warn('Session restore error:', err.message);
      } finally {
        setInitializingSession(false);
      }
    };
    restoreSession();
  }, []);

  const handleLoginSuccess = (user) => {
    setCurrentUser(user);
    if (user.role === 'SHOP_OWNER') {
      setCurrentScreen('SHOP_OWNER_HOME');
      registerForPushNotificationsAsync();
    } else {
      setCurrentScreen('TODAY_BEAT');
    }
  };

  const handleLogout = async () => {
    if (currentUser?.role === 'SHOP_OWNER') {
      await unregisterPushTokenAsync();
    }
    await clearUserSession();
    setCurrentUser(null);
    setCurrentScreen('LOGIN');
    setSelectedShop(null);
  };

  const navigateTo = (screen, shop = null) => {
    if (shop) setSelectedShop(shop);
    setCurrentScreen(screen);
  };

  if (initializingSession) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={[styles.safeArea, { alignItems: 'center', justifyContent: 'center' }]} edges={['top', 'bottom', 'left', 'right']}>
          <StatusBar barStyle="light-content" backgroundColor="#090d16" />
          <ActivityIndicator size="large" color="#0284c7" />
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  if (!currentUser) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
          <StatusBar barStyle="light-content" backgroundColor="#090d16" />
          <LoginScreen onLoginSuccess={handleLoginSuccess} />
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <StatusBar barStyle="light-content" backgroundColor="#090d16" />

      {currentUser.role === 'SHOP_OWNER' ? (
        <ShopOwnerHomeScreen user={currentUser} onLogout={handleLogout} />
      ) : (
        /* Salesman Screen Flow */
        <View style={styles.screenContainer}>
          {currentScreen === 'TODAY_BEAT' && (
            <TodayBeatScreen
              user={currentUser}
              onSelectShop={(shop) => navigateTo('SHOP_DETAIL', shop)}
              onPunchOrder={(shop) => navigateTo('NEW_ORDER', shop)}
              onCollectPayment={(shop) => navigateTo('COLLECT_PAYMENT', shop)}
              onOpenRegisterShop={() => navigateTo('REGISTER_SHOP')}
              onLogout={handleLogout}
            />
          )}

          {currentScreen === 'SHOP_DETAIL' && (
            <ShopDetailScreen
              shop={selectedShop}
              onBack={() => navigateTo('TODAY_BEAT')}
              onPunchOrder={(shop) => navigateTo('NEW_ORDER', shop)}
              onCollectPayment={(shop) => navigateTo('COLLECT_PAYMENT', shop)}
            />
          )}

          {currentScreen === 'NEW_ORDER' && (
            <NewOrderScreen
              shop={selectedShop}
              onBack={() => navigateTo('SHOP_DETAIL')}
              onOrderSuccess={() => navigateTo('SHOP_DETAIL')}
            />
          )}

          {currentScreen === 'COLLECT_PAYMENT' && (
            <CollectPaymentScreen
              shop={selectedShop}
              onBack={() => navigateTo('SHOP_DETAIL')}
              onPaymentSuccess={() => navigateTo('SHOP_DETAIL')}
            />
          )}

          {currentScreen === 'REGISTER_SHOP' && (
            <RegisterShopScreen
              onBack={() => navigateTo('TODAY_BEAT')}
              onRegisterSuccess={() => navigateTo('TODAY_BEAT')}
            />
          )}
        </View>
      )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#090d16',
  },
  screenContainer: {
    flex: 1,
    backgroundColor: '#090d16',
  },
});
