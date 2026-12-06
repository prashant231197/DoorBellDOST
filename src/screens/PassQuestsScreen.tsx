import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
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
import { useNavigation } from '@react-navigation/native';
import { BrandLogo3D, Ui3dIcons } from '../assets/serviceImages';
import { useApp } from '../context/AppContext';
import { Colors, Shadows } from '../theme/colors';
import { Fonts } from '../theme/typography';

const PRESET_AMOUNTS = [
  { amount: 250, bonus: 12.5 },
  { amount: 500, bonus: 25 },
  { amount: 1000, bonus: 50 },
];

export const PassQuestsScreen: React.FC = () => {
  const navigation = useNavigation();
  const {
    user,
    hasPass,
    passVisitsRemaining,
    activatePass,
    quests,
    claimQuestReward,
    walletBalance,
    walletTransactions,
    topupWallet,
  } = useApp();

  const [amountInput, setAmountInput] = useState('250');
  const [referralCopied, setReferralCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [topupNote, setTopupNote] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);

  const numericAmount = useMemo(() => {
    const n = Number(amountInput.replace(/\D/g, ''));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [amountInput]);

  const bonusAmount = numericAmount >= 250 ? Math.round(numericAmount * 0.05 * 100) / 100 : 0;
  const totalReceive = Math.round((numericAmount + bonusAmount) * 100) / 100;

  const handleAddMoney = async () => {
    if (numericAmount <= 0) return;
    setBusy(true);
    setTopupNote('');
    try {
      const res = await topupWallet(numericAmount);
      setTopupNote(
        res.bonus > 0
          ? `Added ₹${res.added} (includes ₹${res.bonus} 5% bonus) to wallet!`
          : `Added ₹${res.added} to wallet!`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleActivate = async () => {
    setBusy(true);
    try {
      await activatePass();
    } finally {
      setBusy(false);
    }
  };

  const handleClaim = async (questId: string) => {
    setBusy(true);
    try {
      await claimQuestReward(questId);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Emerald Top Banner matching Screenshot 1 (Pronto MONEY -> DoorbellDost MONEY) */}
        <LinearGradient colors={[Colors.emerald, Colors.emeraldDark]} style={styles.moneyBanner}>
          <View style={styles.bannerTopRow}>
            <Pressable
              onPress={() => {
                if (navigation.canGoBack()) {
                  navigation.goBack();
                } else {
                  (navigation as any).navigate('Home');
                }
              }}
              hitSlop={8}
              style={styles.circleBtn}
            >
              <MaterialCommunityIcons name="chevron-left" size={22} color={Colors.white} />
            </Pressable>
            <Pressable onPress={() => setHelpOpen(true)} style={styles.circleBtn}>
              <MaterialCommunityIcons name="help" size={18} color={Colors.white} />
            </Pressable>
          </View>

          <Text style={styles.bannerBrand}>DoorbellDost</Text>
          <Text style={styles.bannerMoney}>MONEY</Text>
        </LinearGradient>

        <View style={styles.bodyPad}>
          {/* Wallet Balance Card overlapping banner */}
          <View style={[styles.walletCard, Shadows.card]}>
            <View style={styles.balanceLabelRow}>
              <Text style={styles.balanceLabel}>Wallet Balance</Text>
              <Pressable onPress={() => setHelpOpen(true)}>
                <MaterialCommunityIcons name="information-outline" size={16} color={Colors.textMuted} />
              </Pressable>
            </View>

            <Text style={styles.balanceValue}>₹{walletBalance}</Text>

            <Text style={styles.balanceSub}>
              {walletBalance < 100
                ? 'Your balance is low. Add money to enjoy instant checkout & coin benefits'
                : 'Use your wallet balance directly at checkout for one-tap booking'}
            </Text>

            {/* Offer Banner (Orange + Emerald) */}
            <LinearGradient
              colors={[Colors.primary, Colors.primaryDark]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.offerBanner}
            >
              <View style={styles.offerBadge}>
                <Text style={styles.offerBadgeSmall}>DoorbellDost</Text>
                <Text style={styles.offerBadgeBig}>OFFER</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.offerTitle}>Get 5% Extra!</Text>
                <Text style={styles.offerSub}>On adding ₹250 or more</Text>
              </View>
            </LinearGradient>
          </View>

          {/* Add Money Card matching Screenshot 1 */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Add money</Text>

            <View style={styles.amountInputBox}>
              <Text style={styles.rupeePrefix}>₹</Text>
              <TextInput
                value={amountInput}
                onChangeText={(val) => setAmountInput(val.replace(/\D/g, '').slice(0, 5))}
                keyboardType="number-pad"
                placeholder="250"
                placeholderTextColor={Colors.textMuted}
                style={styles.amountInput}
              />
            </View>

            {numericAmount > 0 ? (
              <Text style={styles.receiveHint}>
                You will get ₹{totalReceive} in the wallet!
              </Text>
            ) : null}

            <View style={styles.presetRow}>
              {PRESET_AMOUNTS.map((p) => {
                const selected = numericAmount === p.amount;
                return (
                  <Pressable
                    key={p.amount}
                    onPress={() => setAmountInput(String(p.amount))}
                    style={[styles.presetCard, selected && styles.presetCardActive]}
                  >
                    <Text style={styles.presetAmtText}>₹{p.amount}</Text>
                    <View style={styles.bonusPill}>
                      <Text style={styles.bonusPillText}>+₹{p.bonus}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {topupNote ? <Text style={styles.topupSuccess}>{topupNote}</Text> : null}

            <Pressable
              onPress={handleAddMoney}
              disabled={busy || numericAmount <= 0}
              style={[styles.addMoneyBtn, numericAmount <= 0 && { opacity: 0.5 }]}
            >
              {busy ? (
                <ActivityIndicator color={Colors.white} />
              ) : (
                <Text style={styles.addMoneyBtnText}>
                  Add ₹{numericAmount || 0} to wallet
                </Text>
              )}
            </Pressable>
          </View>

          {/* DoorbellDost Pass Card */}
          <LinearGradient
            colors={[Colors.emeraldDark, '#0B3B24']}
            style={styles.passCard}
          >
            <View style={styles.passRow}>
              <View style={styles.passBadge}>
                <Image source={BrandLogo3D} style={styles.miniLogo} resizeMode="cover" />
                <Text style={styles.passBadgeText}>DOORBELLDOST PASS</Text>
              </View>
              {hasPass ? (
                <View style={styles.activePill}>
                  <Text style={styles.activePillText}>{passVisitsRemaining} visits left</Text>
                </View>
              ) : null}
            </View>

            <Text style={styles.passHero}>
              {hasPass ? 'Your DoorbellDost Pass is Active' : 'Unlock 20% Off + 15-Min Priority'}
            </Text>
            <Text style={styles.passSub}>
              8 guaranteed priority visits with DoorbellDost Shield Protection
            </Text>

            {!hasPass ? (
              <Pressable onPress={handleActivate} disabled={busy} style={styles.passBtn}>
                <Text style={styles.passBtnText}>Activate Pass • ₹199 / month</Text>
              </Pressable>
            ) : null}
          </LinearGradient>

          {/* Quests Section */}
          <Text style={styles.sectionTitle}>Rewards & Quests ({quests.length})</Text>
          {quests.map((q) => {
            const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
            return (
              <View key={q.id} style={styles.card}>
                <View style={styles.questTop}>
                  <View style={styles.questIcon}>
                    <MaterialCommunityIcons
                      name={q.unlocked ? 'trophy' : 'lock-open-outline'}
                      size={20}
                      color={Colors.emerald}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.questTitle}>{q.title}</Text>
                    <Text style={styles.questDesc}>{q.description}</Text>
                  </View>
                  <View style={styles.rewardBadge}>
                    <Text style={styles.rewardText}>+₹{q.rewardAmount}</Text>
                  </View>
                </View>

                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${pct}%` }]} />
                </View>

                <View style={styles.questBottom}>
                  <Text style={styles.progressLabel}>
                    Progress: {q.progress}/{q.target}
                  </Text>
                  {q.unlocked ? (
                    <Pressable onPress={() => handleClaim(q.id)} disabled={busy} style={styles.claimBtn}>
                      <Text style={styles.claimBtnText}>Claim ₹{q.rewardAmount}</Text>
                    </Pressable>
                  ) : (
                    <Text style={styles.lockedText}>In progress</Text>
                  )}
                </View>
              </View>
            );
          })}

          {/* Refer & Earn */}
          <View style={styles.referCard}>
            <Image source={Ui3dIcons.gift} style={{ width: 44, height: 44, borderRadius: 11 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.referTitle}>Refer & Earn ₹100</Text>
              <Text style={styles.referDesc}>
                Share {user?.referralCode || 'DOST100'} for ₹100 wallet reward.
              </Text>
            </View>
            <Pressable onPress={() => setReferralCopied(true)} style={styles.copyBtn}>
              <Text style={styles.copyBtnText}>
                {referralCopied ? 'Copied!' : user?.referralCode || 'DOST100'}
              </Text>
            </Pressable>
          </View>

          {walletTransactions.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Recent Wallet Activity</Text>
              {walletTransactions.slice(0, 5).map((tx) => (
                <View key={tx.id} style={styles.txnRow}>
                  <MaterialCommunityIcons
                    name={tx.type === 'debit' ? 'arrow-top-right' : 'arrow-bottom-left'}
                    size={16}
                    color={tx.type === 'debit' ? Colors.danger : Colors.emerald}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.txnDesc}>{tx.description}</Text>
                    <Text style={styles.txnDate}>{new Date(tx.createdAt).toLocaleString()}</Text>
                  </View>
                  <Text
                    style={[
                      styles.txnAmt,
                      { color: tx.type === 'debit' ? Colors.danger : Colors.emerald },
                    ]}
                  >
                    {tx.type === 'debit' ? `-₹${tx.amount}` : `+₹${tx.amount}`}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>

      <Modal visible={helpOpen} transparent animationType="fade">
        <View style={styles.helpBackdrop}>
          <View style={styles.helpCard}>
            <Text style={styles.cardTitle}>About DoorbellDost Money</Text>
            <Text style={styles.balanceSub}>
              Add ₹250 or more to receive 5% extra bonus instantly. Wallet balance can be toggled at
              Checkout to pay for any house help booking.
            </Text>
            <Pressable onPress={() => setHelpOpen(false)} style={styles.addMoneyBtn}>
              <Text style={styles.addMoneyBtnText}>Got it</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F7F7' },
  scrollContent: { paddingBottom: 100 },
  moneyBanner: {
    paddingTop: 14,
    paddingBottom: 56,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  bannerTopRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  circleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerBrand: { fontSize: 16, fontFamily: Fonts.bold, color: Colors.white },
  bannerMoney: {
    fontSize: 32,
    fontFamily: Fonts.extraBold,
    color: Colors.white,
    letterSpacing: 1.5,
    marginTop: 2,
  },
  bodyPad: { paddingHorizontal: 14, marginTop: -36, gap: 14 },
  walletCard: {
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    gap: 8,
  },
  balanceLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  balanceLabel: { fontSize: 14, fontFamily: Fonts.semiBold, color: Colors.textPrimary },
  balanceValue: { fontSize: 34, fontFamily: Fonts.extraBold, color: Colors.emerald },
  balanceSub: {
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 17,
  },
  offerBanner: {
    width: '100%',
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 4,
  },
  offerBadge: {
    width: 56,
    height: 46,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  offerBadgeSmall: { fontSize: 7.5, fontFamily: Fonts.semiBold, color: Colors.white },
  offerBadgeBig: { fontSize: 12, fontFamily: Fonts.extraBold, color: Colors.white },
  offerTitle: { fontSize: 16, fontFamily: Fonts.extraBold, color: Colors.white },
  offerSub: { fontSize: 12, fontFamily: Fonts.medium, color: 'rgba(255,255,255,0.92)' },
  card: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    gap: 12,
  },
  cardTitle: { fontSize: 16, fontFamily: Fonts.bold, color: Colors.textPrimary },
  amountInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 60,
    backgroundColor: '#FAFAFA',
  },
  rupeePrefix: { fontSize: 26, fontFamily: Fonts.extraBold, color: Colors.textPrimary, marginRight: 6 },
  amountInput: {
    flex: 1,
    fontSize: 26,
    fontFamily: Fonts.extraBold,
    color: Colors.textPrimary,
  },
  receiveHint: { fontSize: 12.5, fontFamily: Fonts.medium, color: Colors.emerald },
  presetRow: { flexDirection: 'row', gap: 10 },
  presetCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: Colors.white,
    position: 'relative',
    marginBottom: 8,
  },
  presetCardActive: { borderColor: Colors.emerald, backgroundColor: Colors.emeraldSoft, borderWidth: 1.5 },
  presetAmtText: { fontSize: 14, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  bonusPill: {
    position: 'absolute',
    bottom: -9,
    backgroundColor: Colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  bonusPillText: { color: Colors.white, fontSize: 10, fontFamily: Fonts.extraBold },
  topupSuccess: {
    fontSize: 12.5,
    fontFamily: Fonts.semiBold,
    color: Colors.emeraldDark,
    backgroundColor: Colors.emeraldSoft,
    padding: 10,
    borderRadius: 10,
  },
  addMoneyBtn: {
    backgroundColor: Colors.emerald,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  addMoneyBtnText: { color: Colors.white, fontSize: 15, fontFamily: Fonts.bold },
  passCard: { borderRadius: 16, padding: 16, gap: 8 },
  passRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  passBadge: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  miniLogo: { width: 22, height: 22, borderRadius: 6 },
  passBadgeText: { color: Colors.rewardYellow, fontSize: 11, fontFamily: Fonts.extraBold },
  activePill: { backgroundColor: Colors.primary, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 },
  activePillText: { color: Colors.white, fontSize: 11, fontFamily: Fonts.bold },
  passHero: { color: Colors.white, fontSize: 17, fontFamily: Fonts.extraBold },
  passSub: { color: '#D1FAE5', fontSize: 12, fontFamily: Fonts.regular },
  passBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 11,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  passBtnText: { color: Colors.white, fontSize: 13.5, fontFamily: Fonts.bold },
  sectionTitle: { fontSize: 15.5, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  questTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  questIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: Colors.emeraldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  questTitle: { fontSize: 13.5, fontFamily: Fonts.bold, color: Colors.textPrimary },
  questDesc: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary },
  rewardBadge: {
    backgroundColor: Colors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  rewardText: { fontSize: 12, fontFamily: Fonts.extraBold, color: Colors.primaryDark },
  progressTrack: { height: 6, backgroundColor: Colors.surfaceMuted, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: Colors.primary, borderRadius: 4 },
  questBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressLabel: { fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.textMuted },
  claimBtn: {
    backgroundColor: Colors.emerald,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 9,
  },
  claimBtnText: { color: Colors.white, fontSize: 12, fontFamily: Fonts.bold },
  lockedText: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textMuted },
  referCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.primaryLight,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
  },
  referTitle: { fontSize: 14.5, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  referDesc: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary },
  copyBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
  },
  copyBtnText: { color: Colors.white, fontSize: 12, fontFamily: Fonts.extraBold },
  txnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: 9,
  },
  txnDesc: { fontSize: 12.5, fontFamily: Fonts.semiBold, color: Colors.textPrimary },
  txnDate: { fontSize: 10.5, fontFamily: Fonts.regular, color: Colors.textMuted },
  txnAmt: { fontSize: 13, fontFamily: Fonts.extraBold },
  helpBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  helpCard: {
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: 18,
    gap: 12,
  },
});
