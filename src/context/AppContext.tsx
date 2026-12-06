import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { SUPER_USER_MOBILE } from '../config/apiConfig';
import {
  ADDONS,
  AVAILABLE_COUPONS,
  INITIAL_BOOKINGS,
  INITIAL_QUESTS,
  SAVED_ADDRESSES,
  SERVICES,
} from '../data/mockData';
import { DoorbellDostNative } from '../native/DoorbellDostModules';
import { ApiClient } from '../services/apiClient';
import { clearV2AuthSession, getCurrentLocation } from '../services/deviceSession';
import {
  AddonItem,
  AddressItem,
  AppNotification,
  BookingMode,
  BookingRecord,
  CartItem,
  CouponItem,
  DynamicIconKey,
  QuestItem,
  RecommendedAddress,
  ServiceItem,
  UserProfile,
  WalletTransaction,
} from '../types/app';

const TOKEN_STORAGE_KEY = '@swiggy_auth_token';
const USER_STORAGE_KEY = '@swiggy_user_profile';
const LOCAL_STATE_STORAGE_KEY = '@doorbelldost_local_state_v2';

interface PersistedLocalState {
  addresses?: AddressItem[];
  selectedAddressId?: string | null;
  bookings?: BookingRecord[];
  quests?: QuestItem[];
  walletTransactions?: WalletTransaction[];
}

interface AppContextValue {
  bootstrapping: boolean;
  authToken: string | null;
  user: UserProfile | null;
  isAuthenticated: boolean;
  isSuperUser: boolean;
  completeAuthSession: (token: string, profile: UserProfile) => Promise<void>;
  updateProfile: (patch: { name?: string; email?: string }) => Promise<void>;
  logout: () => Promise<void>;

  services: ServiceItem[];
  addons: AddonItem[];

  addresses: AddressItem[];
  selectedAddress: AddressItem | null;
  selectAddress: (address: AddressItem) => Promise<void>;
  fetchRecommendedAddress: () => Promise<RecommendedAddress>;
  addAddress: (payload: {
    label: string;
    line1: string;
    area: string;
    city: string;
    pincode: string;
    lat?: number;
    lng?: number;
  }) => Promise<void>;
  deleteAddress: (addressId: string) => Promise<void>;

  notifications: AppNotification[];
  activeBannerNotification: AppNotification | null;
  dismissBannerNotification: (id?: string) => void;
  superuserOrders: BookingRecord[];
  refreshSuperuserOrders: () => Promise<void>;
  assignHelperToOrder: (
    bookingId: string,
    helper: { helperName: string; helperPhone: string; helperVehicle: string }
  ) => Promise<void>;

  cart: CartItem[];
  addToCart: (params: {
    service: ServiceItem;
    mode: BookingMode;
    durationMinutes: number;
    scheduledSlot?: string;
    recurringDays?: string[];
    addons: AddonItem[];
  }) => void;
  updateServiceMinutes: (service: ServiceItem, deltaMinutes: number) => void;
  updateCartItemDuration: (cartItemId: string, deltaMinutes: number) => void;
  removeFromCart: (cartItemId: string) => void;
  clearCart: () => void;

  appliedCoupon: CouponItem | null;
  applyCouponCode: (code: string, subtotal: number) => { ok: boolean; message: string };
  removeCoupon: () => void;
  selectedScheduleSlot: string | null;
  setSelectedScheduleSlot: (slot: string | null) => void;

  walletBalance: number;
  walletTransactions: WalletTransaction[];
  useWalletInCheckout: boolean;
  setUseWalletInCheckout: (v: boolean) => void;
  topupWallet: (amount: number) => Promise<{ added: number; bonus: number }>;

  hasPass: boolean;
  passVisitsRemaining: number;
  activatePass: () => Promise<void>;

  bookings: BookingRecord[];
  activeBooking: BookingRecord | null;
  placeBooking: (paymentMethod: string) => Promise<BookingRecord | null>;
  refreshLiveBooking: (bookingId: string) => Promise<void>;
  startBookingSession: (bookingId: string, otp: string) => Promise<void>;
  completeBookingSession: (bookingId: string) => Promise<void>;
  cancelBooking: (bookingId: string) => Promise<void>;
  submitBookingRating: (bookingId: string, rating: number, feedback: string) => Promise<void>;

  quests: QuestItem[];
  claimQuestReward: (questId: string) => Promise<void>;

  selectedAppIcon: DynamicIconKey;
  changeAppIcon: (icon: DynamicIconKey) => Promise<{ appliedNatively: boolean }>;
  refreshAllData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

function computeCartItemPrice(
  service: ServiceItem,
  mode: BookingMode,
  durationMinutes: number,
  addons: AddonItem[]
): number {
  const durationMultiplier = durationMinutes / 60;
  const modeDiscount = mode === 'recurring' ? 0.85 : 1;
  const addonsTotal = addons.reduce((sum, a) => sum + a.price, 0);
  return Math.round(service.basePrice * durationMultiplier * modeDiscount + addonsTotal);
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [bootstrapping, setBootstrapping] = useState(true);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);

  const [services, setServices] = useState<ServiceItem[]>(SERVICES);
  const [addons, setAddons] = useState<AddonItem[]>(ADDONS);

  const [addresses, setAddresses] = useState<AddressItem[]>([]);
  const [selectedAddress, setSelectedAddress] = useState<AddressItem | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [appliedCoupon, setAppliedCoupon] = useState<CouponItem | null>(null);
  const [selectedScheduleSlot, setSelectedScheduleSlot] = useState<string | null>(null);

  const [walletTransactions, setWalletTransactions] = useState<WalletTransaction[]>([]);
  const [useWalletInCheckout, setUseWalletInCheckout] = useState(false);

  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [quests, setQuests] = useState<QuestItem[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [activeBannerNotification, setActiveBannerNotification] = useState<AppNotification | null>(null);
  const [superuserOrders, setSuperuserOrders] = useState<BookingRecord[]>([]);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());

  const persistLocalState = useCallback(
    async (patch: Partial<PersistedLocalState> & { user?: UserProfile | null }) => {
      try {
        if (patch.user !== undefined && patch.user !== null) {
          await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(patch.user));
        }
        const existingRaw = await AsyncStorage.getItem(LOCAL_STATE_STORAGE_KEY);
        const existing: PersistedLocalState = existingRaw ? JSON.parse(existingRaw) : {};
        const next: PersistedLocalState = {
          ...existing,
          ...(patch.addresses !== undefined ? { addresses: patch.addresses } : {}),
          ...(patch.selectedAddressId !== undefined
            ? { selectedAddressId: patch.selectedAddressId }
            : {}),
          ...(patch.bookings !== undefined ? { bookings: patch.bookings } : {}),
          ...(patch.quests !== undefined ? { quests: patch.quests } : {}),
          ...(patch.walletTransactions !== undefined
            ? { walletTransactions: patch.walletTransactions }
            : {}),
        };
        await AsyncStorage.setItem(LOCAL_STATE_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }
    },
    []
  );

  const hydrateLocalDefaults = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(LOCAL_STATE_STORAGE_KEY);
      const saved: PersistedLocalState = raw ? JSON.parse(raw) : {};
      const nextAddresses =
        saved.addresses && saved.addresses.length > 0 ? saved.addresses : SAVED_ADDRESSES;
      const nextSelected =
        nextAddresses.find((a) => a.id === saved.selectedAddressId) || nextAddresses[0] || null;
      const nextBookings =
        saved.bookings && saved.bookings.length > 0 ? saved.bookings : INITIAL_BOOKINGS;
      const nextQuests = saved.quests && saved.quests.length > 0 ? saved.quests : INITIAL_QUESTS;
      const nextTxns = saved.walletTransactions ?? [];

      setAddresses(nextAddresses);
      setSelectedAddress(nextSelected);
      setBookings(nextBookings);
      setQuests(nextQuests);
      setWalletTransactions(nextTxns);
    } catch {
      setAddresses(SAVED_ADDRESSES);
      setSelectedAddress(SAVED_ADDRESSES[0]);
      setBookings(INITIAL_BOOKINGS);
      setQuests(INITIAL_QUESTS);
    }
  }, []);

  const hydrateUserSession = useCallback(async (token: string) => {
    const [meRes, catalogRes, addrRes, walletRes, questRes, bookingRes] = await Promise.all([
      ApiClient.getMe(token),
      ApiClient.getCatalog().catch(() => null),
      ApiClient.getAddresses(token),
      ApiClient.getWallet(token),
      ApiClient.getQuests(token),
      ApiClient.getBookings(token),
    ]);

    setUser(meRes.user);
    if (catalogRes) {
      setServices(catalogRes.services);
      setAddons(catalogRes.addons);
    }
    const nextAddrs = addrRes.addresses.length > 0 ? addrRes.addresses : SAVED_ADDRESSES;
    const nextDefault = nextAddrs.find((a) => a.isDefault) || nextAddrs[0] || null;
    setAddresses(nextAddrs);
    setSelectedAddress(nextDefault);
    setWalletTransactions(walletRes.transactions);
    setQuests(questRes.quests);
    setBookings(bookingRes.bookings);
  }, []);

  // Load persisted session from AsyncStorage + SQLite backend on app open
  useEffect(() => {
    let mounted = true;

    ApiClient.getCatalog()
      .then((catalogRes) => {
        if (mounted && catalogRes) {
          setServices(catalogRes.services);
          setAddons(catalogRes.addons);
        }
      })
      .catch(() => null);

    (async () => {
      try {
        const [storedToken, storedUserRaw] = await Promise.all([
          AsyncStorage.getItem(TOKEN_STORAGE_KEY),
          AsyncStorage.getItem(USER_STORAGE_KEY),
        ]);
        if (storedToken && mounted) {
          try {
            await hydrateUserSession(storedToken);
            if (mounted) setAuthToken(storedToken);
          } catch {
            if (storedUserRaw && mounted) {
              try {
                const parsedUser = JSON.parse(storedUserRaw) as UserProfile;
                setUser(parsedUser);
                setAuthToken(storedToken);
                await hydrateLocalDefaults();
              } catch {
                await AsyncStorage.multiRemove([TOKEN_STORAGE_KEY, USER_STORAGE_KEY]);
                await clearV2AuthSession();
              }
            } else {
              await AsyncStorage.multiRemove([TOKEN_STORAGE_KEY, USER_STORAGE_KEY]);
              await clearV2AuthSession();
            }
          }
        }
      } finally {
        if (mounted) setBootstrapping(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [hydrateLocalDefaults, hydrateUserSession]);

  const activeBooking = useMemo(
    () => bookings.find((b) => b.status === 'live' || b.status === 'upcoming') ?? null,
    [bookings]
  );

  // Real-time backend polling with clean local simulation fallback for standalone APK
  useEffect(() => {
    if (!authToken || !activeBooking) return;
    const timer = setInterval(async () => {
      try {
        const res = await ApiClient.getLiveBooking(authToken, activeBooking.id);
        setBookings((prev) => prev.map((b) => (b.id === res.booking.id ? res.booking : b)));
      } catch {
        setBookings((prev) =>
          prev.map((b) => {
            if (b.id !== activeBooking.id || !b.telemetry) return b;
            const t = b.telemetry;
            if (t.tripState === 'assigning') {
              return {
                ...b,
                telemetry: {
                  ...t,
                  tripState: 'en_route',
                  progressPct: 25,
                  updatedAt: new Date().toISOString(),
                },
              };
            }
            if (t.tripState === 'en_route') {
              const nextEta = Math.max(0, t.etaSeconds - 30);
              const nextDist = Math.max(50, t.remainingDistanceMeters - 200);
              const nextPct = Math.min(100, t.progressPct + 15);
              return {
                ...b,
                telemetry: {
                  ...t,
                  tripState: nextEta === 0 || nextDist <= 80 ? 'arrived' : 'en_route',
                  etaSeconds: nextEta,
                  remainingDistanceMeters: nextDist,
                  progressPct: nextEta === 0 ? 100 : nextPct,
                  updatedAt: new Date().toISOString(),
                },
              };
            }
            return b;
          })
        );
      }
    }, 3500);
    return () => clearInterval(timer);
  }, [authToken, activeBooking?.id]);

  const refreshAllData = async () => {
    if (!authToken) return;
    await hydrateUserSession(authToken).catch(() => hydrateLocalDefaults());
  };

  const completeAuthSession = async (token: string, profile: UserProfile) => {
    await AsyncStorage.setItem(TOKEN_STORAGE_KEY, token);
    await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(profile));
    setAuthToken(token);
    setUser(profile);
    try {
      await hydrateUserSession(token);
    } catch {
      await hydrateLocalDefaults();
    }
  };

  const updateProfile = async (patch: { name?: string; email?: string }) => {
    if (!authToken || !user) return;
    try {
      const res = await ApiClient.updateMe(authToken, patch);
      setUser(res.user);
      await persistLocalState({ user: res.user });
    } catch {
      const updated: UserProfile = {
        ...user,
        name: patch.name !== undefined ? patch.name.trim() || user.name : user.name,
        email: patch.email !== undefined ? patch.email.trim() : user.email,
      };
      setUser(updated);
      await persistLocalState({ user: updated });
    }
  };

  const logout = async () => {
    const tokenSnapshot = authToken;
    // Clear auth immediately so Sign Out button is instant even when backend is offline
    setAuthToken(null);
    setUser(null);
    setAddresses([]);
    setSelectedAddress(null);
    setBookings([]);
    setQuests([]);
    setWalletTransactions([]);
    setCart([]);
    setAppliedCoupon(null);
    setSelectedScheduleSlot(null);

    await AsyncStorage.multiRemove([TOKEN_STORAGE_KEY, USER_STORAGE_KEY]);
    await clearV2AuthSession();
    if (tokenSnapshot) {
      ApiClient.logout(tokenSnapshot).catch(() => { });
    }
  };

  const selectAddress = async (address: AddressItem) => {
    setSelectedAddress(address);
    await persistLocalState({ selectedAddressId: address.id });
    if (authToken) {
      ApiClient.setDefaultAddress(authToken, address.id).catch(() => { });
    }
  };

  const addAddress = async (payload: {
    label: string;
    line1: string;
    area: string;
    city: string;
    pincode: string;
    lat?: number;
    lng?: number;
  }) => {
    if (!authToken) return;
    const addrLat = payload.lat ?? user?.lastLat ?? 28.5245;
    const addrLng = payload.lng ?? user?.lastLng ?? 77.2066;
    try {
      const res = await ApiClient.createAddress(authToken, {
        ...payload,
        lat: addrLat,
        lng: addrLng,
      });
      const next = [res.address, ...addresses.map((a) => ({ ...a, isDefault: false }))];
      setAddresses(next);
      setSelectedAddress(res.address);
      await persistLocalState({ addresses: next, selectedAddressId: res.address.id });
    } catch {
      const created: AddressItem = {
        id: `addr_${Date.now()}`,
        label: payload.label.trim() || 'Home',
        line1: payload.line1.trim(),
        area: payload.area.trim(),
        city: payload.city.trim() || 'New Delhi',
        pincode: payload.pincode.trim() || '110017',
        contactPhone: user?.mobile ? `+91 ${user.mobile}` : '+91 98765 43210',
        lat: addrLat,
        lng: addrLng,
        isDefault: true,
      };
      const next = [created, ...addresses.map((a) => ({ ...a, isDefault: false }))];
      setAddresses(next);
      setSelectedAddress(created);
      await persistLocalState({ addresses: next, selectedAddressId: created.id });
    }
  };

  const fetchRecommendedAddress = useCallback(async (): Promise<RecommendedAddress> => {
    const gps = await getCurrentLocation().catch(() => null);
    const lat = gps?.lat ?? user?.lastLat ?? 28.5245;
    const lng = gps?.lng ?? user?.lastLng ?? 77.2066;
    return ApiClient.recommendAddress(lat, lng);
  }, [user?.lastLat, user?.lastLng]);

  const dismissBannerNotification = useCallback(
    (id?: string) => {
      const targetId = id ?? activeBannerNotification?.id;
      setActiveBannerNotification(null);
      if (targetId) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === targetId ? { ...n, read: true } : n))
        );
        if (authToken) {
          ApiClient.markNotificationRead(authToken, targetId).catch(() => {});
        }
      }
    },
    [activeBannerNotification?.id, authToken]
  );

  const pushLocalNotification = useCallback((notif: AppNotification) => {
    seenNotifIdsRef.current.add(notif.id);
    setNotifications((prev) => [notif, ...prev]);
    setActiveBannerNotification(notif);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, []);

  const refreshSuperuserOrders = useCallback(async () => {
    if (!authToken || user?.mobile !== SUPER_USER_MOBILE) return;
    try {
      const res = await ApiClient.getSuperuserOrders(authToken);
      setSuperuserOrders(res.orders);
    } catch {
      setSuperuserOrders((prev) => (prev.length > 0 ? prev : bookings));
    }
  }, [authToken, bookings, user?.mobile]);

  const assignHelperToOrder = useCallback(
    async (
      bookingId: string,
      helper: { helperName: string; helperPhone: string; helperVehicle: string }
    ) => {
      if (!authToken) return;
      try {
        const res = await ApiClient.assignSuperuserHelper(authToken, bookingId, helper);
        setSuperuserOrders((prev) => prev.map((b) => (b.id === bookingId ? res.booking : b)));
        setBookings((prev) => prev.map((b) => (b.id === bookingId ? res.booking : b)));
      } catch {
        const ts = new Date().toISOString();
        const updateFn = (list: BookingRecord[]) =>
          list.map((b) =>
            b.id === bookingId
              ? {
                  ...b,
                  status: 'live' as const,
                  helperAssigned: true,
                  partnerName: helper.helperName,
                  partnerPhone: helper.helperPhone,
                  partnerVehicle: helper.helperVehicle,
                  telemetry: {
                    ...(b.telemetry || {
                      bookingId,
                      etaSeconds: 600,
                      remainingDistanceMeters: 850,
                      progressPct: 35,
                    }),
                    tripState: 'en_route' as const,
                    etaSeconds: 600,
                    remainingDistanceMeters: 850,
                    progressPct: 35,
                    updatedAt: ts,
                  },
                }
              : b
          );
        setSuperuserOrders((prev) => updateFn(prev));
        setBookings((prev) => {
          const updated = updateFn(prev);
          persistLocalState({ bookings: updated });
          return updated;
        });
      }

      pushLocalNotification({
        id: `local_assign_${Date.now()}`,
        targetMobile: user?.mobile || SUPER_USER_MOBILE,
        bookingId,
        type: 'helper_assigned',
        title: `Helper Assigned for #${bookingId}`,
        message: `You have assigned new helper (${helper.helperName}) will get back soon.`,
        read: false,
        createdAt: new Date().toISOString(),
      });
    },
    [authToken, persistLocalState, pushLocalNotification, user?.mobile]
  );

  // Real-time notifications polling (receives Superuser order alerts & User helper assignment alerts)
  useEffect(() => {
    if (!authToken || !user) return;
    let mounted = true;
    const poll = async () => {
      try {
        const res = await ApiClient.getNotifications(authToken);
        if (!mounted) return;
        setNotifications(res.notifications);
        const newestUnread = res.notifications.find(
          (n) => !n.read && !seenNotifIdsRef.current.has(n.id)
        );
        if (newestUnread) {
          seenNotifIdsRef.current.add(newestUnread.id);
          setActiveBannerNotification(newestUnread);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        }
        if (user.mobile === SUPER_USER_MOBILE) {
          ApiClient.getSuperuserOrders(authToken)
            .then((ordRes) => {
              if (mounted) setSuperuserOrders(ordRes.orders);
            })
            .catch(() => {});
        }
      } catch {
        // Offline / standalone mode: no backend poll error
      }
    };
    poll();
    const timer = setInterval(poll, 3000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [authToken, user]);

  const deleteAddress = async (addressId: string) => {
    if (!authToken) return;
    ApiClient.deleteAddress(authToken, addressId).catch(() => { });
    const next = addresses.filter((a) => a.id !== addressId);
    const nextSelected = selectedAddress?.id === addressId ? next[0] || null : selectedAddress;
    setAddresses(next);
    setSelectedAddress(nextSelected);
    await persistLocalState({ addresses: next, selectedAddressId: nextSelected?.id ?? null });
  };

  const addToCart: AppContextValue['addToCart'] = ({
    service,
    mode,
    durationMinutes,
    scheduledSlot,
    recurringDays,
    addons: pickedAddons,
  }) => {
    const unitPrice = computeCartItemPrice(service, mode, durationMinutes, pickedAddons);
    const item: CartItem = {
      id: `cart_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      service,
      mode,
      durationMinutes,
      scheduledSlot,
      recurringDays,
      addons: pickedAddons,
      unitPrice,
    };
    setCart((prev) => [...prev, item]);
  };

  const updateServiceMinutes = (service: ServiceItem, deltaMinutes: number) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.service.id === service.id);
      if (idx === -1) {
        if (deltaMinutes <= 0) return prev;
        const mins = Math.max(30, deltaMinutes);
        return [
          ...prev,
          {
            id: `cart_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            service,
            mode: 'instant',
            durationMinutes: mins,
            addons: [],
            unitPrice: computeCartItemPrice(service, 'instant', mins, []),
          },
        ];
      }
      const existing = prev[idx];
      const nextMins = existing.durationMinutes + deltaMinutes;
      if (nextMins < 30) {
        return prev.filter((_, i) => i !== idx);
      }
      const updatedItem: CartItem = {
        ...existing,
        durationMinutes: nextMins,
        unitPrice: computeCartItemPrice(service, existing.mode, nextMins, existing.addons),
      };
      return prev.map((c, i) => (i === idx ? updatedItem : c));
    });
  };

  const updateCartItemDuration = (cartItemId: string, deltaMinutes: number) => {
    setCart((prev) => {
      const target = prev.find((c) => c.id === cartItemId);
      if (!target) return prev;
      const nextMins = target.durationMinutes + deltaMinutes;
      if (nextMins < 30) {
        return prev.filter((c) => c.id !== cartItemId);
      }
      return prev.map((c) =>
        c.id === cartItemId
          ? {
            ...c,
            durationMinutes: nextMins,
            unitPrice: computeCartItemPrice(c.service, c.mode, nextMins, c.addons),
          }
          : c
      );
    });
  };

  const removeFromCart = (cartItemId: string) => {
    setCart((prev) => prev.filter((c) => c.id !== cartItemId));
  };

  const clearCart = () => {
    setCart([]);
    setAppliedCoupon(null);
  };

  const applyCouponCode = (code: string, subtotal: number): { ok: boolean; message: string } => {
    const clean = code.trim().toUpperCase();
    const found = AVAILABLE_COUPONS.find((c) => c.code === clean);
    if (!found) {
      return { ok: false, message: 'Invalid coupon code. Try DOST50 or GREEN20.' };
    }
    if (subtotal < found.minOrder) {
      return { ok: false, message: `Add ₹${found.minOrder - subtotal} more to apply ${found.code}.` };
    }
    setAppliedCoupon(found);
    return { ok: true, message: `${found.code} applied!` };
  };

  const removeCoupon = () => setAppliedCoupon(null);

  const topupWallet = async (amount: number): Promise<{ added: number; bonus: number }> => {
    if (!authToken || !user) return { added: 0, bonus: 0 };
    const cleanAmt = Math.max(1, Math.round(amount));
    const bonus = cleanAmt >= 250 ? Math.round(cleanAmt * 0.05 * 100) / 100 : 0;
    const totalAdded = cleanAmt + bonus;

    try {
      await ApiClient.topupWallet(authToken, cleanAmt);
      await hydrateUserSession(authToken);
      return { added: cleanAmt, bonus: 0 };
    } catch {
      const nextUser: UserProfile = {
        ...user,
        walletBalance: Math.round((user.walletBalance + totalAdded) * 100) / 100,
      };
      const newTxn: WalletTransaction = {
        id: Date.now(),
        type: 'credit',
        amount: totalAdded,
        description:
          bonus > 0
            ? `Wallet Top-up ₹${cleanAmt} + ₹${bonus} (5% Extra)`
            : `Wallet Top-up ₹${cleanAmt}`,
        createdAt: new Date().toISOString(),
      };
      const nextTxns = [newTxn, ...walletTransactions];
      setUser(nextUser);
      setWalletTransactions(nextTxns);
      await persistLocalState({ user: nextUser, walletTransactions: nextTxns });
      return { added: totalAdded, bonus };
    }
  };

  const activatePass = async () => {
    if (!authToken || !user) return;
    try {
      const res = await ApiClient.activatePass(authToken);
      setUser(res.user);
      const walletRes = await ApiClient.getWallet(authToken);
      setWalletTransactions(walletRes.transactions);
    } catch {
      const nextUser: UserProfile = {
        ...user,
        hasPass: true,
        passVisitsRemaining: 8,
      };
      const newTxn: WalletTransaction = {
        id: Date.now(),
        type: 'info',
        amount: 199,
        description: 'DoorbellDost Pass Activated (8 priority visits)',
        createdAt: new Date().toISOString(),
      };
      const nextTxns = [newTxn, ...walletTransactions];
      setUser(nextUser);
      setWalletTransactions(nextTxns);
      await persistLocalState({ user: nextUser, walletTransactions: nextTxns });
    }
  };

  const placeBooking = async (paymentMethod: string): Promise<BookingRecord | null> => {
    if (!authToken || !user || cart.length === 0) return null;
    const bookingAddress = selectedAddress ?? addresses[0] ?? SAVED_ADDRESSES[0];

    try {
      const res = await ApiClient.createBooking(authToken, {
        items: cart,
        address: bookingAddress,
        paymentMethod,
        useWallet: useWalletInCheckout,
      });
      setCart([]);
      setAppliedCoupon(null);
      setUser(res.user);
      const nextBookings = [res.booking, ...bookings];
      setBookings(nextBookings);
      await hydrateUserSession(authToken).catch(() => { });
      return res.booking;
    } catch {
      const subtotal = cart.reduce((sum, item) => sum + item.unitPrice, 0);
      const passDiscount =
        user.hasPass && user.passVisitsRemaining > 0 ? Math.round(subtotal * 0.2) : 0;
      let couponDiscount = 0;
      if (appliedCoupon && subtotal >= appliedCoupon.minOrder) {
        couponDiscount = appliedCoupon.flatDiscount
          ? appliedCoupon.flatDiscount
          : Math.round((subtotal * (appliedCoupon.discountPct || 0)) / 100);
      }
      const discountAmount = Math.min(subtotal, passDiscount + couponDiscount);
      const serviceFee = 5;
      const gst = Math.round((subtotal - discountAmount + serviceFee) * 0.05 * 100) / 100;
      const grossPayable = Math.max(0, subtotal - discountAmount + serviceFee + gst);
      const walletUsed = useWalletInCheckout ? Math.min(user.walletBalance, grossPayable) : 0;
      const totalAmount = Math.round((grossPayable - walletUsed) * 100) / 100;

      const bookingId = `DD-${Math.floor(10000 + Math.random() * 89999)}`;
      const startOtp = String(Math.floor(1000 + Math.random() * 9000));
      const ts = new Date().toISOString();
      const firstMode = selectedScheduleSlot ? 'schedule' : cart[0].mode;

      const localBooking: BookingRecord = {
        id: bookingId,
        items: cart,
        address: bookingAddress,
        mode: firstMode,
        scheduledSlot: selectedScheduleSlot || cart[0].scheduledSlot,
        recurringDays: cart[0].recurringDays,
        subtotal,
        discountAmount,
        walletUsed,
        totalAmount,
        paymentMethod,
        createdAt: ts,
        status: firstMode === 'schedule' ? 'upcoming' : 'live',
        partnerName: 'Sunita Devi',
        partnerRating: 4.9,
        partnerPhone: '+91 98111 22334',
        partnerVehicle: 'EV Scooter',
        startOtp,
        telemetry: {
          bookingId,
          tripState: firstMode === 'schedule' ? 'scheduled' : 'assigning',
          etaSeconds: 900,
          remainingDistanceMeters: 1400,
          progressPct: 15,
          updatedAt: ts,
        },
      };

      const nextUser: UserProfile = {
        ...user,
        walletBalance: Math.max(0, Math.round((user.walletBalance - walletUsed) * 100) / 100),
        passVisitsRemaining:
          user.hasPass && user.passVisitsRemaining > 0
            ? user.passVisitsRemaining - 1
            : user.passVisitsRemaining,
      };
      const nextBookings = [localBooking, ...bookings];
      let nextTxns = walletTransactions;
      if (walletUsed > 0) {
        nextTxns = [
          {
            id: Date.now(),
            type: 'debit',
            amount: walletUsed,
            description: `Used for booking #${bookingId}`,
            createdAt: ts,
          },
          ...walletTransactions,
        ];
        setWalletTransactions(nextTxns);
      }

      setCart([]);
      setAppliedCoupon(null);
      setSelectedScheduleSlot(null);
      setUser(nextUser);
      setBookings(nextBookings);
      setSuperuserOrders((prev) => [localBooking, ...prev]);
      await persistLocalState({
        user: nextUser,
        bookings: nextBookings,
        walletTransactions: nextTxns,
      });

      const itemsSummary = cart.map((i) => i.service.shortName).join(', ');
      const bLat = Number(bookingAddress.lat ?? user.lastLat ?? 28.5245).toFixed(4);
      const bLng = Number(bookingAddress.lng ?? user.lastLng ?? 77.2066).toFixed(4);
      pushLocalNotification({
        id: `local_order_${bookingId}`,
        targetMobile: SUPER_USER_MOBILE,
        bookingId,
        type: 'new_order',
        title: `New Order #${bookingId}`,
        message: `${user.name} (+91 ${user.mobile}) • ${itemsSummary} • ₹${totalAmount} at ${bookingAddress.line1} (${bLat}, ${bLng})`,
        read: false,
        createdAt: ts,
      });
      return localBooking;
    }
  };

  const refreshLiveBooking = async (bookingId: string) => {
    if (!authToken) return;
    try {
      const res = await ApiClient.getLiveBooking(authToken, bookingId);
      setBookings((prev) => prev.map((b) => (b.id === res.booking.id ? res.booking : b)));
    } catch {
      // Handled by local telemetry fallback
    }
  };

  const startBookingSession = async (bookingId: string, otp: string) => {
    if (!authToken) return;
    try {
      const res = await ApiClient.startBookingSession(authToken, bookingId, otp);
      setBookings((prev) => prev.map((b) => (b.id === res.booking.id ? res.booking : b)));
    } catch {
      const target = bookings.find((b) => b.id === bookingId);
      if (!target) throw new Error('Booking not found.');
      if (target.startOtp !== otp.trim()) {
        throw new Error(`Incorrect OTP. Use ${target.startOtp} to start.`);
      }
      const nextBookings = bookings.map((b) =>
        b.id === bookingId
          ? {
            ...b,
            status: 'live' as const,
            telemetry: {
              ...(b.telemetry || {
                bookingId,
                etaSeconds: 0,
                remainingDistanceMeters: 0,
                progressPct: 100,
              }),
              tripState: 'in_progress' as const,
              updatedAt: new Date().toISOString(),
            },
          }
          : b
      );
      setBookings(nextBookings);
      await persistLocalState({ bookings: nextBookings });
    }
  };

  const completeBookingSession = async (bookingId: string) => {
    if (!authToken) return;
    try {
      const res = await ApiClient.completeBookingSession(authToken, bookingId);
      setBookings((prev) => prev.map((b) => (b.id === res.booking.id ? res.booking : b)));
    } catch {
      const nextBookings = bookings.map((b) =>
        b.id === bookingId
          ? {
            ...b,
            status: 'completed' as const,
            telemetry: {
              ...(b.telemetry || {
                bookingId,
                etaSeconds: 0,
                remainingDistanceMeters: 0,
                progressPct: 100,
              }),
              tripState: 'completed' as const,
              etaSeconds: 0,
              remainingDistanceMeters: 0,
              progressPct: 100,
              updatedAt: new Date().toISOString(),
            },
          }
          : b
      );
      setBookings(nextBookings);
      await persistLocalState({ bookings: nextBookings });
    }
  };

  const cancelBooking = async (bookingId: string) => {
    if (!authToken) return;
    try {
      const res = await ApiClient.cancelBooking(authToken, bookingId);
      setBookings((prev) => prev.map((b) => (b.id === res.booking.id ? res.booking : b)));
    } catch {
      const nextBookings = bookings.map((b) =>
        b.id === bookingId
          ? {
            ...b,
            status: 'cancelled' as const,
            telemetry: b.telemetry
              ? { ...b.telemetry, tripState: 'cancelled' as const, updatedAt: new Date().toISOString() }
              : null,
          }
          : b
      );
      setBookings(nextBookings);
      await persistLocalState({ bookings: nextBookings });
    }
  };

  const submitBookingRating = async (bookingId: string, rating: number, feedback: string) => {
    if (!authToken) return;
    try {
      const res = await ApiClient.rateBooking(authToken, bookingId, rating, feedback);
      setBookings((prev) => prev.map((b) => (b.id === res.booking.id ? res.booking : b)));
    } catch {
      const nextBookings = bookings.map((b) =>
        b.id === bookingId ? { ...b, ratingGiven: rating, feedbackGiven: feedback } : b
      );
      setBookings(nextBookings);
      await persistLocalState({ bookings: nextBookings });
    }
  };

  const claimQuestReward = async (questId: string) => {
    if (!authToken || !user) return;
    try {
      const res = await ApiClient.claimQuest(authToken, questId);
      setUser(res.user);
      await hydrateUserSession(authToken);
    } catch {
      const quest = quests.find((q) => q.id === questId);
      if (!quest) return;
      const nextQuests = quests.filter((q) => q.id !== questId);
      const nextUser: UserProfile = {
        ...user,
        walletBalance: user.walletBalance + quest.rewardAmount,
      };
      const nextTxns: WalletTransaction[] = [
        {
          id: Date.now(),
          type: 'credit',
          amount: quest.rewardAmount,
          description: `Quest Reward: ${quest.title}`,
          createdAt: new Date().toISOString(),
        },
        ...walletTransactions,
      ];
      setQuests(nextQuests);
      setUser(nextUser);
      setWalletTransactions(nextTxns);
      await persistLocalState({ user: nextUser, quests: nextQuests, walletTransactions: nextTxns });
    }
  };

  const changeAppIcon = async (icon: DynamicIconKey) => {
    if (authToken && user) {
      ApiClient.updateMe(authToken, { selectedAppIcon: icon })
        .then((res) => setUser(res.user))
        .catch(() => {
          const nextUser = { ...user, selectedAppIcon: icon };
          setUser(nextUser);
          persistLocalState({ user: nextUser });
        });
    }
    return DoorbellDostNative.setAppIcon(icon);
  };

  return (
    <AppContext.Provider
      value={{
        bootstrapping,
        authToken,
        user,
        isAuthenticated: Boolean(authToken && user),
        isSuperUser: user?.mobile === SUPER_USER_MOBILE,
        completeAuthSession,
        updateProfile,
        logout,
        services,
        addons,
        addresses,
        selectedAddress,
        selectAddress,
        fetchRecommendedAddress,
        addAddress,
        deleteAddress,
        notifications,
        activeBannerNotification,
        dismissBannerNotification,
        superuserOrders,
        refreshSuperuserOrders,
        assignHelperToOrder,
        cart,
        addToCart,
        updateServiceMinutes,
        updateCartItemDuration,
        removeFromCart,
        clearCart,
        appliedCoupon,
        applyCouponCode,
        removeCoupon,
        selectedScheduleSlot,
        setSelectedScheduleSlot,
        walletBalance: user?.walletBalance ?? 0,
        walletTransactions,
        useWalletInCheckout,
        setUseWalletInCheckout,
        topupWallet,
        hasPass: user?.hasPass ?? false,
        passVisitsRemaining: user?.passVisitsRemaining ?? 0,
        activatePass,
        bookings,
        activeBooking,
        placeBooking,
        refreshLiveBooking,
        startBookingSession,
        completeBookingSession,
        cancelBooking,
        submitBookingRating,
        quests,
        claimQuestReward,
        selectedAppIcon: user?.selectedAppIcon ?? DoorbellDostNative.getCurrentAppIcon(),
        changeAppIcon,
        refreshAllData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
};
