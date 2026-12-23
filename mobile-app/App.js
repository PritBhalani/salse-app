import React, { useState, useEffect, useRef } from 'react';
import {
  StatusBar,
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
  Alert,
  AppState,
  Dimensions,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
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

function SafeShell({ children, centered = false }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  let topPad = insets.top;
  let bottomPad = insets.bottom;

  if (Platform.OS === 'android') {
    const statusHeight = StatusBar.currentHeight || 0;
    topPad = Math.max(insets.top, statusHeight);

    const screenHeight = Dimensions.get('screen').height || height;
    const screenGap = Math.max(0, screenHeight - height - topPad);
    const shortestSide = Math.min(width, height);
    const isTablet = shortestSide >= 600;

    if (insets.bottom > 0) {
      // Exact native inset (covers gesture bar, 3-button nav bar, and reported taskbar)
      bottomPad = insets.bottom;
    } else if (screenGap >= 20) {
      // Window was already resized by OS above the navigation bar (non-edge-to-edge)
      bottomPad = 0;
    } else {
      // Edge-to-edge fallback for Samsung One UI persistent taskbar & OEMs reporting 0 inset
      bottomPad = isTablet ? 56 : 16;
    }
  }

  return (
    <View
      style={[
        styles.safeArea,
        {
          paddingTop: topPad,
          paddingBottom: bottomPad,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
        centered && { alignItems: 'center', justifyContent: 'center' },
      ]}
    >
      <StatusBar barStyle="light-content" backgroundColor="#090d16" translucent />
      {children}
    </View>
  );
}

// Crash-guard ErrorBoundary so any unexpected JS error shows a clean recovery screen
// instead of closing the app repeatedly.
class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected error occurred',
    };
  }

  componentDidCatch(error) {
    console.warn('AppErrorBoundary caught error:', error?.message);
  }

  handleRecover = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  handleSafeReload = () => {
    if (Platform.OS !== 'web' && Updates.isEnabled) {
      Updates.reloadAsync().catch(() => this.handleRecover());
    } else {
      this.handleRecover();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.errorContainer}>
          <StatusBar barStyle="light-content" backgroundColor="#090d16" />
          <Text style={styles.errorTitle}>Something went wrong</Text>
          <Text style={styles.errorMessage} numberOfLines={4}>
            {this.state.errorMessage}
          </Text>
          <TouchableOpacity style={styles.errorBtn} onPress={this.handleRecover}>
            <Text style={styles.errorBtnText}>Try Again</Text>
          </TouchableOpacity>
          {Platform.OS !== 'web' && Updates.isEnabled && (
            <TouchableOpacity style={styles.errorBtnSecondary} onPress={this.handleSafeReload}>
              <Text style={styles.errorBtnSecondaryText}>Reload App</Text>
            </TouchableOpacity>
          )}
        </View>
      );
    }
    return this.props.children;
  }
}

function AppContent() {
  const [currentUser, setCurrentUser] = useState(null);
  const [currentScreen, setCurrentScreen] = useState('TODAY_BEAT');
  const [selectedShop, setSelectedShop] = useState(null);
  const [initializingSession, setInitializingSession] = useState(true);
  const otaCheckingRef = useRef(false);
  const otaPromptedRef = useRef(false);

  // Safe delayed background OTA check for EAS Updates (no Play Store needed)
  useEffect(() => {
    if (__DEV__ || Platform.OS === 'web' || !Updates.isEnabled) return;
    if (initializingSession) return;

    let cancelled = false;
    let startupTimer = null;

    const checkForOtaUpdate = async () => {
      if (cancelled || otaCheckingRef.current || otaPromptedRef.current) return;
      if (AppState.currentState && AppState.currentState !== 'active') return;
      otaCheckingRef.current = true;
      try {
        const result = await Updates.checkForUpdateAsync();
        if (!result?.isAvailable || cancelled) return;

        const fetchRes = await Updates.fetchUpdateAsync();
        // Only prompt if a brand-new update bundle was actually downloaded
        if (!fetchRes?.isNew || cancelled) return;

        otaPromptedRef.current = true;
        Alert.alert(
          'App Update Ready',
          'A new update has been downloaded. Restart now to apply it, or choose Later to apply automatically next time you open the app.',
          [
            { text: 'Later', style: 'cancel' },
            {
              text: 'Restart Now',
              onPress: () => {
                // Delay slightly so Android finishes closing the native Alert dialog before reloadAsync
                setTimeout(() => {
                  Updates.reloadAsync().catch(() => {});
                }, 350);
              },
            },
          ],
          { cancelable: true }
        );
      } catch {
        // Offline or incompatible update — ignore silently so app never crashes
      } finally {
        otaCheckingRef.current = false;
      }
    };

    // Wait briefly after startup so we don't race with expo-updates ON_LOAD check or session restore
    startupTimer = setTimeout(checkForOtaUpdate, 2500);
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') checkForOtaUpdate();
    });
    return () => {
      cancelled = true;
      if (startupTimer) clearTimeout(startupTimer);
      sub.remove();
    };
  }, [initializingSession]);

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
        <SafeShell centered>
          <ActivityIndicator size="large" color="#0284c7" />
        </SafeShell>
      </SafeAreaProvider>
    );
  }

  if (!currentUser) {
    return (
      <SafeAreaProvider>
        <SafeShell>
          <LoginScreen onLoginSuccess={handleLoginSuccess} />
        </SafeShell>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeShell>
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
      </SafeShell>
    </SafeAreaProvider>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppContent />
    </AppErrorBoundary>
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
  errorContainer: {
    flex: 1,
    backgroundColor: '#090d16',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  errorMessage: {
    color: '#94a3b8',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 18,
  },
  errorBtn: {
    backgroundColor: '#0284c7',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    marginBottom: 10,
  },
  errorBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: 'bold',
  },
  errorBtnSecondary: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
  },
  errorBtnSecondaryText: {
    color: '#cbd5e1',
    fontSize: 12,
    fontWeight: '600',
  },
});
