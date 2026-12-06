import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { AppHeader } from '../components/AppHeader';
import { API_BASE_URL } from '../config/apiConfig';
import { useApp } from '../context/AppContext';
import { Colors, Shadows } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { BookingRecord } from '../types/app';

export const LiveTrackingScreen: React.FC = () => {
  const navigation = useNavigation();
  const {
    activeBooking,
    bookings,
    refreshLiveBooking,
    startBookingSession,
    completeBookingSession,
    cancelBooking,
    submitBookingRating,
  } = useApp();

  const currentBooking: BookingRecord | undefined = activeBooking ?? bookings[0];
  const [liveOverride, setLiveOverride] = useState<BookingRecord | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [otpError, setOtpError] = useState('');
  const [busy, setBusy] = useState(false);

  const [ratingModalOpen, setRatingModalOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [feedback, setFeedback] = useState('');

  const booking = liveOverride && liveOverride.id === currentBooking?.id ? liveOverride : currentBooking;

  // Real-time Server-Sent Events stream on Web + live DB polling
  useEffect(() => {
    if (!booking?.id) return;
    if (Platform.OS === 'web' && typeof EventSource !== 'undefined') {
      const es = new EventSource(`${API_BASE_URL}/api/bookings/${booking.id}/stream`);
      es.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data) as BookingRecord;
          setLiveOverride(parsed);
        } catch {
          // Ignore malformed event
        }
      };
      return () => es.close();
    }
    const timer = setInterval(() => {
      refreshLiveBooking(booking.id).catch(() => {});
    }, 2500);
    return () => clearInterval(timer);
  }, [booking?.id, refreshLiveBooking]);

  if (!booking) {
    return (
      <SafeAreaView style={styles.container}>
        <AppHeader title="Live Tracking" />
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>No active booking found</Text>
        </View>
      </SafeAreaView>
    );
  }

  const telemetry = booking.telemetry;
  const tripState = telemetry?.tripState ?? (booking.status === 'completed' ? 'completed' : 'assigning');
  const etaMins = Math.max(0, Math.ceil((telemetry?.etaSeconds ?? 0) / 60));
  const etaSecs = telemetry?.etaSeconds ?? 0;
  const distMeters = telemetry?.remainingDistanceMeters ?? 0;
  const progress = telemetry?.progressPct ?? 0;

  const statusHeadline =
    tripState === 'completed'
      ? 'Service Completed!'
      : tripState === 'cancelled'
      ? 'Booking Cancelled'
      : tripState === 'in_progress'
      ? `Session in progress with ${booking.partnerName}`
      : tripState === 'arrived'
      ? `${booking.partnerName} has arrived at your door!`
      : tripState === 'en_route'
      ? `Arriving in ${etaSecs > 60 ? `${etaMins} mins` : `${etaSecs}s`} (${distMeters}m away)`
      : tripState === 'scheduled'
      ? `Scheduled for ${booking.scheduledSlot || 'selected slot'}`
      : 'Assigning nearest DoorbellDost Partner...';

  // Position partner marker smoothly based on server telemetry progress
  const riderLeftPct = `${Math.min(50, Math.round(14 + (progress / 100) * 36))}%`;
  const riderTopPct = `${Math.min(48, Math.round(18 + (progress / 100) * 30))}%`;

  const handleStartSession = async () => {
    setOtpError('');
    setBusy(true);
    try {
      await startBookingSession(booking.id, otpInput.trim());
      setOtpInput('');
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Invalid start OTP');
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteSession = async () => {
    setBusy(true);
    try {
      await completeBookingSession(booking.id);
      setRatingModalOpen(true);
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    setBusy(true);
    try {
      await cancelBooking(booking.id);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitRating = async () => {
    setBusy(true);
    try {
      await submitBookingRating(booking.id, rating, feedback || 'Great service!');
      setRatingModalOpen(false);
      navigation.goBack();
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <AppHeader
        title={`Booking ${booking.id}`}
        subtitle={`${booking.partnerVehicle} • Real-time Telemetry`}
        rightBadge={
          <View style={styles.statusChip}>
            <Text style={styles.statusChipText}>{tripState.replace('_', ' ').toUpperCase()}</Text>
          </View>
        }
      />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Fleet Map Preview */}
        <View style={[styles.mapCard, Shadows.card]}>
          <View style={styles.roadH} />
          <View style={styles.roadV} />

          {/* Orange Arrival Zone */}
          <View style={styles.arrivalCircle}>
            <View style={styles.homePin}>
              <MaterialCommunityIcons name="home" size={20} color={Colors.white} />
            </View>
          </View>

          {tripState !== 'completed' && tripState !== 'cancelled' ? (
            <View
              style={[
                styles.riderMarker,
                { top: riderTopPct as any, left: riderLeftPct as any },
              ]}
            >
              <MaterialCommunityIcons name="moped" size={20} color={Colors.white} />
            </View>
          ) : null}

          <View style={styles.mapLegend}>
            <MaterialCommunityIcons name="map-marker-radius" size={16} color={Colors.primary} />
            <Text style={styles.mapLegendText}>
              {booking.address.line1} ({Number(booking.address.lat ?? 28.5245).toFixed(4)},{' '}
              {Number(booking.address.lng ?? 77.2066).toFixed(4)}) • {progress}% en route
            </Text>
          </View>
        </View>

        {/* Helper Assignment Status Card */}
        {booking.helperAssigned ? (
          <View
            style={[
              styles.card,
              {
                backgroundColor: Colors.emeraldSoft,
                borderColor: '#A7F3D0',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
              },
            ]}
          >
            <MaterialCommunityIcons name="check-decagram" size={22} color={Colors.emerald} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13.5, fontFamily: Fonts.extraBold, color: Colors.emeraldDark }}>
                You have assigned new helper ({booking.partnerName}) will get back soon.
              </Text>
              <Text style={{ fontSize: 11.5, fontFamily: Fonts.regular, color: Colors.textSecondary }}>
                Tracking live to {booking.address.label} ({Number(booking.address.lat ?? 28.5245).toFixed(4)},{' '}
                {Number(booking.address.lng ?? 77.2066).toFixed(4)})
              </Text>
            </View>
          </View>
        ) : null}

        {/* Live Status & Start OTP Card */}
        <View style={[styles.card, Shadows.card]}>
          <Text style={styles.headline}>{statusHeadline}</Text>
          <Text style={styles.subText}>
            {booking.items.map((i) => i.service.name).join(', ')} • {booking.address.area}
          </Text>

          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress}%` }]} />
          </View>

          <View style={styles.otpBanner}>
            <View style={{ flex: 1 }}>
              <Text style={styles.otpLabel}>START SESSION OTP</Text>
              <Text style={styles.otpSub}>Share with {booking.partnerName} at doorstep</Text>
            </View>
            <View style={styles.otpDigits}>
              <Text style={styles.otpDigitsText}>{booking.startOtp}</Text>
            </View>
          </View>
        </View>

        {/* Partner Info */}
        <View style={[styles.card, Shadows.card]}>
          <View style={styles.partnerRow}>
            <View style={styles.avatar}>
              <MaterialCommunityIcons name="account-check" size={26} color={Colors.emerald} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.partnerName}>{booking.partnerName}</Text>
              <Text style={styles.partnerMeta}>
                ★ {booking.partnerRating} • Verified Partner • {booking.partnerVehicle}
              </Text>
            </View>
            <View style={styles.callBadge}>
              <MaterialCommunityIcons name="phone-outline" size={19} color={Colors.white} />
            </View>
          </View>
        </View>

        {/* Real Session Controls driven by Database State */}
        {tripState === 'arrived' ? (
          <View style={[styles.card, Shadows.card]}>
            <Text style={styles.verifyHeading}>Confirm Partner Arrival (Start OTP)</Text>
            <View style={styles.otpVerifyRow}>
              <TextInput
                value={otpInput}
                onChangeText={setOtpInput}
                keyboardType="number-pad"
                maxLength={4}
                placeholder={`Enter ${booking.startOtp}`}
                placeholderTextColor={Colors.textMuted}
                style={styles.otpVerifyInput}
              />
              <Pressable onPress={handleStartSession} disabled={busy} style={styles.startBtn}>
                {busy ? (
                  <ActivityIndicator color={Colors.white} />
                ) : (
                  <Text style={styles.startBtnText}>Start Job</Text>
                )}
              </Pressable>
            </View>
            {otpError ? <Text style={styles.errText}>{otpError}</Text> : null}
          </View>
        ) : null}

        {tripState === 'in_progress' ? (
          <Pressable onPress={handleCompleteSession} disabled={busy} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>Mark Job Complete & Rate Partner</Text>
          </Pressable>
        ) : null}

        {booking.status === 'live' || booking.status === 'upcoming' ? (
          <Pressable onPress={handleCancel} disabled={busy} style={styles.cancelBtn}>
            <Text style={styles.cancelBtnText}>Cancel Booking</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {/* Rating Modal */}
      <Modal visible={ratingModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Rate {booking.partnerName}</Text>
            <Text style={styles.modalSub}>How was your DoorbellDost session?</Text>
            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <Pressable key={star} onPress={() => setRating(star)}>
                  <MaterialCommunityIcons
                    name={star <= rating ? 'star' : 'star-outline'}
                    size={36}
                    color={Colors.starHighlight}
                  />
                </Pressable>
              ))}
            </View>
            <TextInput
              value={feedback}
              onChangeText={setFeedback}
              placeholder="Share optional feedback..."
              placeholderTextColor={Colors.textMuted}
              style={styles.feedbackInput}
              multiline
            />
            <Pressable onPress={handleSubmitRating} disabled={busy} style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>Submit Review</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.canvas },
  statusChip: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  statusChipText: { fontSize: 10, fontFamily: Fonts.extraBold, color: Colors.white },
  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 16, fontFamily: Fonts.semiBold, color: Colors.textSecondary },
  scrollContent: { padding: 16, gap: 14 },
  mapCard: {
    height: 220,
    backgroundColor: Colors.emeraldSoft,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roadH: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '52%',
    height: 16,
    backgroundColor: Colors.white,
  },
  roadV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '52%',
    width: 16,
    backgroundColor: Colors.white,
  },
  arrivalCircle: {
    width: 108,
    height: 108,
    borderRadius: 54,
    backgroundColor: 'rgba(249, 115, 22, 0.16)',
    borderWidth: 2,
    borderColor: 'rgba(249, 115, 22, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  homePin: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  riderMarker: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.emeraldDark,
    borderWidth: 2,
    borderColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapLegend: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mapLegendText: { fontSize: 11, fontFamily: Fonts.semiBold, color: Colors.textPrimary, flex: 1 },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 10,
  },
  headline: { fontSize: 17, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  subText: { fontSize: 12.5, fontFamily: Fonts.regular, color: Colors.textSecondary },
  progressTrack: {
    height: 6,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: Colors.primary },
  otpBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.emeraldSoft,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  otpLabel: { fontSize: 11, fontFamily: Fonts.extraBold, color: Colors.emerald },
  otpSub: { fontSize: 11, fontFamily: Fonts.regular, color: Colors.textSecondary, marginTop: 2 },
  otpDigits: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  otpDigitsText: { color: Colors.white, fontSize: 17, fontFamily: Fonts.extraBold, letterSpacing: 3 },
  partnerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.emeraldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  partnerName: { fontSize: 15, fontFamily: Fonts.bold, color: Colors.textPrimary },
  partnerMeta: { fontSize: 11.5, fontFamily: Fonts.regular, color: Colors.textSecondary, marginTop: 2 },
  callBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.emerald,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifyHeading: { fontSize: 14, fontFamily: Fonts.bold, color: Colors.textPrimary },
  otpVerifyRow: { flexDirection: 'row', gap: 10 },
  otpVerifyInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    fontFamily: Fonts.bold,
    color: Colors.textPrimary,
  },
  startBtn: {
    backgroundColor: Colors.emerald,
    paddingHorizontal: 18,
    borderRadius: 12,
    justifyContent: 'center',
  },
  startBtnText: { color: Colors.white, fontSize: 13, fontFamily: Fonts.bold },
  errText: { color: Colors.danger, fontSize: 12, fontFamily: Fonts.medium },
  primaryBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryBtnText: { color: Colors.white, fontSize: 14, fontFamily: Fonts.bold },
  cancelBtn: {
    backgroundColor: Colors.dangerLight,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
  },
  cancelBtnText: { color: Colors.danger, fontSize: 14, fontFamily: Fonts.bold },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 20,
    gap: 12,
  },
  modalTitle: { fontSize: 18, fontFamily: Fonts.extraBold, color: Colors.textPrimary, textAlign: 'center' },
  modalSub: { fontSize: 13, fontFamily: Fonts.regular, color: Colors.textSecondary, textAlign: 'center' },
  starsRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginVertical: 4 },
  feedbackInput: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: 12,
    minHeight: 72,
    textAlignVertical: 'top',
    fontFamily: Fonts.regular,
    color: Colors.textPrimary,
  },
});
