import { Alert, Linking } from 'react-native';
import * as Location from 'expo-location';

// Legacy hardcoded demo coordinates from early development — treated as "not yet pinned"
const LEGACY_DEMO_COORDS = [
  { lat: 22.8123, lng: 70.8354 },
  { lat: 22.8125, lng: 70.8355 },
  { lat: 22.8128, lng: 70.8358 },
  { lat: 22.8130, lng: 70.8360 },
  { lat: 22.8120, lng: 70.8236 },
];

export function isValidCoords(lat, lng) {
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return false;
  if (nLat === 0 && nLng === 0) return false;
  return Math.abs(nLat) <= 90 && Math.abs(nLng) <= 180;
}

export function isDemoCoordinates(lat, lng) {
  if (!isValidCoords(lat, lng)) return false;
  const nLat = Number(lat);
  const nLng = Number(lng);
  return LEGACY_DEMO_COORDS.some(
    (d) => Math.abs(nLat - d.lat) < 0.00015 && Math.abs(nLng - d.lng) < 0.00015
  );
}

/**
 * Extracts latitude & longitude from a pasted coordinate pair or Google Maps URL.
 * Supports:
 * - "22.3039, 70.8022"
 * - ".../@22.3039,70.8022,17z"
 * - "...?q=22.3039,70.8022" or "destination=22.3039,70.8022" or "ll=22.3039,70.8022"
 * - "...!3d22.3039!4d70.8022..."
 */
export function parseGoogleMapsCoords(input) {
  const text = String(input || '').trim();
  if (!text) return null;

  const patterns = [
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|query|destination|ll|center)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/i,
    /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/,
  ];

  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const lat = parseFloat(m[1]);
      const lng = parseFloat(m[2]);
      if (isValidCoords(lat, lng)) {
        return { latitude: Number(lat.toFixed(6)), longitude: Number(lng.toFixed(6)) };
      }
    }
  }
  return null;
}

/**
 * Acquires the device's real live foreground GPS coordinates via expo-location.
 * Never returns fake/hardcoded coordinates.
 */
export async function getCurrentGpsCoords({ accuracy = Location.Accuracy.High } = {}) {
  const servicesEnabled = await Location.hasServicesEnabledAsync().catch(() => true);
  if (!servicesEnabled) {
    throw new Error('Please turn ON Location / GPS in your device settings and try again.');
  }

  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') {
    throw new Error('Location permission is required to capture the real shop GPS location.');
  }

  const position = await Location.getCurrentPositionAsync({ accuracy });
  const { latitude, longitude } = position?.coords || {};
  if (!isValidCoords(latitude, longitude)) {
    throw new Error('Could not acquire valid GPS coordinates. Please step outdoors and retry.');
  }

  return {
    latitude: Number(latitude.toFixed(6)),
    longitude: Number(longitude.toFixed(6)),
  };
}

/**
 * Opens Google Maps for a shop:
 * - If real GPS coordinates exist (not a legacy demo default), launches turn-by-turn directions.
 * - Otherwise searches Google Maps by real shopName + address + city (never routes to fake Morbi pin).
 */
export function openShopInGoogleMaps(shop) {
  const lat = shop?.location?.latitude;
  const lng = shop?.location?.longitude;

  if (isValidCoords(lat, lng) && !isDemoCoordinates(lat, lng)) {
    const url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
    Linking.openURL(url).catch(() =>
      Alert.alert('Maps Error', 'Could not open Google Maps navigation.')
    );
    return;
  }

  const queryParts = [shop?.shopName, shop?.address, shop?.city]
    .map((v) => String(v || '').trim())
    .filter(Boolean);
  const query = queryParts.join(', ');

  if (!query) {
    Alert.alert(
      'Location Missing',
      'No real GPS pin or address is saved for this shop. Open Edit Shop to pin its live GPS or paste a Google Maps link.'
    );
    return;
  }

  const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  Linking.openURL(url).catch(() =>
    Alert.alert('Maps Error', 'Could not open Google Maps.')
  );
}
