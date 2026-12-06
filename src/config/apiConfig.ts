import { Platform } from 'react-native';

/**
 * Backend API configuration for swiggy SQLite Server.
 * - On Web (laptop browser): uses http://127.0.0.1:4546
 * - On Android Emulator: uses http://10.0.2.2:4546
 * - On Physical Android Phone over Wi-Fi: set LAN_API_URL to your PC's IPv4 (e.g. http://192.168.1.10:4546)
 */
const LAN_API_URL = 'https://scanned-resolve-searched-collecting.trycloudflare.com';

export const API_BASE_URL =
  LAN_API_URL ||
  (Platform.OS === 'android' ? 'http://10.0.2.2:4546' : 'http://127.0.0.1:4546');

/**
 * swiggy V2 Login Auth API base URL.
 * Calls:
 * - GET  ${AUTH_API_BASE_URL}/api/v3/app/sms_otp?mobile=<10_DIGIT_MOBILE>
 * - POST ${AUTH_API_BASE_URL}/api/v3/app/login/verify?otp_source=Sms-manual
 *
 * For offline local SQLite server testing only, set this to API_BASE_URL.
 */
export const AUTH_API_BASE_URL = 'https://profile.swiggy.com';

/**
 * Address recommendation / reverse geocoding API base URL.
 * Calls GET ${MAPS_API_BASE_URL}/address/recommend?latlng=<lat>,<lng>
 */
export const MAPS_API_BASE_URL = 'https://maps.swiggy.com';

/**
 * Superuser mobile number allowed to sign in directly without OTP verification.
 */
export const SUPER_USER_MOBILE = '6204507166';
