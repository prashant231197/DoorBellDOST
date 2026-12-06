import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { HeroImage, ServiceImages } from '../assets/serviceImages';
import { useApp } from '../context/AppContext';
import { AVAILABLE_COUPONS, PAYMENT_METHODS, SCHEDULE_SLOTS } from '../data/mockData';
import { Colors, Shadows } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { RootStackParamList } from './HomeScreen';

const EXCLUDED_TASKS = [
  'Dry wiping of high ceiling walls',
  'Complete wardrobe interior organization',
  'Heavy furniture shifting or exterior facade wash',
];

export const CartCheckoutScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {
    user,
    cart,
    updateCartItemDuration,
    removeFromCart,
    selectedAddress,
    hasPass,
    passVisitsRemaining,
    walletBalance,
    useWalletInCheckout,
    setUseWalletInCheckout,
    appliedCoupon,
    applyCouponCode,
    removeCoupon,
    selectedScheduleSlot,
    setSelectedScheduleSlot,
    placeBooking,
  } = useApp();

  const [selectedPaymentId, setSelectedPaymentId] = useState(PAYMENT_METHODS[0].id);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Modals matching screenshots: Schedule, Coupons, About service, Bill details
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [couponModalOpen, setCouponModalOpen] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [couponFeedback, setCouponFeedback] = useState('');
  const [aboutModalOpen, setAboutModalOpen] = useState(false);
  const [aboutIndex, setAboutIndex] = useState(0);

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice, 0),
    [cart]
  );
  const originalTotal = useMemo(
    () =>
      cart.reduce(
        (sum, item) => sum + Math.round(item.service.originalPrice * (item.durationMinutes / 60)),
        0
      ),
    [cart]
  );

  const passDiscount =
    hasPass && passVisitsRemaining > 0 ? Math.round(subtotal * 0.2) : 0;

  const couponDiscount = useMemo(() => {
    if (!appliedCoupon || subtotal < appliedCoupon.minOrder) return 0;
    return appliedCoupon.flatDiscount
      ? appliedCoupon.flatDiscount
      : Math.round((subtotal * (appliedCoupon.discountPct || 0)) / 100);
  }, [appliedCoupon, subtotal]);

  const totalDiscount = Math.min(subtotal, passDiscount + couponDiscount);
  const serviceFee = cart.length > 0 ? 5 : 0;
  const gstFee = Math.round((subtotal - totalDiscount + serviceFee) * 0.05 * 100) / 100;
  const grossPayable = Math.max(0, subtotal - totalDiscount + serviceFee + gstFee);
  const walletUsed = useWalletInCheckout ? Math.min(walletBalance, grossPayable) : 0;
  const finalAmount = Math.max(0, Math.round((grossPayable - walletUsed) * 100) / 100);
  const totalSaved = Math.max(0, Math.round(originalTotal - subtotal + totalDiscount));

  const handleApplyCoupon = (codeOverride?: string) => {
    const code = (codeOverride ?? couponInput).trim();
    if (!code) return;
    const res = applyCouponCode(code, subtotal);
    setCouponFeedback(res.message);
    if (res.ok) {
      setCouponInput('');
      setCouponModalOpen(false);
    }
  };

  const handleConfirm = async () => {
    const method =
      PAYMENT_METHODS.find((p) => p.id === selectedPaymentId)?.name ?? 'Google Pay (UPI)';
    setError('');
    setSubmitting(true);
    try {
      const booking = await placeBooking(method);
      if (booking) {
        navigation.replace('LiveTracking');
      } else {
        setError('Unable to place order. Please add at least one service.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place booking.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeAboutItem = cart[aboutIndex] ?? cart[0];

  return (
    <SafeAreaView style={styles.container}>
      {/* Clean 2D Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => {
            if (navigation.canGoBack()) {
              navigation.goBack();
            } else {
              navigation.navigate('Tabs' as never);
            }
          }}
          hitSlop={8}
          style={styles.backBtn}
        >
          <MaterialCommunityIcons name="arrow-left" size={22} color={Colors.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>Checkout</Text>
        {cart.length > 0 ? (
          <Pressable
            onPress={() => {
              setAboutIndex(0);
              setAboutModalOpen(true);
            }}
            style={styles.aboutTopPill}
          >
            <MaterialCommunityIcons name="information-outline" size={15} color={Colors.emerald} />
            <Text style={styles.aboutTopText}>Service Scope</Text>
          </Pressable>
        ) : (
          <View style={{ width: 36 }} />
        )}
      </View>

      {cart.length === 0 ? (
        <View style={styles.emptyBox}>
          <MaterialCommunityIcons name="cart-outline" size={56} color={Colors.primaryBorder} />
          <Text style={styles.emptyTitle}>Your DoorbellDost Cart is Empty</Text>
          <Text style={styles.emptySub}>Add any house help service to book a verified partner.</Text>
          <Pressable onPress={() => navigation.goBack()} style={styles.browseBtn}>
            <Text style={styles.browseBtnText}>Browse Services</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* Schedule + Cart Items Card matching Screenshot 6 */}
            <View style={styles.card}>
              <View style={styles.scheduleBar}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.scheduleSub}>Schedule your services</Text>
                  <Text style={styles.scheduleValue}>
                    {selectedScheduleSlot || 'Instant (15-min arrival)'}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setScheduleModalOpen(true)}
                  style={styles.scheduleBtn}
                >
                  <Text style={styles.scheduleBtnText}>
                    {selectedScheduleSlot ? 'Change' : 'Schedule'}
                  </Text>
                </Pressable>
              </View>

              {cart.map((item, idx) => {
                const origItemPrice = Math.round(
                  item.service.originalPrice * (item.durationMinutes / 60)
                );
                return (
                  <View key={item.id} style={styles.cartRow}>
                    <Pressable
                      onPress={() => {
                        setAboutIndex(idx);
                        setAboutModalOpen(true);
                      }}
                      style={styles.cartItemLeft}
                    >
                      <Image
                        source={ServiceImages[item.service.id] ?? HeroImage}
                        style={styles.itemThumb}
                        resizeMode="cover"
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemTitle}>{item.service.shortName}</Text>
                        <View style={styles.pricePairRow}>
                          <Text style={styles.itemOrigPrice}>₹{origItemPrice}</Text>
                          <Text style={styles.itemPrice}>₹{item.unitPrice}</Text>
                        </View>
                        <Text style={styles.scopeLink}>About service ›</Text>
                      </View>
                    </Pressable>

                    <View style={styles.stepperCol}>
                      <View style={styles.durationStepper}>
                        <Pressable
                          onPress={() => updateCartItemDuration(item.id, -30)}
                          hitSlop={6}
                          style={styles.stepIconBtn}
                        >
                          <MaterialCommunityIcons name="minus" size={16} color={Colors.emerald} />
                        </Pressable>
                        <View style={styles.stepCenter}>
                          <Text style={styles.stepMinsNum}>{item.durationMinutes}</Text>
                          <Text style={styles.stepMinsLabel}>mins</Text>
                        </View>
                        <Pressable
                          onPress={() => updateCartItemDuration(item.id, 30)}
                          hitSlop={6}
                          style={styles.stepIconBtn}
                        >
                          <MaterialCommunityIcons name="plus" size={16} color={Colors.emerald} />
                        </Pressable>
                      </View>
                      <Pressable onPress={() => removeFromCart(item.id)}>
                        <Text style={styles.removeLink}>Remove</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}

              <Text style={styles.slotNote}>
                Time slot may change based on professional's availability & service(s) booked.
              </Text>
            </View>

            {/* See all coupons row matching Screenshot 6 */}
            <Pressable
              onPress={() => {
                setCouponFeedback('');
                setCouponModalOpen(true);
              }}
              style={[styles.card, styles.couponRow]}
            >
              <View style={styles.rowGap}>
                <View style={styles.couponBadge}>
                  <MaterialCommunityIcons name="brightness-percent" size={18} color={Colors.emerald} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.couponTitle}>
                    {appliedCoupon ? `Coupon ${appliedCoupon.code} applied` : 'See all coupons'}
                  </Text>
                  {appliedCoupon ? (
                    <Text style={styles.couponSub}>Saving ₹{couponDiscount} on this order</Text>
                  ) : null}
                </View>
              </View>
              {appliedCoupon ? (
                <Pressable onPress={removeCoupon}>
                  <Text style={styles.removeCouponText}>Remove</Text>
                </Pressable>
              ) : (
                <MaterialCommunityIcons name="chevron-right" size={20} color={Colors.textSecondary} />
              )}
            </Pressable>

            {/* Contact & Address Summary matching Screenshot 6 */}
            <View style={[styles.card, styles.rowBetween]}>
              <View style={[styles.rowGap, { flex: 1 }]}>
                <View style={styles.iconBoxGreen}>
                  <MaterialCommunityIcons name="map-marker-outline" size={20} color={Colors.emerald} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardHeading}>
                    {user?.name || 'Member'} • {selectedAddress?.label || 'Home'}
                  </Text>
                  <Text style={styles.addrText} numberOfLines={2}>
                    {selectedAddress
                      ? `${selectedAddress.line1}, ${selectedAddress.area}, ${selectedAddress.city}`
                      : 'Saket, New Delhi'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Wallet Toggle */}
            <View style={[styles.card, styles.rowBetween]}>
              <View style={styles.rowGap}>
                <View style={styles.iconBoxOrange}>
                  <MaterialCommunityIcons name="wallet-outline" size={20} color={Colors.primary} />
                </View>
                <View>
                  <Text style={styles.cardHeading}>Use DoorbellDost Wallet</Text>
                  <Text style={styles.walletSub}>Available balance: ₹{walletBalance}</Text>
                </View>
              </View>
              <Switch
                value={useWalletInCheckout}
                onValueChange={setUseWalletInCheckout}
                trackColor={{ false: Colors.border, true: Colors.primaryBorder }}
                thumbColor={useWalletInCheckout ? Colors.primary : '#F4F4F5'}
              />
            </View>

            {/* Payment Methods */}
            <View style={styles.card}>
              <Text style={styles.cardHeading}>Payment Method</Text>
              {PAYMENT_METHODS.map((pm) => {
                const active = selectedPaymentId === pm.id;
                return (
                  <Pressable
                    key={pm.id}
                    onPress={() => setSelectedPaymentId(pm.id)}
                    style={[styles.payRow, active && styles.payRowActive]}
                  >
                    <View style={[styles.payIconBox, active && styles.payIconBoxActive]}>
                      <MaterialCommunityIcons
                        name={pm.icon as keyof typeof MaterialCommunityIcons.glyphMap}
                        size={19}
                        color={active ? Colors.emerald : Colors.textSecondary}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.payName}>{pm.name}</Text>
                      <Text style={styles.paySub}>{pm.subtitle}</Text>
                    </View>
                    <MaterialCommunityIcons
                      name={active ? 'radiobox-marked' : 'radiobox-blank'}
                      size={20}
                      color={active ? Colors.emerald : Colors.textMuted}
                    />
                  </Pressable>
                );
              })}
            </View>

            {/* Bill details Card matching Screenshot 6 */}
            <View style={styles.card}>
              <Text style={styles.billMainHeading}>Bill details</Text>
              <View style={styles.billSummaryTop}>
                <Text style={styles.billTopAmount}>To pay ₹{finalAmount}</Text>
                {totalSaved > 0 ? (
                  <Text style={styles.savedBlueText}>₹{totalSaved} saved on the total!</Text>
                ) : null}
              </View>

              <View style={styles.billRow}>
                <Text style={styles.billLabel}>Item total</Text>
                <Text style={styles.billVal}>₹{subtotal}</Text>
              </View>
              {passDiscount > 0 ? (
                <View style={styles.billRow}>
                  <Text style={[styles.billLabel, { color: Colors.emerald }]}>
                    DoorbellDost Pass (20% Off)
                  </Text>
                  <Text style={[styles.billVal, { color: Colors.emerald }]}>-₹{passDiscount}</Text>
                </View>
              ) : null}
              {couponDiscount > 0 ? (
                <View style={styles.billRow}>
                  <Text style={[styles.billLabel, { color: Colors.emerald }]}>
                    Coupon ({appliedCoupon?.code})
                  </Text>
                  <Text style={[styles.billVal, { color: Colors.emerald }]}>-₹{couponDiscount}</Text>
                </View>
              ) : null}
              <View style={styles.billRow}>
                <Text style={styles.billLabel}>Professional Service Fee</Text>
                <Text style={styles.billVal}>₹{serviceFee}</Text>
              </View>
              <View style={styles.billRow}>
                <Text style={styles.billLabel}>GST & Service Fees</Text>
                <Text style={styles.billVal}>₹{gstFee}</Text>
              </View>
              {walletUsed > 0 ? (
                <View style={styles.billRow}>
                  <Text style={[styles.billLabel, { color: Colors.primary }]}>Wallet Applied</Text>
                  <Text style={[styles.billVal, { color: Colors.primary }]}>-₹{walletUsed}</Text>
                </View>
              ) : null}
              <View style={[styles.billRow, styles.billTotalRow]}>
                <Text style={styles.billTotalLabel}>To pay</Text>
                <Text style={styles.billTotalVal}>₹{finalAmount}</Text>
              </View>
            </View>

            {error ? <Text style={styles.errorText}>{error}</Text> : null}
          </ScrollView>

          <View style={styles.footer}>
            <View>
              <Text style={styles.footerAmount}>₹{finalAmount}</Text>
              <Text style={styles.footerSub}>All taxes included</Text>
            </View>
            <Pressable onPress={handleConfirm} disabled={submitting} style={styles.payBtn}>
              {submitting ? (
                <ActivityIndicator color={Colors.white} />
              ) : (
                <>
                  <Text style={styles.payBtnText}>Place Order</Text>
                  <MaterialCommunityIcons name="check-circle" size={18} color={Colors.white} />
                </>
              )}
            </Pressable>
          </View>
        </>
      )}

      {/* Schedule Slot Modal */}
      <Modal visible={scheduleModalOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Choose arrival time</Text>
              <Pressable onPress={() => setScheduleModalOpen(false)}>
                <MaterialCommunityIcons name="close" size={22} color={Colors.textPrimary} />
              </Pressable>
            </View>

            <Pressable
              onPress={() => {
                setSelectedScheduleSlot(null);
                setScheduleModalOpen(false);
              }}
              style={[styles.slotOption, !selectedScheduleSlot && styles.slotOptionActive]}
            >
              <MaterialCommunityIcons
                name={!selectedScheduleSlot ? 'radiobox-marked' : 'radiobox-blank'}
                size={20}
                color={!selectedScheduleSlot ? Colors.emerald : Colors.textMuted}
              />
              <Text style={styles.slotOptionText}>Instant (Arrives in 15 mins)</Text>
            </Pressable>

            {SCHEDULE_SLOTS.map((slot) => {
              const active = selectedScheduleSlot === slot;
              return (
                <Pressable
                  key={slot}
                  onPress={() => {
                    setSelectedScheduleSlot(slot);
                    setScheduleModalOpen(false);
                  }}
                  style={[styles.slotOption, active && styles.slotOptionActive]}
                >
                  <MaterialCommunityIcons
                    name={active ? 'radiobox-marked' : 'radiobox-blank'}
                    size={20}
                    color={active ? Colors.emerald : Colors.textMuted}
                  />
                  <Text style={styles.slotOptionText}>{slot}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </Modal>

      {/* Apply Coupon Modal matching Screenshot 4 */}
      <Modal visible={couponModalOpen} transparent animationType="slide">
        <SafeAreaView style={styles.couponScreen}>
          <View style={styles.header}>
            <Pressable onPress={() => setCouponModalOpen(false)} style={styles.backBtn}>
              <MaterialCommunityIcons name="arrow-left" size={22} color={Colors.textPrimary} />
            </Pressable>
            <Text style={styles.headerTitle}>Apply coupon</Text>
            <View style={{ width: 36 }} />
          </View>

          <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
            <View style={styles.couponInputBox}>
              <TextInput
                value={couponInput}
                onChangeText={setCouponInput}
                placeholder="Type coupon code here"
                placeholderTextColor={Colors.textMuted}
                autoCapitalize="characters"
                style={styles.couponTextInput}
              />
              <Pressable
                onPress={() => handleApplyCoupon()}
                style={[
                  styles.couponApplyBtn,
                  couponInput.trim().length > 0 && { backgroundColor: Colors.emerald },
                ]}
              >
                <Text style={styles.couponApplyText}>Apply</Text>
              </Pressable>
            </View>

            {couponFeedback ? <Text style={styles.couponFeedback}>{couponFeedback}</Text> : null}

            <Text style={styles.availHeading}>Available coupons</Text>

            {AVAILABLE_COUPONS.map((c) => {
              const eligible = subtotal >= c.minOrder;
              const isApplied = appliedCoupon?.code === c.code;
              return (
                <View key={c.code} style={[styles.couponCard, isApplied && styles.couponCardActive]}>
                  <View style={styles.couponTicketIcon}>
                    <MaterialCommunityIcons name="ticket-percent-outline" size={22} color={Colors.emerald} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.couponCodeText}>{c.code}</Text>
                    <Text style={styles.couponCardTitle}>{c.title}</Text>
                    <Text style={styles.couponCardDesc}>{c.description}</Text>
                  </View>
                  <Pressable
                    onPress={() => handleApplyCoupon(c.code)}
                    disabled={!eligible || isApplied}
                    style={[
                      styles.couponCardBtn,
                      (!eligible || isApplied) && { opacity: 0.5 },
                    ]}
                  >
                    <Text style={styles.couponCardBtnText}>
                      {isApplied ? 'Applied' : 'Apply'}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* About Your Service Modal matching Screenshot 3 */}
      <Modal visible={aboutModalOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { maxHeight: '85%' }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.aboutHeading}>About your service</Text>
              <Pressable onPress={() => setAboutModalOpen(false)}>
                <MaterialCommunityIcons name="close" size={22} color={Colors.textPrimary} />
              </Pressable>
            </View>
            <Text style={styles.aboutSub}>
              Our professionals will adhere to the following scope of your selected services
            </Text>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {cart.map((item, idx) => {
                const active = idx === aboutIndex;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setAboutIndex(idx)}
                    style={[styles.scopeChip, active && styles.scopeChipActive]}
                  >
                    <Image
                      source={ServiceImages[item.service.id] ?? HeroImage}
                      style={styles.scopeChipImg}
                      resizeMode="cover"
                    />
                    <Text style={styles.scopeChipText}>{item.service.shortName}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {activeAboutItem ? (
              <ScrollView style={{ marginTop: 8 }} showsVerticalScrollIndicator={false}>
                <Text style={styles.scopeSectionTitle}>Included in service</Text>
                {activeAboutItem.service.includedTasks.map((t) => (
                  <View key={t} style={styles.scopeRow}>
                    <MaterialCommunityIcons name="check" size={18} color={Colors.emerald} />
                    <Text style={styles.scopeText}>{t}</Text>
                  </View>
                ))}

                <Text style={[styles.scopeSectionTitle, { marginTop: 14 }]}>Excluded</Text>
                {EXCLUDED_TASKS.map((ex) => (
                  <View key={ex} style={styles.scopeRow}>
                    <MaterialCommunityIcons name="close" size={18} color={Colors.danger} />
                    <Text style={styles.scopeText}>{ex}</Text>
                  </View>
                ))}
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F7F7' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 17, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  aboutTopPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.emeraldSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  aboutTopText: { fontSize: 11.5, fontFamily: Fonts.bold, color: Colors.emerald },
  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyTitle: { fontSize: 18, fontFamily: Fonts.bold, color: Colors.textPrimary, marginTop: 14 },
  emptySub: { fontSize: 13, fontFamily: Fonts.regular, color: Colors.textSecondary, marginTop: 6, textAlign: 'center' },
  browseBtn: {
    marginTop: 18,
    backgroundColor: Colors.primary,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 12,
  },
  browseBtnText: { color: Colors.white, fontFamily: Fonts.bold },
  scrollContent: { padding: 14, gap: 12, paddingBottom: 110 },
  card: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E8ECEF',
    gap: 10,
  },
  scheduleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  scheduleSub: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary },
  scheduleValue: { fontSize: 14, fontFamily: Fonts.bold, color: Colors.textPrimary, marginTop: 1 },
  scheduleBtn: {
    backgroundColor: Colors.emerald,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
  },
  scheduleBtnText: { color: Colors.white, fontSize: 13, fontFamily: Fonts.bold },
  cartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 6,
  },
  cartItemLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemThumb: { width: 52, height: 52, borderRadius: 12, backgroundColor: Colors.tileBg },
  itemTitle: { fontSize: 14, fontFamily: Fonts.bold, color: Colors.textPrimary },
  pricePairRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  itemOrigPrice: {
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: Colors.textMuted,
    textDecorationLine: 'line-through',
  },
  itemPrice: { fontSize: 14, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  scopeLink: { fontSize: 11, fontFamily: Fonts.semiBold, color: Colors.emerald, marginTop: 2 },
  stepperCol: { alignItems: 'flex-end', gap: 4 },
  durationStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.emerald,
    backgroundColor: Colors.emeraldSoft,
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 4,
    gap: 8,
  },
  stepIconBtn: { padding: 2 },
  stepCenter: { alignItems: 'center', minWidth: 28 },
  stepMinsNum: { fontSize: 13, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  stepMinsLabel: { fontSize: 9, fontFamily: Fonts.medium, color: Colors.textSecondary },
  removeLink: { fontSize: 11, fontFamily: Fonts.semiBold, color: Colors.danger },
  slotNote: {
    fontSize: 11.5,
    fontFamily: Fonts.regular,
    color: Colors.textMuted,
    textAlign: 'center',
    paddingTop: 6,
  },
  couponRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  couponBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Colors.emeraldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  couponTitle: { fontSize: 14, fontFamily: Fonts.bold, color: Colors.textPrimary },
  couponSub: { fontSize: 11.5, fontFamily: Fonts.medium, color: Colors.emerald },
  removeCouponText: { fontSize: 12.5, fontFamily: Fonts.bold, color: Colors.danger },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBoxGreen: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: Colors.emeraldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxOrange: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeading: { fontSize: 14, fontFamily: Fonts.bold, color: Colors.textPrimary },
  addrText: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary, marginTop: 2 },
  walletSub: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary },
  payRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  payRowActive: { borderColor: Colors.emerald, backgroundColor: Colors.emeraldSoft },
  payIconBox: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payIconBoxActive: { backgroundColor: Colors.white },
  payName: { fontSize: 13.5, fontFamily: Fonts.bold, color: Colors.textPrimary },
  paySub: { fontSize: 11, fontFamily: Fonts.regular, color: Colors.textMuted },
  billMainHeading: { fontSize: 16, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  billSummaryTop: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 10,
    gap: 2,
  },
  billTopAmount: { fontSize: 15, fontFamily: Fonts.bold, color: Colors.textPrimary },
  savedBlueText: { fontSize: 13, fontFamily: Fonts.semiBold, color: Colors.emerald },
  billRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  billLabel: { fontSize: 13, fontFamily: Fonts.regular, color: Colors.textSecondary },
  billVal: { fontSize: 13, fontFamily: Fonts.bold, color: Colors.textPrimary },
  billTotalRow: {
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: 10,
    marginTop: 4,
  },
  billTotalLabel: { fontSize: 15, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  billTotalVal: { fontSize: 16, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  errorText: {
    color: Colors.danger,
    backgroundColor: Colors.dangerLight,
    padding: 10,
    borderRadius: 10,
    fontSize: 12,
    fontFamily: Fonts.medium,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  footerAmount: { fontSize: 19, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  footerSub: { fontSize: 11, fontFamily: Fonts.regular, color: Colors.textMuted },
  payBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  payBtnText: { color: Colors.white, fontSize: 14, fontFamily: Fonts.bold },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    gap: 10,
  },
  sheetHandle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 4,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { fontSize: 17, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  slotOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  slotOptionActive: { borderColor: Colors.emerald, backgroundColor: Colors.emeraldSoft },
  slotOptionText: { fontSize: 13.5, fontFamily: Fonts.semiBold, color: Colors.textPrimary },
  couponScreen: { flex: 1, backgroundColor: Colors.white },
  couponInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 14,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 5,
    backgroundColor: '#FAFAFA',
  },
  couponTextInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: Fonts.medium,
    color: Colors.textPrimary,
  },
  couponApplyBtn: {
    backgroundColor: '#9CA3AF',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
  },
  couponApplyText: { color: Colors.white, fontSize: 13, fontFamily: Fonts.bold },
  couponFeedback: { fontSize: 12.5, fontFamily: Fonts.semiBold, color: Colors.primary },
  availHeading: { fontSize: 14, fontFamily: Fonts.bold, color: Colors.textPrimary, textAlign: 'center' },
  couponCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
  },
  couponCardActive: { borderColor: Colors.emerald, backgroundColor: Colors.emeraldSoft },
  couponTicketIcon: {
    width: 42,
    height: 42,
    borderRadius: 11,
    backgroundColor: Colors.emeraldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  couponCodeText: { fontSize: 13, fontFamily: Fonts.extraBold, color: Colors.emerald },
  couponCardTitle: { fontSize: 13.5, fontFamily: Fonts.bold, color: Colors.textPrimary },
  couponCardDesc: { fontSize: 11.5, fontFamily: Fonts.regular, color: Colors.textSecondary },
  couponCardBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
  },
  couponCardBtnText: { color: Colors.white, fontSize: 12.5, fontFamily: Fonts.bold },
  aboutHeading: { fontSize: 19, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  aboutSub: { fontSize: 12.5, fontFamily: Fonts.regular, color: Colors.textSecondary, lineHeight: 18 },
  scopeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
  },
  scopeChipActive: { borderColor: Colors.textPrimary, borderWidth: 1.5 },
  scopeChipImg: { width: 28, height: 28, borderRadius: 7 },
  scopeChipText: { fontSize: 13, fontFamily: Fonts.bold, color: Colors.textPrimary },
  scopeSectionTitle: { fontSize: 14, fontFamily: Fonts.bold, color: Colors.textPrimary, marginBottom: 8 },
  scopeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 10 },
  scopeText: { flex: 1, fontSize: 13.5, fontFamily: Fonts.regular, color: Colors.textSecondary, lineHeight: 19 },
});
