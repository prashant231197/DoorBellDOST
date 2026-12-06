import {
  API_BASE_URL,
  AUTH_API_BASE_URL,
  MAPS_API_BASE_URL,
  SUPER_USER_MOBILE,
} from '../config/apiConfig';
import {
  buildswiggyHeaders,
  CLONING_SIGNALS_DATA,
  extractAuthSessionVars,
  generateSessionToken,
  getCurrentLocation,
  getOrCreateDeviceId,
  loadV2AuthSession,
  OtpSessionContext,
  saveV2AuthSession,
} from './deviceSession';
import {
  AddonItem,
  AddressItem,
  AppNotification,
  BookingRecord,
  CartItem,
  DynamicIconKey,
  QuestItem,
  RecommendedAddress,
  ServiceItem,
  UserProfile,
  WalletTransaction,
} from '../types/app';

const DEFAULT_TIMEOUT_MS = 10000;

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`Request timed out. Unable to reach server (${url}).`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function apiRequest<T>(
  path: string,
  options: RequestInit & { token?: string | null; timeoutMs?: number } = {}
): Promise<T> {
  const { token, headers, timeoutMs, ...rest } = options;
  const finalHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...(headers as Record<string, string> | undefined),
  };
  if (token) {
    finalHeaders.Authorization = `Bearer ${token}`;
  }

  const res = await fetchWithTimeout(
    `${API_BASE_URL}${path}`,
    {
      ...rest,
      headers: finalHeaders,
    },
    timeoutMs
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed with HTTP ${res.status}`);
  }
  return data as T;
}

function buildFallbackUserProfile(
  session: OtpSessionContext,
  rawData: Record<string, unknown>,
  name?: string
): UserProfile {
  const nested =
    typeof rawData.data === 'object' && rawData.data !== null
      ? (rawData.data as Record<string, unknown>)
      : {};
  const userObj =
    (typeof rawData.user === 'object' && rawData.user !== null
      ? (rawData.user as Partial<UserProfile>)
      : undefined) ||
    (typeof nested.user === 'object' && nested.user !== null
      ? (nested.user as Partial<UserProfile>)
      : undefined);

  const resolvedName =
    name?.trim() ||
    userObj?.name ||
    (typeof nested.name === 'string' && nested.name.trim()) ||
    'swiggy Member';

  return {
    id: typeof userObj?.id === 'number' ? userObj.id : 1,
    mobile: userObj?.mobile || session.mobile,
    name: resolvedName,
    email: userObj?.email || (typeof nested.email === 'string' ? nested.email : ''),
    walletBalance: typeof userObj?.walletBalance === 'number' ? userObj.walletBalance : 250,
    hasPass: Boolean(userObj?.hasPass),
    passVisitsRemaining:
      typeof userObj?.passVisitsRemaining === 'number' ? userObj.passVisitsRemaining : 0,
    referralCode: userObj?.referralCode || `DOST${session.mobile.slice(-4)}`,
    selectedAppIcon: userObj?.selectedAppIcon || 'default',
    lastDeviceId: userObj?.lastDeviceId || session.deviceId,
    lastLat: typeof userObj?.lastLat === 'number' ? userObj.lastLat : session.lat,
    lastLng: typeof userObj?.lastLng === 'number' ? userObj.lastLng : session.lng,
    createdAt: userObj?.createdAt || new Date().toISOString(),
  };
}

async function parseJsonSafe(res: Response): Promise<{ data: Record<string, unknown>; rawText: string }> {
  const rawText = await res.text().catch(() => '');
  if (!rawText.trim()) return { data: {}, rawText: '' };
  try {
    const parsed = JSON.parse(rawText);
    return {
      data: typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {},
      rawText,
    };
  } catch {
    return { data: {}, rawText };
  }
}

export const ApiClient = {
  async loginSuperUser(
    mobile: string,
    name?: string
  ): Promise<
    OtpSessionContext & {
      token: string;
      statusMessage: string;
      user: UserProfile;
    }
  > {
    const mobile10 = mobile.replace(/\D/g, '').slice(-10);
    if (mobile10 !== SUPER_USER_MOBILE) {
      throw new Error('Superuser login is only enabled for the configured superuser number.');
    }

    const [deviceId, loc, existingSession] = await Promise.all([
      getOrCreateDeviceId(),
      getCurrentLocation(),
      loadV2AuthSession(),
    ]);

    const baseSession: OtpSessionContext = {
      mobile: mobile10,
      deviceId,
      lat: loc.lat,
      lng: loc.lng,
      tid: existingSession?.tid || generateSessionToken('tid'),
      sid: existingSession?.sid || generateSessionToken('sid'),
      token: existingSession?.token || '',
      xswiggyAuth: existingSession?.xswiggyAuth || '',
      xAwsWafToken: existingSession?.xAwsWafToken || '',
      statusMessage: 'done successfully',
    };

    try {
      const res = await fetchWithTimeout(
        `${API_BASE_URL}/api/auth/superuser-login`,
        {
          method: 'POST',
          headers: {
            ...buildswiggyHeaders({
              deviceId: baseSession.deviceId,
              lat: baseSession.lat,
              lng: baseSession.lng,
              sid: baseSession.sid,
              tid: baseSession.tid,
            }),
            Accept: 'application/json',
          },
          body: JSON.stringify({
            mobile: mobile10,
            name: name?.trim() || 'Super User',
            deviceId: baseSession.deviceId,
            sid: baseSession.sid,
            tid: baseSession.tid,
            lat: baseSession.lat,
            lng: baseSession.lng,
          }),
        },
        5500
      );

      const { data } = await parseJsonSafe(res);
      if (res.ok && typeof data.token === 'string' && data.token) {
        const syncedSession: OtpSessionContext = {
          ...baseSession,
          token: data.token,
          xswiggyAuth:
            typeof data['x-swiggy-auth'] === 'string' ? data['x-swiggy-auth'] : data.token,
          statusMessage: 'done successfully',
        };
        await saveV2AuthSession(syncedSession);
        const user = buildFallbackUserProfile(syncedSession, data, name?.trim() || 'Super User');
        return {
          ...syncedSession,
          token: data.token,
          statusMessage: 'done successfully',
          user,
        };
      }
    } catch {
      // Standalone APK fallback when local SQLite server is not running
    }

    const fallbackToken = `superuser_${mobile10}_${Date.now().toString(36)}`;
    const finalSession: OtpSessionContext = {
      ...baseSession,
      token: fallbackToken,
      xswiggyAuth: fallbackToken,
      statusMessage: 'done successfully',
    };
    await saveV2AuthSession(finalSession);

    const user: UserProfile = {
      id: 1,
      mobile: mobile10,
      name: name?.trim() || 'Super User',
      email: '',
      walletBalance: 500,
      hasPass: true,
      passVisitsRemaining: 10,
      referralCode: `SUPER${mobile10.slice(-4)}`,
      selectedAppIcon: 'default',
      lastDeviceId: finalSession.deviceId,
      lastLat: finalSession.lat,
      lastLng: finalSession.lng,
      createdAt: new Date().toISOString(),
    };

    return {
      ...finalSession,
      token: fallbackToken,
      statusMessage: 'done successfully',
      user,
    };
  },

  async sendOtp(mobile: string): Promise<
    OtpSessionContext & {
      ok: boolean;
      expiresInSeconds: number;
      message: string;
    }
  > {
    const mobile10 = mobile.replace(/\D/g, '').slice(-10);
    const [deviceId, loc, existingSession] = await Promise.all([
      getOrCreateDeviceId(),
      getCurrentLocation(),
      loadV2AuthSession(),
    ]);

    const initialSession: OtpSessionContext = {
      mobile: mobile10,
      deviceId,
      lat: loc.lat,
      lng: loc.lng,
      tid: existingSession?.tid || generateSessionToken('tid'),
      sid: existingSession?.sid || generateSessionToken('sid'),
      token: existingSession?.token || '',
      xswiggyAuth: existingSession?.xswiggyAuth || '',
      xAwsWafToken: existingSession?.xAwsWafToken || '',
    };

    const headers = buildswiggyHeaders({
      deviceId: initialSession.deviceId,
      lat: initialSession.lat,
      lng: initialSession.lng,
      sid: initialSession.sid,
      tid: initialSession.tid,
      token: initialSession.token,
      xswiggyAuth: initialSession.xswiggyAuth,
      xAwsWafToken: initialSession.xAwsWafToken,
    });

    const url = `${AUTH_API_BASE_URL}/api/v3/app/sms_otp?mobile=${encodeURIComponent(mobile10)}`;
    const res = await fetchWithTimeout(url, { method: 'GET', headers });
    const { data, rawText } = await parseJsonSafe(res);
    if (!res.ok) {
      const errMsg =
        (typeof data.statusMessage === 'string' && data.statusMessage) ||
        (typeof data.error === 'string' && data.error) ||
        (typeof data.message === 'string' && data.message) ||
        (rawText ? `HTTP ${res.status}: ${rawText.slice(0, 140)}` : `Failed to generate OTP (HTTP ${res.status})`);
      throw new Error(errMsg);
    }

    const capturedSession = extractAuthSessionVars(res, data, initialSession);
    await saveV2AuthSession(capturedSession);

    return {
      ok: true,
      ...capturedSession,
      expiresInSeconds: Number(data.expiresInSeconds || 300),
      message:
        capturedSession.statusMessage ||
        (typeof data.message === 'string' && data.message) ||
        `OTP sent to +91 ${mobile10}`,
    };
  },

  async verifyOtp(
    session: OtpSessionContext,
    otp: string,
    name?: string
  ): Promise<
    OtpSessionContext & {
      token: string;
      statusMessage: string;
      user: UserProfile;
    }
  > {
    const headers = buildswiggyHeaders({
      deviceId: session.deviceId,
      lat: session.lat,
      lng: session.lng,
      sid: session.sid,
      tid: session.tid,
      token: session.token,
      xswiggyAuth: session.xswiggyAuth,
      xAwsWafToken: session.xAwsWafToken,
    });

    const url = `${AUTH_API_BASE_URL}/api/v3/app/login/verify?otp_source=Sms-manual`;
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        otp: otp.trim(),
        cloningSignalsData: CLONING_SIGNALS_DATA,
      }),
    });

    const { data, rawText } = await parseJsonSafe(res);
    const nestedData =
      typeof data.data === 'object' && data.data !== null
        ? (data.data as Record<string, unknown>)
        : undefined;
    const statusMessage = String(
      data.statusMessage ?? nestedData?.statusMessage ?? ''
    ).trim();

    if (!res.ok) {
      const errMsg =
        statusMessage ||
        (typeof data.error === 'string' && data.error) ||
        (typeof data.message === 'string' && data.message) ||
        (rawText ? `HTTP ${res.status}: ${rawText.slice(0, 140)}` : `OTP verification failed (HTTP ${res.status})`);
      throw new Error(errMsg);
    }

    if (statusMessage.toLowerCase() !== 'done successfully') {
      throw new Error(
        statusMessage ||
        (typeof data.error === 'string' && data.error) ||
        (typeof data.message === 'string' && data.message) ||
        'Login verification failed (expected statusMessage: "done successfully").'
      );
    }

    const verifiedSession = extractAuthSessionVars(res, data, session);
    const resolvedToken =
      verifiedSession.token ||
      verifiedSession.xswiggyAuth ||
      verifiedSession.sid ||
      `v2_${verifiedSession.mobile}_${Date.now()}`;

    const finalSession: OtpSessionContext = {
      ...verifiedSession,
      token: resolvedToken,
      statusMessage,
    };
    await saveV2AuthSession(finalSession);

    const user = buildFallbackUserProfile(finalSession, data, name);
    return {
      ...finalSession,
      token: resolvedToken,
      statusMessage,
      user,
    };
  },

  logout(token: string) {
    return apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST', token });
  },

  getMe(token: string) {
    return apiRequest<{ user: UserProfile }>('/api/me', { token });
  },

  updateMe(
    token: string,
    patch: { name?: string; email?: string; selectedAppIcon?: DynamicIconKey }
  ) {
    return apiRequest<{ user: UserProfile }>('/api/me', {
      method: 'PATCH',
      token,
      body: JSON.stringify(patch),
    });
  },

  getCatalog() {
    return apiRequest<{ services: ServiceItem[]; addons: AddonItem[] }>('/api/services');
  },

  async recommendAddress(lat: number, lng: number): Promise<RecommendedAddress> {
    const parsePayload = (
      raw: Record<string, unknown>,
      source: RecommendedAddress['source']
    ): RecommendedAddress | null => {
      const results = Array.isArray(raw.results) ? raw.results : [];
      const firstResult =
        results[0] && typeof results[0] === 'object'
          ? (results[0] as Record<string, unknown>)
          : undefined;
      const nestedData =
        raw.data && typeof raw.data === 'object'
          ? (raw.data as Record<string, unknown>)
          : undefined;
      const addrObj =
        nestedData ||
        firstResult ||
        (raw.address && typeof raw.address === 'object'
          ? (raw.address as Record<string, unknown>)
          : raw);

      const formatted = String(
        addrObj.formatted_address ||
          addrObj.formattedAddress ||
          addrObj.display_name ||
          addrObj.line1 ||
          ''
      ).trim();
      const line1 = String(
        addrObj.line1 || addrObj.street || addrObj.road || addrObj.name || formatted.split(',')[0] || ''
      ).trim();
      const area = String(
        addrObj.area ||
          addrObj.locality ||
          addrObj.sublocality ||
          addrObj.neighbourhood ||
          formatted.split(',')[1] ||
          ''
      ).trim();
      const city = String(addrObj.city || addrObj.state_district || 'New Delhi').trim();
      const pincode = String(addrObj.pincode || addrObj.postal_code || addrObj.zip || '110017').trim();

      if (!formatted && !line1 && !area) return null;
      return {
        formattedAddress: formatted || `${line1}, ${area}, ${city}`,
        line1: line1 || `Near ${area || 'Main Road'}`,
        area: area || city,
        city,
        pincode,
        lat,
        lng,
        source,
      };
    };

    try {
      const [deviceId, session] = await Promise.all([
        getOrCreateDeviceId(),
        loadV2AuthSession(),
      ]);
      const headers = buildswiggyHeaders({
        deviceId,
        lat,
        lng,
        sid: session?.sid,
        tid: session?.tid,
        token: session?.token,
        xswiggyAuth: session?.xswiggyAuth,
        xAwsWafToken: session?.xAwsWafToken,
      });
      const res = await fetchWithTimeout(
        `${MAPS_API_BASE_URL}/address/recommend?latlng=${encodeURIComponent(`${lat},${lng}`)}`,
        { method: 'GET', headers },
        3500
      );
      if (res.ok) {
        const { data } = await parseJsonSafe(res);
        const parsed = parsePayload(data, 'maps-api');
        if (parsed) return parsed;
      }
    } catch {
      // Fallback to local backend recommend endpoint
    }

    try {
      const res = await fetchWithTimeout(
        `${API_BASE_URL}/address/recommend?latlng=${encodeURIComponent(`${lat},${lng}`)}`,
        { method: 'GET', headers: { Accept: 'application/json' } },
        5500
      );
      if (res.ok) {
        const { data } = await parseJsonSafe(res);
        const parsed = parsePayload(data, 'local-api');
        if (parsed) return parsed;
      }
    } catch {
      // Fallback to direct Nominatim reverse geocode
    }

    try {
      const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        String(lat)
      )}&lon=${encodeURIComponent(String(lng))}&addressdetails=1`;
      const res = await fetchWithTimeout(
        nomUrl,
        {
          method: 'GET',
          headers: { Accept: 'application/json', 'User-Agent': 'DoorbellDost/2.0' },
        },
        4500
      );
      if (res.ok) {
        const { data } = await parseJsonSafe(res);
        const addr =
          data.address && typeof data.address === 'object'
            ? (data.address as Record<string, unknown>)
            : {};
        const road = String(addr.road || addr.residential || addr.building || '').trim();
        const area = String(
          addr.suburb || addr.neighbourhood || addr.quarter || addr.city_district || ''
        ).trim();
        const city = String(addr.city || addr.town || addr.state_district || 'New Delhi').trim();
        const pincode = String(addr.postcode || '110017').trim();
        const formatted = String(data.display_name || '').trim();
        if (formatted || road || area) {
          return {
            formattedAddress: formatted || `${road}, ${area}, ${city}`,
            line1: road || area || `Near (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
            area: area || city,
            city,
            pincode,
            lat,
            lng,
            source: 'local-api',
          };
        }
      }
    } catch {
      // Standalone GPS fallback
    }

    return {
      formattedAddress: `GPS Pin (${lat.toFixed(5)}, ${lng.toFixed(5)}), New Delhi`,
      line1: `Near (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
      area: 'Detected Current Locality',
      city: 'New Delhi',
      pincode: '110017',
      lat,
      lng,
      source: 'gps-fallback',
    };
  },

  getAddresses(token: string) {
    return apiRequest<{ addresses: AddressItem[] }>('/api/addresses', { token });
  },

  createAddress(
    token: string,
    payload: {
      label: string;
      line1: string;
      area: string;
      city: string;
      pincode: string;
      lat?: number;
      lng?: number;
    }
  ) {
    return apiRequest<{ address: AddressItem }>('/api/addresses', {
      method: 'POST',
      token,
      body: JSON.stringify(payload),
    });
  },

  setDefaultAddress(token: string, addressId: string) {
    return apiRequest<{ ok: boolean }>(`/api/addresses/${addressId}/default`, {
      method: 'PATCH',
      token,
    });
  },

  deleteAddress(token: string, addressId: string) {
    return apiRequest<{ ok: boolean }>(`/api/addresses/${addressId}`, {
      method: 'DELETE',
      token,
    });
  },

  getWallet(token: string) {
    return apiRequest<{ balance: number; transactions: WalletTransaction[] }>('/api/wallet', {
      token,
    });
  },

  topupWallet(token: string, amount: number) {
    return apiRequest<{ balance: number }>('/api/wallet/topup', {
      method: 'POST',
      token,
      body: JSON.stringify({ amount }),
    });
  },

  activatePass(token: string) {
    return apiRequest<{ user: UserProfile }>('/api/pass/activate', {
      method: 'POST',
      token,
    });
  },

  getQuests(token: string) {
    return apiRequest<{ quests: QuestItem[] }>('/api/quests', { token });
  },

  claimQuest(token: string, questId: string) {
    return apiRequest<{ user: UserProfile }>(`/api/quests/${questId}/claim`, {
      method: 'POST',
      token,
    });
  },

  getBookings(token: string) {
    return apiRequest<{ bookings: BookingRecord[] }>('/api/bookings', { token });
  },

  createBooking(
    token: string,
    payload: {
      items: CartItem[];
      address: AddressItem;
      paymentMethod: string;
      useWallet: boolean;
    }
  ) {
    return apiRequest<{ booking: BookingRecord; user: UserProfile }>('/api/bookings', {
      method: 'POST',
      token,
      body: JSON.stringify(payload),
    });
  },

  getLiveBooking(token: string, bookingId: string) {
    return apiRequest<{ booking: BookingRecord }>(`/api/bookings/${bookingId}/live`, { token });
  },

  startBookingSession(token: string, bookingId: string, otp: string) {
    return apiRequest<{ booking: BookingRecord }>(`/api/bookings/${bookingId}/start`, {
      method: 'POST',
      token,
      body: JSON.stringify({ otp }),
    });
  },

  completeBookingSession(token: string, bookingId: string) {
    return apiRequest<{ booking: BookingRecord }>(`/api/bookings/${bookingId}/complete`, {
      method: 'POST',
      token,
    });
  },

  cancelBooking(token: string, bookingId: string) {
    return apiRequest<{ booking: BookingRecord }>(`/api/bookings/${bookingId}/cancel`, {
      method: 'POST',
      token,
    });
  },

  rateBooking(token: string, bookingId: string, rating: number, feedback: string) {
    return apiRequest<{ booking: BookingRecord }>(`/api/bookings/${bookingId}/rate`, {
      method: 'POST',
      token,
      body: JSON.stringify({ rating, feedback }),
    });
  },

  getNotifications(token: string) {
    return apiRequest<{ notifications: AppNotification[] }>('/api/notifications', {
      token,
      timeoutMs: 6000,
    });
  },

  markNotificationRead(token: string, notificationId: string) {
    return apiRequest<{ ok: boolean }>(`/api/notifications/${notificationId}/read`, {
      method: 'POST',
      token,
      timeoutMs: 5000,
    });
  },

  getSuperuserOrders(token: string) {
    return apiRequest<{ orders: BookingRecord[] }>('/api/superuser/orders', {
      token,
      timeoutMs: 6000,
    });
  },

  assignSuperuserHelper(
    token: string,
    bookingId: string,
    payload: { helperName: string; helperPhone: string; helperVehicle: string }
  ) {
    return apiRequest<{ booking: BookingRecord }>(
      `/api/superuser/orders/${bookingId}/assign-helper`,
      {
        method: 'POST',
        token,
        body: JSON.stringify(payload),
        timeoutMs: 6000,
      }
    );
  },
};
