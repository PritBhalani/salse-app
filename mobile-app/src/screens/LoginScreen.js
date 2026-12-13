import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { mobileAPI, setAuthToken, setDeviceId } from '../config/api';
import { saveUserSession, getUserSession, getOrCreateInstallDeviceId } from '../utils/offlineSync';

export const LoginScreen = ({ onLoginSuccess }) => {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedRole, setSelectedRole] = useState('SALESMAN');

  const handleSelectRole = (role) => {
    setSelectedRole(role);
  };

  const handleLogin = async () => {
    if (!phone || !password) {
      Alert.alert('Required Fields', 'Please enter your registered phone number and password');
      return;
    }

    setLoading(true);
    try {
      const installDeviceId = await getOrCreateInstallDeviceId();
      setDeviceId(installDeviceId);

      const res = await mobileAPI.post('/auth/login', {
        phone: phone.trim(),
        password,
        deviceId: installDeviceId,
      });

      if (res.data.success) {
        const loggedUser = res.data.user;
        if (loggedUser?.role === 'ADMIN' || loggedUser?.role === 'WAREHOUSE') {
          Alert.alert(
            'Web Portal Account',
            'Boss and Warehouse accounts use the Web Admin Portal (https://salse-app.onrender.com). Please sign in here using a Salesman or Shop Owner account.'
          );
          setLoading(false);
          return;
        }
        setAuthToken(res.data.token);
        setDeviceId(loggedUser?.deviceId || installDeviceId);
        await saveUserSession(loggedUser, res.data.token);
        onLoginSuccess(loggedUser);
      }
    } catch (err) {
      // Offline fallback check: If phone matches cached user on device
      const session = await getUserSession();
      if (session.user && session.user.phone === phone) {
        if (session.token) setAuthToken(session.token);
        Alert.alert(
          'Offline Mode Login ⚡',
          `No network detected. Logged in via saved credentials for ${session.user.name}. You can punch orders and visits offline.`
        );
        onLoginSuccess(session.user);
      } else {
        const msg = !err.response
          ? 'Network unavailable. First-time login on a new device requires an active internet connection.'
          : err.response?.data?.message || 'Login failed. Please verify credentials.';
        Alert.alert('Authentication Failed', msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
        <View style={styles.logoBadge}>
          <Image
            source={require('../../assets/logo.png')}
            style={styles.logoImage}
            resizeMode="contain"
          />
        </View>
        <Text style={styles.title}>SHIVAM MARKETING</Text>
        <Text style={styles.subtitle}>Bath Accessories Wholesale & Field Sales</Text>

        {/* Role Mode Tabs */}
        <View style={styles.tabContainer}>
          <TouchableOpacity
            style={[styles.tabButton, selectedRole === 'SALESMAN' && styles.tabButtonActive]}
            onPress={() => handleSelectRole('SALESMAN')}
          >
            <Text style={[styles.tabText, selectedRole === 'SALESMAN' && styles.tabTextActive]}>
              Salesman
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, selectedRole === 'SHOP_OWNER' && styles.tabButtonActive]}
            onPress={() => handleSelectRole('SHOP_OWNER')}
          >
            <Text style={[styles.tabText, selectedRole === 'SHOP_OWNER' && styles.tabTextActive]}>
              Shop Owner
            </Text>
          </TouchableOpacity>
        </View>

        {/* Form Inputs */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Registered Phone Number</Text>
          <TextInput
            style={styles.input}
            keyboardType="phone-pad"
            value={phone}
            onChangeText={setPhone}
            placeholder="10-digit mobile"
            placeholderTextColor="#64748b"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Password</Text>
          <TextInput
            style={styles.input}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            placeholder="Enter password"
            placeholderTextColor="#64748b"
          />
        </View>

        <TouchableOpacity
          style={[styles.loginButton, loading && styles.loginButtonDisabled]}
          onPress={handleLogin}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#ffffff" size="small" />
          ) : (
            <Text style={styles.loginButtonText}>
              Sign In as {selectedRole === 'SALESMAN' ? 'Salesman' : 'Shop Owner'} &rarr;
            </Text>
          )}
        </TouchableOpacity>

        {selectedRole === 'SHOP_OWNER' ? (
          <Text style={styles.helperNote}>
            * Shop owners receive their User ID & Password directly from their visiting salesman during onboard registration.
          </Text>
        ) : (
          <Text style={styles.helperNote}>
            * Salesman credentials are created and managed by the Admin from the CRM portal.
          </Text>
        )}
      </View>
    </ScrollView>
  </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090d16',
  },
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    paddingVertical: 32,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#111827',
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: '#1f2937',
    alignItems: 'center',
  },
  logoBadge: {
    width: 88,
    height: 88,
    borderRadius: 22,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    borderWidth: 2,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
    padding: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 4,
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ffffff',
    letterSpacing: 1,
  },
  subtitle: {
    fontSize: 12,
    color: '#38bdf8',
    marginBottom: 20,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 4,
    marginBottom: 20,
    width: '100%',
    borderWidth: 1,
    borderColor: '#334155',
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
  },
  tabButtonActive: {
    backgroundColor: '#0284c7',
  },
  tabText: {
    fontSize: 12,
    color: '#94a3b8',
    fontWeight: '600',
  },
  tabTextActive: {
    color: '#ffffff',
    fontWeight: 'bold',
  },
  inputGroup: {
    width: '100%',
    marginBottom: 14,
  },
  label: {
    fontSize: 11,
    color: '#94a3b8',
    fontWeight: 'bold',
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  input: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#ffffff',
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  loginButton: {
    width: '100%',
    backgroundColor: '#0284c7',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  loginButtonDisabled: {
    opacity: 0.6,
  },
  loginButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  helperNote: {
    fontSize: 10,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 16,
    lineHeight: 14,
  },
});
