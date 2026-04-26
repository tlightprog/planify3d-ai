import { Platform } from 'react-native';
import Constants from 'expo-constants';

// Expo stores the Metro bundler host in hostUri (e.g. "192.168.1.5:8082").
// Stripping the port gives us the Mac's actual LAN IP, which works for
// physical devices, simulators, and emulators without any manual config.
function devHost(): string {
  if (Platform.OS === 'android') return '10.0.2.2';
  const hostUri: string | undefined =
    (Constants.expoConfig as any)?.hostUri ??
    (Constants as any).manifest?.debuggerHost ??
    (Constants as any).manifest2?.extra?.expoGo?.debuggerHost;
  if (hostUri) return hostUri.split(':')[0];
  return 'localhost'; // iOS Simulator fallback
}

export const API_URL = __DEV__
  ? `http://${devHost()}:3001`
  : 'https://your-production-api.com';

export const DEFAULT_CEILING_HEIGHT = 2.7;
export const MIN_CEILING_HEIGHT = 2.0;
export const MAX_CEILING_HEIGHT = 5.0;
export const CEILING_HEIGHT_STEP = 0.1;
