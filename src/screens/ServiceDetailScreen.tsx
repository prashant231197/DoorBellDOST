import React, { useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { HeroImage, ServiceImages } from '../assets/serviceImages';
import { AppHeader } from '../components/AppHeader';
import { useApp } from '../context/AppContext';
import { SCHEDULE_SLOTS } from '../data/mockData';
import { Colors, Shadows } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { BookingMode } from '../types/app';
import { RootStackParamList } from './HomeScreen';

const DURATIONS = [60, 90, 120];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const ServiceDetailScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'ServiceDetail'>>();
  const { services, addons, addToCart } = useApp();

  const service = services.find((s) => s.id === route.params.serviceId) ?? services[0];

  const [mode, setMode] = useState<BookingMode>(route.params.defaultMode ?? 'instant');
  const [duration, setDuration] = useState<number>(60);
  const [selectedSlot, setSelectedSlot] = useState<string>(SCHEDULE_SLOTS[0]);
  const [selectedDays, setSelectedDays] = useState<string[]>(['Mon', 'Wed', 'Fri']);
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);

  const selectedAddons = useMemo(
    () => addons.filter((a) => selectedAddonIds.includes(a.id)),
    [addons, selectedAddonIds]
  );

  const computedPrice = useMemo(() => {
    const base = service.basePrice * (duration / 60) * (mode === 'recurring' ? 0.85 : 1);
    const addonCost = selectedAddons.reduce((sum, a) => sum + a.price, 0);
    return Math.round(base + addonCost);
  }, [service.basePrice, duration, mode, selectedAddons]);

  const toggleAddon = (id: string) => {
    setSelectedAddonIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleDay = (day: string) => {
    setSelectedDays((prev) =>
      prev.includes(day) ? (prev.length > 1 ? prev.filter((d) => d !== day) : prev) : [...prev, day]
    );
  };

  const handleAddAndGo = () => {
    addToCart({
      service,
      mode,
      durationMinutes: duration,
      scheduledSlot: mode === 'schedule' ? selectedSlot : undefined,
      recurringDays: mode === 'recurring' ? selectedDays : undefined,
      addons: selectedAddons,
    });
    navigation.navigate('CartCheckout');
  };

  return (
    <SafeAreaView style={styles.container}>
      <AppHeader
        title={service.name}
        subtitle={`Arrives in ${service.etaMinutes} mins • Verified Partner`}
        rightBadge={
          <View style={styles.ratingBadge}>
            <MaterialCommunityIcons name="star" size={14} color={Colors.starHighlight} />
            <Text style={styles.ratingText}>{service.rating.toFixed(1)}</Text>
          </View>
        }
      />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Hero Summary */}
        <View style={[styles.heroCard, Shadows.card]}>
          <View style={styles.heroIcon}>
            <Image
              source={ServiceImages[service.id] ?? HeroImage}
              style={styles.heroImg}
              resizeMode="cover"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroName}>{service.name}</Text>
            <Text style={styles.heroTagline}>{service.tagline}</Text>
            <Text style={styles.heroMeta}>
              {service.reviewsLabel} bookings • DoorbellDost Verified
            </Text>
          </View>
        </View>

        {/* Booking Mode */}
        <Text style={styles.sectionTitle}>Booking Mode</Text>
        <View style={styles.rowWrap}>
          {(['instant', 'schedule', 'recurring'] as BookingMode[]).map((m) => {
            const active = mode === m;
            return (
              <Pressable
                key={m}
                onPress={() => setMode(m)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {m === 'instant'
                    ? `Instant (${service.etaMinutes}m)`
                    : m === 'schedule'
                    ? 'Schedule'
                    : 'Recurring (-15%)'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {mode === 'schedule' ? (
          <View style={styles.subBox}>
            <Text style={styles.subLabel}>Select Arrival Slot</Text>
            {SCHEDULE_SLOTS.map((slot) => {
              const active = selectedSlot === slot;
              return (
                <Pressable
                  key={slot}
                  onPress={() => setSelectedSlot(slot)}
                  style={[styles.slotRow, active && styles.slotRowActive]}
                >
                  <MaterialCommunityIcons
                    name={active ? 'radiobox-marked' : 'radiobox-blank'}
                    size={18}
                    color={active ? Colors.emerald : Colors.textMuted}
                  />
                  <Text
                    style={[
                      styles.slotText,
                      active && { color: Colors.emerald, fontFamily: Fonts.bold },
                    ]}
                  >
                    {slot}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {mode === 'recurring' ? (
          <View style={styles.subBox}>
            <Text style={styles.subLabel}>Repeat On Days (15% Savings)</Text>
            <View style={styles.daysRow}>
              {DAYS.map((day) => {
                const active = selectedDays.includes(day);
                return (
                  <Pressable
                    key={day}
                    onPress={() => toggleDay(day)}
                    style={[styles.dayPill, active && styles.dayPillActive]}
                  >
                    <Text style={[styles.dayText, active && { color: Colors.white }]}>{day}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Duration */}
        <Text style={styles.sectionTitle}>Session Duration</Text>
        <View style={styles.rowWrap}>
          {DURATIONS.map((d) => {
            const active = duration === d;
            return (
              <Pressable
                key={d}
                onPress={() => setDuration(d)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{d} mins</Text>
              </Pressable>
            );
          })}
        </View>

        {/* Add-ons */}
        <Text style={styles.sectionTitle}>Quick Add-ons</Text>
        <View style={styles.cardList}>
          {addons.map((addon) => {
            const active = selectedAddonIds.includes(addon.id);
            return (
              <Pressable
                key={addon.id}
                onPress={() => toggleAddon(addon.id)}
                style={[styles.addonRow, active && styles.addonRowActive]}
              >
                <MaterialCommunityIcons
                  name={active ? 'checkbox-marked' : 'checkbox-blank-outline'}
                  size={22}
                  color={active ? Colors.emerald : Colors.textMuted}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.addonName}>{addon.name}</Text>
                  <Text style={styles.addonMeta}>
                    {addon.durationMins > 0 ? `+${addon.durationMins} mins` : 'Carried by partner'}
                  </Text>
                </View>
                <Text style={styles.addonPrice}>+₹{addon.price}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* Included & How It Works */}
        <Text style={styles.sectionTitle}>What's Included</Text>
        <View style={styles.infoBox}>
          {service.includedTasks.map((task) => (
            <View key={task} style={styles.bulletRow}>
              <MaterialCommunityIcons name="check-circle" size={17} color={Colors.emerald} />
              <Text style={styles.bulletText}>{task}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.sectionTitle}>How DoorbellDost Works</Text>
        <View style={styles.infoBox}>
          {service.howItWorks.map((step, idx) => (
            <View key={step} style={styles.bulletRow}>
              <View style={styles.stepNum}>
                <Text style={styles.stepNumText}>{idx + 1}</Text>
              </View>
              <Text style={styles.bulletText}>{step}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <View>
          <Text style={styles.footerPrice}>₹{computedPrice}</Text>
          <Text style={styles.footerSub}>{duration} mins • Taxes included</Text>
        </View>
        <Pressable onPress={handleAddAndGo} style={styles.ctaBtn}>
          <Text style={styles.ctaBtnText}>Add & Checkout</Text>
          <MaterialCommunityIcons name="arrow-right" size={18} color={Colors.white} />
        </Pressable>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.canvas },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  ratingText: { fontSize: 12, fontFamily: Fonts.bold, color: Colors.white },
  scrollContent: { padding: 16, paddingBottom: 100 },
  heroCard: {
    flexDirection: 'row',
    gap: 14,
    backgroundColor: Colors.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 18,
  },
  heroIcon: {
    width: 72,
    height: 72,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: Colors.emeraldSoft,
  },
  heroImg: { width: '100%', height: '100%' },
  heroName: { fontSize: 18, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  heroTagline: { fontSize: 12.5, fontFamily: Fonts.regular, color: Colors.textSecondary, marginTop: 3 },
  heroMeta: { fontSize: 11, fontFamily: Fonts.bold, color: Colors.emerald, marginTop: 6 },
  sectionTitle: { fontSize: 15, fontFamily: Fonts.bold, color: Colors.textPrimary, marginBottom: 10, marginTop: 8 },
  rowWrap: { flexDirection: 'row', gap: 10, marginBottom: 14, flexWrap: 'wrap' },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: { backgroundColor: Colors.emeraldSoft, borderColor: Colors.emerald },
  chipText: { fontSize: 13, fontFamily: Fonts.semiBold, color: Colors.textSecondary },
  chipTextActive: { color: Colors.emerald, fontFamily: Fonts.bold },
  subBox: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 14,
    gap: 8,
  },
  subLabel: { fontSize: 12, fontFamily: Fonts.bold, color: Colors.textSecondary },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  slotRowActive: { backgroundColor: Colors.emeraldSoft },
  slotText: { fontSize: 13, fontFamily: Fonts.regular, color: Colors.textPrimary },
  daysRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  dayPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: Colors.canvas,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
  },
  dayPillActive: { backgroundColor: Colors.emerald, borderColor: Colors.emerald },
  dayText: { fontSize: 12, fontFamily: Fonts.bold, color: Colors.textSecondary },
  cardList: { gap: 8, marginBottom: 14 },
  addonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  addonRowActive: { borderColor: Colors.emerald, backgroundColor: Colors.emeraldSoft },
  addonName: { fontSize: 13, fontFamily: Fonts.bold, color: Colors.textPrimary },
  addonMeta: { fontSize: 11, fontFamily: Fonts.regular, color: Colors.textMuted, marginTop: 2 },
  addonPrice: { fontSize: 14, fontFamily: Fonts.bold, color: Colors.primary },
  infoBox: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 10,
    marginBottom: 14,
  },
  bulletRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bulletText: { flex: 1, fontSize: 13, fontFamily: Fonts.regular, color: Colors.textSecondary, lineHeight: 19 },
  stepNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: { fontSize: 12, fontFamily: Fonts.extraBold, color: Colors.primaryDark },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  footerPrice: { fontSize: 20, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  footerSub: { fontSize: 11, fontFamily: Fonts.regular, color: Colors.textMuted },
  ctaBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ctaBtnText: { color: Colors.white, fontSize: 14, fontFamily: Fonts.bold },
});
