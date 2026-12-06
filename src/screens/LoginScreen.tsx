import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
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
import { LinearGradient } from 'expo-linear-gradient';
import { BrandLogo3D, LoginIllustration } from '../assets/serviceImages';
import { SUPER_USER_MOBILE } from '../config/apiConfig';
import { useApp } from '../context/AppContext';
import { ApiClient } from '../services/apiClient';
import { OtpSessionContext } from '../services/deviceSession';
import { Colors, Shadows } from '../theme/colors';
import { Fonts } from '../theme/typography';

export const LoginScreen: React.FC = () => {
  const { completeAuthSession } = useApp();
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpSession, setOtpSession] = useState<OtpSessionContext | null>(null);
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [error, setError] = useState('');

  const handleSendOtp = async () => {
    const mobile10 = phone.replace(/\D/g, '').slice(-10);
    if (mobile10.length !== 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    setError('');
    setStatusNote('');
    setLoading(true);
    try {
      if (mobile10 === SUPER_USER_MOBILE) {
        const res = await ApiClient.loginSuperUser(mobile10, name.trim() || undefined);
        setStatusNote(`Superuser login: ${res.statusMessage}`);
        await completeAuthSession(res.token, res.user);
        return;
      }

      const res = await ApiClient.sendOtp(mobile10);
      setOtpSession({
        mobile: res.mobile,
        deviceId: res.deviceId,
        sid: res.sid,
        tid: res.tid,
        lat: res.lat,
        lng: res.lng,
        token: res.token,
        xswiggyAuth: res.xswiggyAuth,
        xAwsWafToken: res.xAwsWafToken,
        devOtpCode: res.devOtpCode,
        statusMessage: res.statusMessage,
      });
      setOtpSent(true);
      const otpBadge = res.devOtpCode ? `OTP: ${res.devOtpCode}` : `OTP sent to +91 ${res.mobile}`;
      const sidPreview = res.sid ? `${res.sid.slice(0, 10)}…` : 'ready';
      setStatusNote(
        `${otpBadge} • sid ${sidPreview} • loc (${res.lat.toFixed(3)}, ${res.lng.toFixed(3)})`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach swiggy API server.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    if (!otpSession) {
      setError('Session expired. Please request a new OTP.');
      return;
    }
    if (otp.trim().length < 4) {
      setError('Enter the OTP sent to your number.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await ApiClient.verifyOtp(otpSession, otp.trim(), name.trim() || undefined);
      setStatusNote(`Status: ${res.statusMessage}`);
      await completeAuthSession(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.inner}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <LinearGradient
            colors={[Colors.emerald, Colors.emeraldDark]}
            style={styles.heroBanner}
          >
            {/* Decorative Orange Ambient Glow */}
            <View style={styles.glowCircle} />

            {/* 3D swiggy Logo */}
            <View style={[styles.logoFrame, Shadows.floating]}>
              <Image source={BrandLogo3D} style={styles.heroImg} resizeMode="cover" />
            </View>

            <View style={styles.brandWordmark}>
              <Text style={styles.brandDoorbell}>Doorbell</Text>
              <Text style={styles.brandDost}>Dost</Text>
            </View>

            <Text style={styles.brandSubtitle}>
              Trusted house help & home care at your doorstep in 15 minutes
            </Text>

            <View style={styles.trustRow}>
              <View style={styles.trustPillGreen}>
                <MaterialCommunityIcons name="shield-check" size={14} color={Colors.white} />
                <Text style={styles.trustText}>Verified Partners</Text>
              </View>
              <View style={styles.trustPillOrange}>
                <MaterialCommunityIcons name="lightning-bolt" size={14} color={Colors.white} />
                <Text style={styles.trustText}>15-Min Arrival</Text>
              </View>
            </View>
          </LinearGradient>

          <View style={[styles.card, Shadows.card]}>
            {/* Clean Illustration Strip */}
            <View style={styles.illusRow}>
              <Image source={LoginIllustration} style={styles.illusImg} resizeMode="cover" />
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>
                  {otpSent ? 'Verify Your OTP' : 'Sign in or Register'}
                </Text>
                <Text style={styles.cardDesc}>
                  {otpSent
                    ? `Verify OTP for +91 ${phone.replace(/\D/g, '').slice(-10)}`
                    : 'Your profile, wallet & bookings sync automatically.'}
                </Text>
              </View>
            </View>

            {!otpSent ? (
              <>
                <Text style={styles.label}>Full Name (for new profile)</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="Enter your name"
                  placeholderTextColor={Colors.textMuted}
                  style={styles.input}
                />

                <Text style={styles.label}>10-Digit Mobile Number</Text>
                <View style={styles.phoneRow}>
                  <View style={styles.prefixBox}>
                    <Text style={styles.prefixText}>+91</Text>
                  </View>
                  <TextInput
                    value={phone}
                    onChangeText={(val) => setPhone(val.replace(/\D/g, '').slice(0, 10))}
                    keyboardType="phone-pad"
                    maxLength={10}
                    placeholder="9876543210"
                    placeholderTextColor={Colors.textMuted}
                    style={[styles.input, styles.phoneInput]}
                  />
                </View>
              </>
            ) : (
              <>
                <Text style={styles.label}>Enter OTP Code</Text>
                <TextInput
                  value={otp}
                  onChangeText={(val) => setOtp(val.replace(/\D/g, '').slice(0, 6))}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="• • • •"
                  placeholderTextColor={Colors.textMuted}
                  style={[styles.input, styles.otpInput]}
                />
                <View style={styles.otpMetaRow}>
                  <Pressable onPress={() => { setOtpSent(false); setOtp(''); setError(''); }}>
                    <Text style={styles.changeNumberText}>Change number</Text>
                  </Pressable>
                  <Pressable onPress={handleSendOtp} disabled={loading}>
                    <Text style={styles.changeNumberText}>Resend OTP</Text>
                  </Pressable>
                </View>
              </>
            )}

            {statusNote ? <Text style={styles.statusText}>{statusNote}</Text> : null}
            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <Pressable
              onPress={otpSent ? handleVerify : handleSendOtp}
              disabled={loading}
              style={({ pressed }) => [styles.primaryBtn, pressed && styles.primaryBtnPressed]}
            >
              {loading ? (
                <ActivityIndicator color={Colors.white} />
              ) : (
                <>
                  <Text style={styles.primaryBtnText}>
                    {otpSent
                      ? 'Verify & Sign In'
                      : phone.replace(/\D/g, '').slice(-10) === SUPER_USER_MOBILE
                        ? 'Superuser Login (No OTP)'
                        : 'Get OTP'}
                  </Text>
                  <MaterialCommunityIcons name="arrow-right" size={18} color={Colors.white} />
                </>
              )}
            </Pressable>

            <Text style={styles.termsText}>
              By continuing, you agree to swiggy Terms & Hygiene Guarantee Policy.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.canvas },
  inner: { flex: 1 },
  scrollContent: { paddingBottom: 32 },
  heroBanner: {
    paddingTop: 34,
    paddingBottom: 46,
    paddingHorizontal: 24,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  glowCircle: {
    position: 'absolute',
    top: -40,
    right: -40,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: Colors.primaryBright,
    opacity: 0.9,
  },
  logoFrame: {
    width: 82,
    height: 82,
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.45)',
    marginBottom: 12,
  },
  heroImg: { width: '100%', height: '100%' },
  brandWordmark: { flexDirection: 'row', alignItems: 'center' },
  brandDoorbell: {
    fontSize: 28,
    fontFamily: Fonts.extraBold,
    color: Colors.white,
    letterSpacing: -0.3,
  },
  brandDost: {
    fontSize: 28,
    fontFamily: Fonts.extraBold,
    color: '#FDBA74',
    letterSpacing: -0.3,
  },
  brandSubtitle: {
    fontSize: 13,
    fontFamily: Fonts.regular,
    color: 'rgba(255,255,255,0.88)',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
    maxWidth: 290,
  },
  trustRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  trustPillGreen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
  },
  trustPillOrange: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
  },
  trustText: { color: Colors.white, fontSize: 11.5, fontFamily: Fonts.semiBold },
  card: {
    backgroundColor: Colors.surface,
    marginHorizontal: 18,
    marginTop: -24,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  illusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
    backgroundColor: Colors.emeraldSoft,
    padding: 10,
    borderRadius: 16,
  },
  illusImg: {
    width: 68,
    height: 68,
    borderRadius: 12,
    backgroundColor: Colors.white,
  },
  cardTitle: { fontSize: 18, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  cardDesc: {
    fontSize: 11.5,
    fontFamily: Fonts.regular,
    color: Colors.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  label: { fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.textSecondary, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    fontFamily: Fonts.medium,
    color: Colors.textPrimary,
    backgroundColor: Colors.canvas,
    marginBottom: 14,
  },
  phoneRow: { flexDirection: 'row', gap: 8 },
  prefixBox: {
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    paddingHorizontal: 14,
    justifyContent: 'center',
    backgroundColor: Colors.emeraldSoft,
    marginBottom: 14,
  },
  prefixText: { fontSize: 14, fontFamily: Fonts.bold, color: Colors.emerald },
  phoneInput: { flex: 1 },
  otpInput: {
    letterSpacing: 10,
    fontSize: 22,
    fontFamily: Fonts.extraBold,
    textAlign: 'center',
  },
  otpMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  changeNumberText: { color: Colors.emerald, fontSize: 12, fontFamily: Fonts.bold },
  statusText: {
    color: Colors.emeraldDark,
    backgroundColor: Colors.emeraldSoft,
    padding: 10,
    borderRadius: 10,
    fontSize: 11.5,
    fontFamily: Fonts.medium,
    marginBottom: 10,
  },
  errorText: {
    color: Colors.danger,
    backgroundColor: Colors.dangerLight,
    padding: 10,
    borderRadius: 10,
    fontSize: 11.5,
    fontFamily: Fonts.medium,
    marginBottom: 10,
  },
  primaryBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  primaryBtnPressed: { backgroundColor: Colors.primaryDark },
  primaryBtnText: { color: Colors.white, fontSize: 15, fontFamily: Fonts.bold },
  termsText: {
    fontSize: 11,
    fontFamily: Fonts.regular,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 14,
    lineHeight: 16,
  },
});
