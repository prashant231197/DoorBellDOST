import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeModules, PermissionsAndroid, Platform } from 'react-native';

const DEVICE_ID_KEY = '@swiggy_device_id';
const V2_AUTH_SESSION_KEY = '@swiggy_v2_auth_session';

export interface DeviceLocation {
  lat: number;
  lng: number;
}

export interface OtpSessionContext {
  mobile: string;
  deviceId: string;
  sid: string;
  tid: string;
  lat: number;
  lng: number;
  token?: string;
  xswiggyAuth?: string;
  xAwsWafToken?: string;
  devOtpCode?: string;
  statusMessage?: string;
}

export const CLONING_SIGNALS_DATA = {
  appFilesDirPathInvalid: false,
  workProfileEnabled: false,
  deviceModelVmos: false,
  developerModeEnabled: false,
  packageName: 'in.swiggy.android.toing',
  emulatorStatus: false,
} as const;

export function generateSessionToken(prefix: string): string {
  const randomPart = `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 14)}`;
  return `${prefix}_${randomPart}`;
}

export async function getOrCreateDeviceId(): Promise<string> {
  const existing = await AsyncStorage.getItem(DEVICE_ID_KEY);
  if (existing) return existing;

  const rand = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const created = `dd-${Platform.OS}-${rand}`;
  await AsyncStorage.setItem(DEVICE_ID_KEY, created);
  return created;
}

export async function saveV2AuthSession(session: OtpSessionContext): Promise<void> {
  await AsyncStorage.setItem(V2_AUTH_SESSION_KEY, JSON.stringify(session));
}

export async function loadV2AuthSession(): Promise<OtpSessionContext | null> {
  const raw = await AsyncStorage.getItem(V2_AUTH_SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as OtpSessionContext;
  } catch {
    return null;
  }
}

export async function clearV2AuthSession(): Promise<void> {
  await AsyncStorage.removeItem(V2_AUTH_SESSION_KEY);
}

export async function getCurrentLocation(): Promise<DeviceLocation> {
  const fallback: DeviceLocation = { lat: 28.5245, lng: 77.2066 };

  if (Platform.OS === 'android') {
    try {
      const fineGranted = await PermissionsAndroid.check(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
      );
      let hasPerm = fineGranted;
      if (!hasPerm) {
        const result = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
        ]);
        hasPerm =
          result[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] ===
            PermissionsAndroid.RESULTS.GRANTED ||
          result[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION] ===
            PermissionsAndroid.RESULTS.GRANTED;
      }

      if (hasPerm && NativeModules.DoorbellDostLocation?.getCurrentLocation) {
        const loc = await NativeModules.DoorbellDostLocation.getCurrentLocation();
        if (
          loc &&
          typeof loc.lat === 'number' &&
          typeof loc.lng === 'number' &&
          Number.isFinite(loc.lat) &&
          Number.isFinite(loc.lng)
        ) {
          return {
            lat: Number(loc.lat.toFixed(6)),
            lng: Number(loc.lng.toFixed(6)),
          };
        }
      }
    } catch {
      // Fallback if GPS is disabled or permission rejected
    }
    return fallback;
  }

  if (
    Platform.OS === 'web' &&
    typeof navigator !== 'undefined' &&
    navigator.geolocation
  ) {
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(fallback), 2500);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          clearTimeout(timer);
          resolve({
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
          });
        },
        () => {
          clearTimeout(timer);
          resolve(fallback);
        },
        { enableHighAccuracy: false, timeout: 2200, maximumAge: 60000 }
      );
    });
  }

  return fallback;
}

function pickFirstString(
  sources: Array<Record<string, unknown> | undefined>,
  keys: string[]
): string | undefined {
  for (const src of sources) {
    if (!src) continue;
    for (const key of keys) {
      const val = src[key];
      if (typeof val === 'string' && val.trim().length > 0) {
        return val.trim();
      }
      if (typeof val === 'number' && Number.isFinite(val)) {
        return String(val);
      }
    }
  }
  return undefined;
}

function pickFirstNumber(
  sources: Array<Record<string, unknown> | undefined>,
  keys: string[]
): number | undefined {
  for (const src of sources) {
    if (!src) continue;
    for (const key of keys) {
      const val = src[key];
      if (typeof val === 'number' && Number.isFinite(val)) return val;
      if (typeof val === 'string' && val.trim().length > 0) {
        const parsed = Number(val);
        if (Number.isFinite(parsed)) return parsed;
      }
    }
  }
  return undefined;
}

/**
 * Extracts session variables (`lat`, `lng`, `deviceId`/`swuid`, `tid`/`Tid`, `sid`,
 * `token`, `x-swiggy-auth`, `x-aws-waf-token`) from response headers or JSON body.
 */
export function extractAuthSessionVars(
  res: Response,
  rawBody: Record<string, unknown>,
  fallback: OtpSessionContext
): OtpSessionContext {
  const nestedData =
    rawBody && typeof rawBody.data === 'object' && rawBody.data !== null
      ? (rawBody.data as Record<string, unknown>)
      : undefined;

  const headerMap: Record<string, unknown> = {};
  const headerKeys = [
    'lat',
    'lng',
    'swuid',
    'deviceId',
    'deviceid',
    'Tid',
    'tid',
    'sid',
    'token',
    'x-swiggy-auth',
    'x-swiggy-auth',
    'x-aws-waf-token',
  ];
  for (const key of headerKeys) {
    const val = res.headers?.get?.(key);
    if (val) headerMap[key] = val;
  }

  const sources = [nestedData, rawBody, headerMap];

  const lat = pickFirstNumber(sources, ['lat', 'latitude']) ?? fallback.lat;
  const lng = pickFirstNumber(sources, ['lng', 'lon', 'longitude']) ?? fallback.lng;
  const deviceId =
    pickFirstString(sources, ['deviceId', 'device_id', 'deviceid', 'swuid']) ?? fallback.deviceId;
  const tid = pickFirstString(sources, ['tid', 'Tid', 'TID']) ?? fallback.tid;
  const sid = pickFirstString(sources, ['sid', 'Sid', 'SID']) ?? fallback.sid;
  const token = pickFirstString(sources, ['token', 'authToken', 'accessToken']) ?? fallback.token;
  const xswiggyAuth =
    pickFirstString(sources, [
      'x-swiggy-auth',
      'x-swiggy-auth',
      'x_swiggy_auth',
      'xswiggyAuth',
    ]) ?? fallback.xswiggyAuth;
  const xAwsWafToken =
    pickFirstString(sources, [
      'x-aws-waf-token',
      'x_aws_waf_token',
      'xAwsWafToken',
      'awsWafToken',
    ]) ?? fallback.xAwsWafToken;
  const devOtpCode = pickFirstString(sources, ['devOtpCode', 'otpCode', 'otp']);
  const statusMessage = pickFirstString(sources, ['statusMessage', 'status_message', 'message']);

  return {
    mobile: fallback.mobile,
    deviceId,
    sid,
    tid,
    lat,
    lng,
    token,
    xswiggyAuth,
    xAwsWafToken,
    devOtpCode,
    statusMessage,
  };
}

export function buildswiggyHeaders(params: {
  deviceId: string;
  lat: number;
  lng: number;
  sid?: string;
  tid?: string;
  token?: string | null;
  xswiggyAuth?: string | null;
  xAwsWafToken?: string | null;
}): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'x-channel': 'toing-app',
    category: 'food',
    'app-version': '4.117.0',
    'version-code': '1835',
    'os-version': '14',
    'pl-version': '143',
    lat: String(params.lat),
    lng: String(params.lng),
    swuid: params.deviceId,
    deviceId: params.deviceId,
    Tid: params.tid || '',
    sid: params.sid || '',
    token: params.token || '',
    'x-swiggy-auth': params.xswiggyAuth || '',
    'faw-flags': '1354',
    'x-aws-waf-token': params.xAwsWafToken || '',
    manufacturer: 'GOOGLE',
    'model-name': 'Pixel',
  };

  if (Platform.OS !== 'web') {
    headers['User-Agent'] = 'swiggy-Android';
    // Omit manual Accept-Encoding: gzip so Android OkHttp auto-sends gzip and transparently decompresses JSON responses.
    headers.Connection = 'keep-alive';
  }

  return headers;
}
