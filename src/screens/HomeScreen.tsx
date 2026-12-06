import React, { useMemo, useState } from 'react';
import {
  GestureResponderEvent,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeroHelperMale3D, HeroImage, ServiceImages, Ui3dIcons } from '../assets/serviceImages';
import { useApp } from '../context/AppContext';
import { Colors, Shadows } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { BookingMode, ServiceItem } from '../types/app';

export type RootStackParamList = {
  Tabs: undefined;
  ServiceDetail: { serviceId: string; defaultMode: BookingMode };
  CartCheckout: undefined;
  LiveTracking: undefined;
  ProfileScreenRoute: undefined;
  SuperuserDispatch: undefined;
};

const CATEGORIES: { key: 'all' | ServiceItem['category']; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'cleaning', label: 'Daily Clean' },
  { key: 'kitchen', label: 'Kitchen' },
  { key: 'laundry', label: 'Packing' },
  { key: 'deep_care', label: 'Deep Care' },
];

export const HomeScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {
    user,
    isSuperUser,
    superuserOrders,
    services,
    addresses,
    selectedAddress,
    selectAddress,
    fetchRecommendedAddress,
    addAddress,
    cart,
    updateServiceMinutes,
    walletBalance,
    activeBooking,
  } = useApp();

  const [selectedCategory, setSelectedCategory] = useState<'all' | ServiceItem['category']>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Location & Map confirmation modal state
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [locationStep, setLocationStep] = useState<'list' | 'map'>('list');
  const [addressSearch, setAddressSearch] = useState('');
  const [pendingAddressId, setPendingAddressId] = useState<string | null>(null);
  const [newLabel, setNewLabel] = useState<'Home' | 'Work' | 'Other'>('Home');
  const [newHouseNo, setNewHouseNo] = useState('');
  const [newLine1, setNewLine1] = useState('');
  const [newArea, setNewArea] = useState('');
  const [newCity, setNewCity] = useState('New Delhi');
  const [newPincode, setNewPincode] = useState('110017');
  const [detectedLat, setDetectedLat] = useState<number>(user?.lastLat ?? 28.5245);
  const [detectedLng, setDetectedLng] = useState<number>(user?.lastLng ?? 77.2066);
  const [detectingLoc, setDetectingLoc] = useState(false);

  const filteredServices = useMemo(() => {
    return services.filter((s) => {
      const matchesCat = selectedCategory === 'all' || s.category === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q || s.name.toLowerCase().includes(q) || s.tagline.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [services, selectedCategory, searchQuery]);

  const filteredAddresses = useMemo(() => {
    const q = addressSearch.trim().toLowerCase();
    if (!q) return addresses;
    return addresses.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.line1.toLowerCase().includes(q) ||
        a.area.toLowerCase().includes(q) ||
        a.city.toLowerCase().includes(q)
    );
  }, [addresses, addressSearch]);

  const getServiceCartMinutes = (serviceId: string) =>
    cart
      .filter((c) => c.service.id === serviceId)
      .reduce((sum, item) => sum + item.durationMinutes, 0);

  const handleQuickAdd = (e: GestureResponderEvent, service: ServiceItem) => {
    e.stopPropagation?.();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    updateServiceMinutes(service, 30);
  };

  const handleQuickIncrement = (e: GestureResponderEvent, service: ServiceItem) => {
    e.stopPropagation?.();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    updateServiceMinutes(service, 30);
  };

  const handleQuickDecrement = (e: GestureResponderEvent, service: ServiceItem) => {
    e.stopPropagation?.();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    updateServiceMinutes(service, -30);
  };

  const openLocationModal = () => {
    setLocationStep('list');
    setPendingAddressId(selectedAddress?.id ?? addresses[0]?.id ?? null);
    setAddressSearch('');
    setAddressModalOpen(true);
  };

  const handleFetchRecommendedLocation = async (saveDirectly = false) => {
    setDetectingLoc(true);
    try {
      const rec = await fetchRecommendedAddress();
      setDetectedLat(rec.lat);
      setDetectedLng(rec.lng);
      setNewLine1(rec.line1);
      setNewArea(rec.area);
      setNewCity(rec.city);
      setNewPincode(rec.pincode);
      if (saveDirectly) {
        setLocationStep('map');
      }
    } finally {
      setDetectingLoc(false);
    }
  };

  const openNewAddressMap = () => {
    setLocationStep('map');
    handleFetchRecommendedLocation(false);
  };

  const handleSaveNewAddress = async () => {
    const fullLine1 = [newHouseNo.trim(), newLine1.trim()].filter(Boolean).join(', ');
    if (!fullLine1 || !newArea.trim()) return;
    await addAddress({
      label: newLabel,
      line1: fullLine1,
      area: newArea.trim(),
      city: newCity.trim() || 'New Delhi',
      pincode: newPincode.trim() || '110017',
      lat: detectedLat,
      lng: detectedLng,
    });
    setNewHouseNo('');
    setNewLine1('');
    setNewArea('');
    setLocationStep('list');
    setAddressModalOpen(false);
  };

  const handleConfirmSelectedAddress = async () => {
    const picked = addresses.find((a) => a.id === pendingAddressId) ?? selectedAddress;
    if (picked) {
      await selectAddress(picked);
    }
    setAddressModalOpen(false);
  };

  const firstCartService = cart[0]?.service;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Emerald Green Hero matching Pronto screenshot with Orange & Green 3D Male Helper */}
        <LinearGradient colors={[Colors.emerald, Colors.emeraldDark]} style={styles.heroBanner}>
          <View style={styles.topHeader}>
            <Pressable
              onPress={openLocationModal}
              style={styles.locationBtn}
              accessibilityRole="button"
            >
              <View style={styles.locationTitleRow}>
                <Text style={styles.addressTitle} numberOfLines={1}>
                  {selectedAddress?.label || 'Add Address'}
                </Text>
                <MaterialCommunityIcons name="chevron-down" size={20} color={Colors.white} />
                <View style={styles.addAddrTag}>
                  <Text style={styles.addAddrTagText}>+ Add</Text>
                </View>
              </View>
              <Text style={styles.addressLine} numberOfLines={1}>
                {selectedAddress
                  ? `${selectedAddress.line1}, ${selectedAddress.area}`
                  : 'Tap to fetch real-time location'}
              </Text>
            </Pressable>

            <View style={styles.headerActions}>
              <Pressable
                onPress={() => (navigation as any).navigate('Pass')}
                style={styles.walletCircleBtn}
                accessibilityLabel={`Wallet balance ₹${walletBalance}`}
              >
                <Image source={Ui3dIcons.wallet} style={styles.walletIconImg} resizeMode="cover" />
                <View style={styles.walletBadge}>
                  <Text style={styles.walletBadgeText}>₹{Math.round(walletBalance)}</Text>
                </View>
              </Pressable>

              <Pressable
                onPress={() => navigation.navigate('ProfileScreenRoute')}
                style={styles.profileCircleBtn}
                accessibilityLabel="Profile"
              >
                <MaterialCommunityIcons name="account" size={22} color={Colors.emeraldDark} />
              </Pressable>
            </View>
          </View>

          <View style={styles.heroCenterRow}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.heroHeadline}>
                One professional,{'\n'}
                <Text style={{ color: Colors.heroAccent }}>12+ </Text>
                home cleaning{'\n'}services
              </Text>
            </View>
            <Image
              source={HeroHelperMale3D}
              style={styles.heroMaleImg}
              resizeMode="contain"
            />
          </View>

          {/* 2 White Action Cards inside Hero matching Pronto screenshot */}
          <View style={styles.heroCardsRow}>
            <Pressable
              onPress={() =>
                services[0] &&
                navigation.navigate('ServiceDetail', {
                  serviceId: services[0].id,
                  defaultMode: 'instant',
                })
              }
              style={styles.heroActionCard}
            >
              <Text style={styles.heroCardTitle}>Get Instant{'\n'}Service</Text>
              <View style={styles.heroBoltBadge}>
                <MaterialCommunityIcons name="lightning-bolt" size={30} color={Colors.primary} />
              </View>
            </Pressable>

            <Pressable
              onPress={() =>
                services[0] &&
                navigation.navigate('ServiceDetail', {
                  serviceId: services[0].id,
                  defaultMode: 'schedule',
                })
              }
              style={styles.heroActionCard}
            >
              <Text style={styles.heroCardTitle}>Schedule for{'\n'}Later</Text>
              <View style={styles.heroScheduleBottom}>
                <View style={styles.pickSlotPill}>
                  <Text style={styles.pickSlotText}>Pick a slot</Text>
                </View>
                <View style={styles.heroCalBadge}>
                  <MaterialCommunityIcons name="calendar-month" size={26} color={Colors.emerald} />
                </View>
              </View>
            </Pressable>
          </View>
        </LinearGradient>

        <View style={styles.whiteBody}>
          {/* Superuser Dispatch Banner (6204507166) */}
        {isSuperUser ? (
          <Pressable
            onPress={() => navigation.navigate('SuperuserDispatch')}
            style={styles.superuserBar}
          >
            <MaterialCommunityIcons name="shield-crown-outline" size={20} color={Colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.liveTitle}>Superuser Order Dispatch (6204507166)</Text>
              <Text style={styles.liveSub}>
                {superuserOrders.length} orders • Tap to assign helper & track live
              </Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={20} color={Colors.primary} />
          </Pressable>
        ) : null}

        {/* Active Live Booking Banner */}
        {activeBooking ? (
          <Pressable
            onPress={() => navigation.navigate('LiveTracking')}
            style={styles.liveAerobar}
          >
            <View style={styles.liveDot} />
            <View style={{ flex: 1 }}>
              <Text style={styles.liveTitle}>
                {activeBooking.telemetry?.tripState === 'arrived'
                  ? `${activeBooking.partnerName} has arrived!`
                  : activeBooking.telemetry?.tripState === 'in_progress'
                  ? `Session in progress with ${activeBooking.partnerName}`
                  : `Arriving in ${Math.max(
                      1,
                      Math.ceil((activeBooking.telemetry?.etaSeconds ?? 900) / 60)
                    )} mins • OTP ${activeBooking.startOtp}`}
              </Text>
              <Text style={styles.liveSub}>Booking #{activeBooking.id}</Text>
            </View>
            <View style={styles.trackPill}>
              <Text style={styles.trackPillText}>Track</Text>
              <MaterialCommunityIcons name="chevron-right" size={16} color={Colors.white} />
            </View>
          </Pressable>
        ) : null}

        {/* Heading matching screenshot */}
        <View style={styles.headingBlock}>
          <Text style={styles.sectionHeading}>All house help services</Text>
          <Text style={styles.sectionSub}>Schedule & book for later • 15-min arrival</Text>
        </View>

        {/* Clean 2D Search Bar */}
        <View style={styles.searchWrap}>
          <MaterialCommunityIcons name="magnify" size={19} color={Colors.emerald} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search bathroom, fridge, utensils..."
            placeholderTextColor={Colors.textMuted}
            style={styles.searchInput}
          />
          {searchQuery ? (
            <Pressable onPress={() => setSearchQuery('')}>
              <MaterialCommunityIcons name="close-circle" size={18} color={Colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        {/* Clean 2D Category Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.catRow}
        >
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.key;
            return (
              <Pressable
                key={cat.key}
                onPress={() => setSelectedCategory(cat.key)}
                style={[styles.catPill, active && styles.catPillActive]}
              >
                <Text style={[styles.catText, active && styles.catTextActive]}>{cat.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* 2D Book for Later Strip (Orange + Emerald) */}
        <View style={styles.laterRow}>
          <Pressable
            onPress={() =>
              services[0] &&
              navigation.navigate('ServiceDetail', {
                serviceId: services[0].id,
                defaultMode: 'schedule',
              })
            }
            style={[styles.laterCard, styles.laterCardOrange]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.laterTag, { color: Colors.primaryDark }]}>SCHEDULE</Text>
              <Text style={styles.laterTitle}>Book a Slot</Text>
            </View>
            <MaterialCommunityIcons name="calendar-clock" size={24} color={Colors.primary} />
          </Pressable>

          <Pressable
            onPress={() =>
              services[7] &&
              navigation.navigate('ServiceDetail', {
                serviceId: services[7].id,
                defaultMode: 'recurring',
              })
            }
            style={[styles.laterCard, styles.laterCardGreen]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.laterTag, { color: Colors.emerald }]}>RECURRING -15%</Text>
              <Text style={styles.laterTitle}>Daily / Weekly</Text>
            </View>
            <MaterialCommunityIcons name="repeat" size={24} color={Colors.emerald} />
          </Pressable>
        </View>

        {/* 3-Column 2D Grid matching screenshot */}
        <View style={styles.grid3Col}>
          {filteredServices.map((item, idx) => {
            const mins = getServiceCartMinutes(item.id);
            const isEven = idx % 2 === 0;
            return (
              <Pressable
                key={item.id}
                onPress={() =>
                  navigation.navigate('ServiceDetail', {
                    serviceId: item.id,
                    defaultMode: 'instant',
                  })
                }
                style={styles.tileCard}
              >
                <View
                  style={[
                    styles.tileImageBox,
                    {
                      backgroundColor: isEven ? '#F4F7F5' : '#FAF6F2',
                      borderColor: mins > 0 ? Colors.emerald : '#ECEFEF',
                    },
                  ]}
                >
                  <Image
                    source={ServiceImages[item.id] ?? HeroImage}
                    style={styles.tileImage}
                    resizeMode="cover"
                  />

                  {/* Top Rating Pill */}
                  <View style={styles.tileRatingPill}>
                    <MaterialCommunityIcons name="star" size={10} color={Colors.starHighlight} />
                    <Text style={styles.tileRatingText}>
                      {item.rating.toFixed(1)} ({item.reviewsLabel})
                    </Text>
                  </View>

                  {/* Bottom-Right Floating + OR - 60 + Minutes Pill */}
                  {mins === 0 ? (
                    <Pressable
                      onPress={(e) => handleQuickAdd(e, item)}
                      hitSlop={6}
                      style={[styles.plusBtn, Shadows.plusBtn]}
                      accessibilityLabel={`Add ${item.name}`}
                    >
                      <MaterialCommunityIcons name="plus" size={20} color={Colors.emerald} />
                    </Pressable>
                  ) : (
                    <View style={styles.stepperWrap}>
                      <View style={[styles.qtyStepper, Shadows.plusBtn]}>
                        <Pressable
                          onPress={(e) => handleQuickDecrement(e, item)}
                          hitSlop={6}
                          style={styles.qtyStepBtn}
                        >
                          <MaterialCommunityIcons name="minus" size={14} color={Colors.emerald} />
                        </Pressable>
                        <Text style={styles.qtyText}>{mins}</Text>
                        <Pressable
                          onPress={(e) => handleQuickIncrement(e, item)}
                          hitSlop={6}
                          style={styles.qtyStepBtn}
                        >
                          <MaterialCommunityIcons name="plus" size={14} color={Colors.emerald} />
                        </Pressable>
                      </View>
                      <Text style={styles.minutesCaption}>Minutes</Text>
                    </View>
                  )}
                </View>

                <Text style={styles.tileTitle} numberOfLines={2}>
                  {item.shortName}
                </Text>

                <View style={styles.tilePriceRow}>
                  <Text style={styles.tilePrice}>₹{item.basePrice}</Text>
                  <Text style={styles.tileOrigPrice}>₹{item.originalPrice}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        </View>
      </ScrollView>

      {/* Floating Bottom "Go to cart" Bar matching screenshot */}
      {cart.length > 0 ? (
        <View style={[styles.floatingCartBar, Shadows.card]}>
          <Pressable
            onPress={() => navigation.navigate('CartCheckout')}
            style={styles.floatingCartLeft}
          >
            <Image
              source={(firstCartService && ServiceImages[firstCartService.id]) || HeroImage}
              style={styles.cartThumb}
              resizeMode="cover"
            />
            <View style={{ flex: 1 }}>
              <View style={styles.cartCountRow}>
                <Text style={styles.cartCountText}>
                  {cart.length} {cart.length === 1 ? 'service' : 'services'}
                </Text>
                <MaterialCommunityIcons name="chevron-up" size={16} color={Colors.textPrimary} />
              </View>
              <Text style={styles.cartSubText} numberOfLines={1}>
                {cart.map((c) => c.service.shortName).join(', ')}
              </Text>
            </View>
          </Pressable>

          <Pressable
            onPress={() => navigation.navigate('CartCheckout')}
            style={styles.goToCartBtn}
          >
            <Text style={styles.goToCartText}>Go to cart</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Location Picker + Map Confirmation Modal matching screenshots */}
      <Modal visible={addressModalOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            {locationStep === 'list' ? (
              <>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Select service location</Text>
                  <Pressable onPress={() => setAddressModalOpen(false)}>
                    <MaterialCommunityIcons name="close" size={22} color={Colors.textPrimary} />
                  </Pressable>
                </View>

                <View style={styles.modalSearchBox}>
                  <MaterialCommunityIcons name="magnify" size={18} color={Colors.emerald} />
                  <TextInput
                    value={addressSearch}
                    onChangeText={setAddressSearch}
                    placeholder="Search for your location apartment"
                    placeholderTextColor={Colors.textMuted}
                    style={styles.modalSearchInput}
                  />
                </View>

                <View style={styles.quickLocRow}>
                  <Pressable
                    onPress={() => handleFetchRecommendedLocation(true)}
                    disabled={detectingLoc}
                    style={styles.quickLocCard}
                  >
                    <MaterialCommunityIcons name="crosshairs-gps" size={20} color={Colors.emerald} />
                    <Text style={styles.quickLocText}>
                      {detectingLoc ? 'Fetching...' : 'Select & Fetch\nReal-Time GPS'}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={openNewAddressMap}
                    style={styles.quickLocCard}
                  >
                    <MaterialCommunityIcons name="map-marker-plus" size={20} color={Colors.primary} />
                    <Text style={styles.quickLocText}>New{'\n'}Address</Text>
                  </Pressable>
                </View>

                <ScrollView style={{ maxHeight: 220 }} showsVerticalScrollIndicator={false}>
                  {filteredAddresses.map((addr) => {
                    const selected = addr.id === pendingAddressId;
                    return (
                      <Pressable
                        key={addr.id}
                        onPress={() => setPendingAddressId(addr.id)}
                        style={[styles.addrOption, selected && styles.addrOptionActive]}
                      >
                        <MaterialCommunityIcons
                          name={addr.label === 'Work' ? 'office-building' : 'home-outline'}
                          size={20}
                          color={selected ? Colors.emerald : Colors.textSecondary}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.addrLabel}>{addr.label}</Text>
                          <Text style={styles.addrSub} numberOfLines={2}>
                            {addr.line1}, {addr.area}, {addr.city} - {addr.pincode}
                          </Text>
                        </View>
                        <MaterialCommunityIcons
                          name={selected ? 'radiobox-marked' : 'radiobox-blank'}
                          size={20}
                          color={selected ? Colors.emerald : Colors.textMuted}
                        />
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <Pressable
                  onPress={handleConfirmSelectedAddress}
                  style={styles.modalPrimaryBtn}
                >
                  <Text style={styles.modalPrimaryText}>Select Address and Continue</Text>
                </Pressable>
              </>
            ) : (
              <>
                <View style={styles.modalHeader}>
                  <Pressable
                    onPress={() => setLocationStep('list')}
                    style={styles.modalBackRow}
                  >
                    <MaterialCommunityIcons name="arrow-left" size={20} color={Colors.textPrimary} />
                    <Text style={styles.modalTitle}>Confirm your location</Text>
                  </Pressable>
                  <Pressable onPress={() => setAddressModalOpen(false)}>
                    <MaterialCommunityIcons name="close" size={22} color={Colors.textPrimary} />
                  </Pressable>
                </View>

                {/* 2D Map Pin Preview */}
                <View style={styles.mapPreviewBox}>
                  <View style={styles.mapRoadH} />
                  <View style={styles.mapRoadV} />
                  <View style={styles.mapCallout}>
                    <Text style={styles.mapCalloutText}>
                      {detectingLoc
                        ? 'Fetching recommended address...'
                        : `Pin (${detectedLat.toFixed(4)}, ${detectedLng.toFixed(4)})`}
                    </Text>
                  </View>
                  <MaterialCommunityIcons name="map-marker" size={34} color={Colors.emerald} />
                  <Pressable
                    onPress={() => handleFetchRecommendedLocation(false)}
                    disabled={detectingLoc}
                    style={styles.mapCurrentPill}
                  >
                    <MaterialCommunityIcons name="crosshairs-gps" size={14} color={Colors.emerald} />
                    <Text style={styles.mapCurrentText}>
                      {detectingLoc ? 'Fetching...' : 'Fetch real-time location'}
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.labelChipRow}>
                  {(['Home', 'Work', 'Other'] as const).map((lbl) => (
                    <Pressable
                      key={lbl}
                      onPress={() => setNewLabel(lbl)}
                      style={[styles.labelChip, newLabel === lbl && styles.labelChipActive]}
                    >
                      <Text
                        style={[
                          styles.labelChipText,
                          newLabel === lbl && { color: Colors.white },
                        ]}
                      >
                        {lbl}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <TextInput
                  value={newHouseNo}
                  onChangeText={setNewHouseNo}
                  placeholder="House / Flat No., Floor (e.g. Flat 402, 4th Floor)"
                  placeholderTextColor={Colors.textMuted}
                  style={styles.modalInput}
                />
                <TextInput
                  value={newLine1}
                  onChangeText={setNewLine1}
                  placeholder="Building / Street / Recommended Address"
                  placeholderTextColor={Colors.textMuted}
                  style={styles.modalInput}
                />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    value={newArea}
                    onChangeText={setNewArea}
                    placeholder="Area / Locality"
                    placeholderTextColor={Colors.textMuted}
                    style={[styles.modalInput, { flex: 1 }]}
                  />
                  <TextInput
                    value={newPincode}
                    onChangeText={setNewPincode}
                    placeholder="Pincode"
                    keyboardType="number-pad"
                    placeholderTextColor={Colors.textMuted}
                    style={[styles.modalInput, { width: 96 }]}
                  />
                </View>
                <TextInput
                  value={newCity}
                  onChangeText={setNewCity}
                  placeholder="City"
                  placeholderTextColor={Colors.textMuted}
                  style={styles.modalInput}
                />
                <Pressable onPress={handleSaveNewAddress} style={styles.modalPrimaryBtn}>
                  <Text style={styles.modalPrimaryText}>Confirm & Save Address</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.emerald },
  heroBanner: {
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 16,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  locationBtn: { flex: 1, paddingRight: 10 },
  locationTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  addressTitle: {
    fontSize: 18,
    fontFamily: Fonts.extraBold,
    color: Colors.white,
    maxWidth: '68%',
  },
  addAddrTag: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 99,
  },
  addAddrTagText: { color: Colors.white, fontSize: 10, fontFamily: Fonts.bold },
  addressLine: {
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 1,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  walletCircleBtn: {
    position: 'relative',
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  walletIconImg: { width: 26, height: 26, borderRadius: 13 },
  walletBadge: {
    position: 'absolute',
    bottom: -5,
    backgroundColor: Colors.primary,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 99,
  },
  walletBadgeText: { color: Colors.white, fontSize: 8.5, fontFamily: Fonts.extraBold },
  profileCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCenterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  heroHeadline: {
    fontSize: 21,
    fontFamily: Fonts.extraBold,
    color: Colors.white,
    lineHeight: 27,
  },
  heroMaleImg: {
    width: 148,
    height: 148,
    marginRight: -6,
  },
  heroCardsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  heroActionCard: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 12,
    minHeight: 106,
    justifyContent: 'space-between',
  },
  heroCardTitle: {
    fontSize: 15,
    fontFamily: Fonts.bold,
    color: Colors.textPrimary,
    lineHeight: 20,
  },
  heroBoltBadge: {
    alignSelf: 'flex-end',
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroScheduleBottom: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  pickSlotPill: {
    borderWidth: 1,
    borderColor: Colors.emerald,
    backgroundColor: Colors.emeraldSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  pickSlotText: { fontSize: 11, fontFamily: Fonts.bold, color: Colors.emerald },
  heroCalBadge: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: Colors.emeraldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flex: 1, backgroundColor: Colors.white },
  scrollContent: { paddingBottom: 130, backgroundColor: Colors.white },
  whiteBody: { paddingHorizontal: 14, paddingTop: 14, backgroundColor: Colors.white },
  liveAerobar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.emeraldSoft,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    marginBottom: 14,
  },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.primary },
  liveTitle: { fontSize: 12.5, fontFamily: Fonts.bold, color: Colors.emeraldDark },
  liveSub: { fontSize: 11, fontFamily: Fonts.regular, color: Colors.textSecondary },
  trackPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
  },
  trackPillText: { color: Colors.white, fontSize: 11.5, fontFamily: Fonts.bold },
  headingBlock: { marginBottom: 10 },
  sectionHeading: { fontSize: 20, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  sectionSub: { fontSize: 12.5, fontFamily: Fonts.regular, color: Colors.textSecondary, marginTop: 2 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    fontFamily: Fonts.regular,
    color: Colors.textPrimary,
  },
  catRow: { gap: 8, paddingBottom: 12 },
  catPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 99,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  catPillActive: { backgroundColor: Colors.emerald, borderColor: Colors.emerald },
  catText: { fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.textSecondary },
  catTextActive: { color: Colors.white, fontFamily: Fonts.bold },
  laterRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  laterCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  laterCardOrange: {
    backgroundColor: Colors.primaryLight,
    borderColor: Colors.primaryBorder,
  },
  laterCardGreen: {
    backgroundColor: Colors.emeraldSoft,
    borderColor: '#A7F3D0',
  },
  laterTag: { fontSize: 9.5, fontFamily: Fonts.extraBold, letterSpacing: 0.4 },
  laterTitle: { fontSize: 13.5, fontFamily: Fonts.bold, color: Colors.textPrimary, marginTop: 2 },
  grid3Col: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 16,
  },
  tileCard: { width: '31.5%' },
  tileImageBox: {
    width: '100%',
    aspectRatio: 0.94,
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 7,
  },
  tileImage: { width: '100%', height: '100%' },
  tileRatingPill: {
    position: 'absolute',
    top: 6,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: 'rgba(255,255,255,0.94)',
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    borderRadius: 99,
  },
  tileRatingText: { fontSize: 9.2, fontFamily: Fonts.bold, color: Colors.textPrimary },
  plusBtn: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperWrap: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    right: 4,
    alignItems: 'center',
  },
  qtyStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.white,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: Colors.emerald,
    paddingHorizontal: 5,
    paddingVertical: 4,
    width: '100%',
  },
  qtyStepBtn: { paddingHorizontal: 3, paddingVertical: 1 },
  qtyText: { color: Colors.textPrimary, fontSize: 12, fontFamily: Fonts.extraBold },
  minutesCaption: {
    fontSize: 9,
    fontFamily: Fonts.semiBold,
    color: Colors.emeraldDark,
    backgroundColor: 'rgba(255,255,255,0.9)',
    paddingHorizontal: 5,
    borderRadius: 4,
    marginTop: 2,
  },
  tileTitle: {
    fontSize: 12.5,
    fontFamily: Fonts.semiBold,
    color: Colors.textPrimary,
    lineHeight: 16,
  },
  tilePriceRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
  tilePrice: { fontSize: 13.5, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  tileOrigPrice: {
    fontSize: 11.5,
    fontFamily: Fonts.regular,
    color: Colors.textMuted,
    textDecorationLine: 'line-through',
  },
  floatingCartBar: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    backgroundColor: Colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  floatingCartLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  cartThumb: { width: 38, height: 38, borderRadius: 9, backgroundColor: Colors.tileBg },
  cartCountRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  cartCountText: { fontSize: 13.5, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  cartSubText: { fontSize: 11.5, fontFamily: Fonts.regular, color: Colors.textSecondary },
  goToCartBtn: {
    backgroundColor: Colors.emerald,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 11,
  },
  goToCartText: { color: Colors.white, fontSize: 13.5, fontFamily: Fonts.bold },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    gap: 12,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalBackRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  modalTitle: { fontSize: 17, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  modalSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    backgroundColor: '#F8FAFC',
  },
  modalSearchInput: { flex: 1, fontFamily: Fonts.regular, color: Colors.textPrimary, fontSize: 13.5 },
  quickLocRow: { flexDirection: 'row', gap: 10 },
  quickLocCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 14,
    padding: 12,
    gap: 6,
    backgroundColor: '#FAFAFA',
  },
  quickLocText: { fontSize: 12.5, fontFamily: Fonts.semiBold, color: Colors.textPrimary },
  addrOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 8,
  },
  addrOptionActive: { borderColor: Colors.emerald, backgroundColor: Colors.emeraldSoft },
  addrLabel: { fontSize: 13.5, fontFamily: Fonts.bold, color: Colors.textPrimary },
  addrSub: { fontSize: 11.5, fontFamily: Fonts.regular, color: Colors.textSecondary, marginTop: 1 },
  mapPreviewBox: {
    height: 165,
    borderRadius: 16,
    backgroundColor: '#EEF4F0',
    borderWidth: 1,
    borderColor: '#D1E7DA',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  mapRoadH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 16,
    backgroundColor: '#FFFFFF',
    transform: [{ rotate: '-8deg' }],
  },
  mapRoadV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 18,
    backgroundColor: '#FFFFFF',
    transform: [{ rotate: '12deg' }],
  },
  mapCallout: {
    backgroundColor: '#1E293B',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    marginBottom: 2,
  },
  mapCalloutText: { color: Colors.white, fontSize: 11, fontFamily: Fonts.semiBold },
  mapCurrentPill: {
    position: 'absolute',
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.white,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  mapCurrentText: { fontSize: 11.5, fontFamily: Fonts.bold, color: Colors.emerald },
  mapFieldHeading: { fontSize: 13, fontFamily: Fonts.bold, color: Colors.textSecondary },
  modalInput: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontFamily: Fonts.regular,
    color: Colors.textPrimary,
  },
  modalPrimaryBtn: {
    backgroundColor: Colors.emerald,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  modalPrimaryText: { color: Colors.white, fontSize: 14, fontFamily: Fonts.bold },
  superuserBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.primaryLight,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    marginBottom: 10,
  },
  labelChipRow: { flexDirection: 'row', gap: 8 },
  labelChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceMuted,
  },
  labelChipActive: { backgroundColor: Colors.emerald, borderColor: Colors.emerald },
  labelChipText: { fontSize: 12, fontFamily: Fonts.bold, color: Colors.textSecondary },
});
