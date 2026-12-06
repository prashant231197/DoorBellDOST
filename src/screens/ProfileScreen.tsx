import React, { useEffect, useState } from 'react';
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
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { BrandLogo3D } from '../assets/serviceImages';
import { AppHeader } from '../components/AppHeader';
import { useApp } from '../context/AppContext';
import { DYNAMIC_ICONS } from '../data/mockData';
import { Colors, Shadows } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { RootStackParamList } from './HomeScreen';

export const ProfileScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {
    user,
    isSuperUser,
    updateProfile,
    walletBalance,
    walletTransactions,
    topupWallet,
    addresses,
    selectedAddress,
    selectAddress,
    fetchRecommendedAddress,
    addAddress,
    deleteAddress,
    selectedAppIcon,
    changeAppIcon,
    logout,
  } = useApp();

  const [editName, setEditName] = useState(user?.name || '');
  const [editEmail, setEditEmail] = useState(user?.email || '');
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [iconNote, setIconNote] = useState('');
  const [addrModalOpen, setAddrModalOpen] = useState(false);
  const [newLabel, setNewLabel] = useState('Home');
  const [newHouseNo, setNewHouseNo] = useState('');
  const [newLine1, setNewLine1] = useState('');
  const [newArea, setNewArea] = useState('');
  const [newCity, setNewCity] = useState('New Delhi');
  const [newPincode, setNewPincode] = useState('110017');
  const [addrLat, setAddrLat] = useState<number>(user?.lastLat ?? 28.5245);
  const [addrLng, setAddrLng] = useState<number>(user?.lastLng ?? 77.2066);
  const [fetchingAddr, setFetchingAddr] = useState(false);
  const [busyTopup, setBusyTopup] = useState(false);

  useEffect(() => {
    setEditName(user?.name || '');
    setEditEmail(user?.email || '');
  }, [user?.name, user?.email]);

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      await updateProfile({ name: editName, email: editEmail });
      setEditModalOpen(false);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleFetchAddress = async () => {
    setFetchingAddr(true);
    try {
      const rec = await fetchRecommendedAddress();
      setAddrLat(rec.lat);
      setAddrLng(rec.lng);
      setNewLine1(rec.line1);
      setNewArea(rec.area);
      setNewCity(rec.city);
      setNewPincode(rec.pincode);
    } finally {
      setFetchingAddr(false);
    }
  };

  const handleSaveAddress = async () => {
    const fullLine1 = [newHouseNo.trim(), newLine1.trim()].filter(Boolean).join(', ');
    if (!fullLine1 || !newArea.trim()) return;
    await addAddress({
      label: newLabel.trim() || 'Home',
      line1: fullLine1,
      area: newArea.trim(),
      city: newCity.trim() || 'New Delhi',
      pincode: newPincode.trim() || '110017',
      lat: addrLat,
      lng: addrLng,
    });
    setNewHouseNo('');
    setNewLine1('');
    setNewArea('');
    setAddrModalOpen(false);
  };

  const handleTopup = async (amount: number) => {
    setBusyTopup(true);
    try {
      await topupWallet(amount);
    } finally {
      setBusyTopup(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <AppHeader
        title="Account & Profile"
        subtitle={user ? `Member since ${new Date(user.createdAt).toLocaleDateString()}` : undefined}
        rightBadge={
          <View style={styles.headerWalletPill}>
            <Text style={styles.headerWalletText}>₹{walletBalance}</Text>
          </View>
        }
      />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* User Profile Card */}
        <View style={[styles.profileCard, Shadows.card]}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{(user?.name || 'D').slice(0, 1).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.userName}>{user?.name || 'DoorbellDost Member'}</Text>
            <Text style={styles.userPhone}>+91 {user?.mobile}</Text>
            {user?.email ? <Text style={styles.userEmail}>{user.email}</Text> : null}
            {user?.lastDeviceId ? (
              <Text style={styles.userEmail} numberOfLines={1}>
                Device: {user.lastDeviceId.slice(0, 18)}… ({user.lastLat?.toFixed(3)}, {user.lastLng?.toFixed(3)})
              </Text>
            ) : null}
          </View>
          <Pressable onPress={() => setEditModalOpen(true)} style={styles.editBtn}>
            <MaterialCommunityIcons name="pencil-outline" size={16} color={Colors.emerald} />
            <Text style={styles.editBtnText}>Edit</Text>
          </Pressable>
        </View>

        {/* DoorbellDost Wallet & Real Transaction Ledger */}
        <View style={[styles.card, Shadows.card]}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.sectionTitle}>DoorbellDost Wallet</Text>
              <Text style={styles.walletBig}>₹{walletBalance}</Text>
            </View>
            <View style={styles.topupRow}>
              <Pressable
                onPress={() => handleTopup(100)}
                disabled={busyTopup}
                style={styles.topupBtn}
              >
                <Text style={styles.topupText}>+₹100</Text>
              </Pressable>
              <Pressable
                onPress={() => handleTopup(500)}
                disabled={busyTopup}
                style={styles.topupBtn}
              >
                <Text style={styles.topupText}>+₹500</Text>
              </Pressable>
            </View>
          </View>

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

        {/* Saved Addresses */}
        {isSuperUser ? (
          <Pressable
            onPress={() => navigation.navigate('SuperuserDispatch')}
            style={[styles.card, Shadows.card, { borderColor: Colors.primaryBorder, backgroundColor: Colors.primaryLight }]}
          >
            <View style={styles.rowBetween}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <MaterialCommunityIcons name="shield-crown-outline" size={22} color={Colors.primary} />
                <View>
                  <Text style={styles.sectionTitle}>Superuser Order Dispatch</Text>
                  <Text style={styles.sectionSub}>View customer orders & assign helpers</Text>
                </View>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={20} color={Colors.primary} />
            </View>
          </Pressable>
        ) : null}

        <View style={[styles.card, Shadows.card]}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Saved Addresses ({addresses.length})</Text>
            <Pressable
              onPress={() => {
                setAddrModalOpen(true);
                handleFetchAddress();
              }}
            >
              <Text style={styles.addLink}>+ Add New</Text>
            </Pressable>
          </View>
          {addresses.map((a) => {
            const isSel = a.id === selectedAddress?.id;
            return (
              <Pressable
                key={a.id}
                onPress={() => selectAddress(a)}
                style={[styles.addrItem, isSel && styles.addrItemActive]}
              >
                <MaterialCommunityIcons
                  name={isSel ? 'radiobox-marked' : 'radiobox-blank'}
                  size={18}
                  color={isSel ? Colors.emerald : Colors.textMuted}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.addrLabel}>{a.label}</Text>
                  <Text style={styles.addrSub}>
                    {a.line1}, {a.area}, {a.city}
                  </Text>
                </View>
                {addresses.length > 1 ? (
                  <Pressable onPress={() => deleteAddress(a.id)} style={{ padding: 4 }}>
                    <MaterialCommunityIcons name="trash-can-outline" size={16} color={Colors.danger} />
                  </Pressable>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        {/* Dynamic App Icon Switcher */}
        <View style={[styles.card, Shadows.card]}>
          <Text style={styles.sectionTitle}>DoorbellDost 3D App Icon</Text>
          <Text style={styles.sectionSub}>Saved to your profile & native launcher</Text>
          <View style={styles.iconGrid}>
            {DYNAMIC_ICONS.map((icon) => {
              const active = selectedAppIcon === icon.key;
              return (
                <Pressable
                  key={icon.key}
                  onPress={async () => {
                    const res = await changeAppIcon(icon.key);
                    setIconNote(
                      res.appliedNatively
                        ? `Applied "${icon.title}" icon natively.`
                        : `Saved "${icon.title}" preference to your profile.`
                    );
                  }}
                  style={[styles.iconOption, active && styles.iconOptionActive]}
                >
                  <View style={[styles.iconSwatch, { backgroundColor: icon.badgeColor }]}>
                    <Image source={BrandLogo3D} style={styles.swatchImg} resizeMode="cover" />
                  </View>
                  <Text style={styles.iconTitle}>{icon.title}</Text>
                  <Text style={styles.iconSub}>{icon.subtitle}</Text>
                </Pressable>
              );
            })}
          </View>
          {iconNote ? <Text style={styles.iconNote}>{iconNote}</Text> : null}
        </View>

        <Pressable
          onPress={() => {
            logout();
          }}
          style={({ pressed }) => [styles.logoutBtn, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
          accessibilityLabel="Sign Out"
        >
          <MaterialCommunityIcons name="logout" size={18} color={Colors.danger} />
          <Text style={styles.logoutText}>Sign Out</Text>
        </Pressable>
      </ScrollView>

      {/* Edit Profile Modal */}
      <Modal visible={editModalOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Update Profile</Text>
            <TextInput
              value={editName}
              onChangeText={setEditName}
              placeholder="Full Name"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />
            <TextInput
              value={editEmail}
              onChangeText={setEditEmail}
              placeholder="Email Address (optional)"
              keyboardType="email-address"
              autoCapitalize="none"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />
            <View style={styles.modalActions}>
              <Pressable onPress={() => setEditModalOpen(false)} style={styles.cancelModalBtn}>
                <Text style={styles.cancelModalText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={handleSaveProfile}
                disabled={savingProfile}
                style={styles.saveModalBtn}
              >
                {savingProfile ? (
                  <ActivityIndicator color={Colors.white} />
                ) : (
                  <Text style={styles.saveModalText}>Save Profile</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Address Modal */}
      <Modal visible={addrModalOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add New Address</Text>
            <Pressable
              onPress={handleFetchAddress}
              disabled={fetchingAddr}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                backgroundColor: Colors.emeraldSoft,
                borderWidth: 1,
                borderColor: Colors.emerald,
                borderRadius: 10,
                paddingVertical: 10,
              }}
            >
              <MaterialCommunityIcons name="crosshairs-gps" size={16} color={Colors.emerald} />
              <Text style={{ color: Colors.emerald, fontFamily: Fonts.bold, fontSize: 12.5 }}>
                {fetchingAddr
                  ? 'Fetching Real-Time Location...'
                  : `Fetch Location (${addrLat.toFixed(4)}, ${addrLng.toFixed(4)})`}
              </Text>
            </Pressable>
            <TextInput
              value={newLabel}
              onChangeText={setNewLabel}
              placeholder="Label (Home / Work / Other)"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />
            <TextInput
              value={newHouseNo}
              onChangeText={setNewHouseNo}
              placeholder="House / Flat No., Floor"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />
            <TextInput
              value={newLine1}
              onChangeText={setNewLine1}
              placeholder="Building / Street / Recommended Address"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />
            <TextInput
              value={newArea}
              onChangeText={setNewArea}
              placeholder="Area / Locality"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                value={newCity}
                onChangeText={setNewCity}
                placeholder="City"
                placeholderTextColor={Colors.textMuted}
                style={[styles.input, { flex: 1 }]}
              />
              <TextInput
                value={newPincode}
                onChangeText={setNewPincode}
                placeholder="Pincode"
                keyboardType="number-pad"
                placeholderTextColor={Colors.textMuted}
                style={[styles.input, { width: 100 }]}
              />
            </View>
            <View style={styles.modalActions}>
              <Pressable onPress={() => setAddrModalOpen(false)} style={styles.cancelModalBtn}>
                <Text style={styles.cancelModalText}>Cancel</Text>
              </Pressable>
              <Pressable onPress={handleSaveAddress} style={styles.saveModalBtn}>
                <Text style={styles.saveModalText}>Save Address</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.canvas },
  headerWalletPill: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
  },
  headerWalletText: { color: Colors.white, fontSize: 13, fontFamily: Fonts.extraBold },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 40 },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.emerald,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: Colors.white, fontSize: 21, fontFamily: Fonts.extraBold },
  userName: { fontSize: 16, fontFamily: Fonts.bold, color: Colors.textPrimary },
  userPhone: { fontSize: 12, fontFamily: Fonts.medium, color: Colors.textSecondary, marginTop: 2 },
  userEmail: { fontSize: 11.5, fontFamily: Fonts.regular, color: Colors.textMuted, marginTop: 1 },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.emeraldSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  editBtnText: { color: Colors.emerald, fontSize: 12, fontFamily: Fonts.bold },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 10,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 15, fontFamily: Fonts.bold, color: Colors.textPrimary },
  sectionSub: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary },
  walletBig: { fontSize: 22, fontFamily: Fonts.extraBold, color: Colors.emerald, marginTop: 2 },
  topupRow: { flexDirection: 'row', gap: 8 },
  topupBtn: {
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  topupText: { color: Colors.primaryDark, fontSize: 12, fontFamily: Fonts.extraBold },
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
  addLink: { fontSize: 13, fontFamily: Fonts.bold, color: Colors.primary },
  addrItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: 10,
  },
  addrItemActive: { borderColor: Colors.emerald, backgroundColor: Colors.emeraldSoft },
  addrLabel: { fontSize: 13, fontFamily: Fonts.bold, color: Colors.textPrimary },
  addrSub: { fontSize: 11.5, fontFamily: Fonts.regular, color: Colors.textSecondary },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between' },
  iconOption: {
    width: '48%',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 4,
  },
  iconOptionActive: { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
  iconSwatch: {
    width: 38,
    height: 38,
    borderRadius: 11,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  swatchImg: { width: '100%', height: '100%' },
  iconTitle: { fontSize: 13, fontFamily: Fonts.bold, color: Colors.textPrimary },
  iconSub: { fontSize: 11, fontFamily: Fonts.regular, color: Colors.textMuted },
  iconNote: { fontSize: 11.5, fontFamily: Fonts.semiBold, color: Colors.emerald },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.dangerLight,
    paddingVertical: 14,
    borderRadius: 14,
  },
  logoutText: { color: Colors.danger, fontSize: 14, fontFamily: Fonts.bold },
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
  modalTitle: { fontSize: 17, fontFamily: Fonts.bold, color: Colors.textPrimary },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontFamily: Fonts.regular,
    color: Colors.textPrimary,
  },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  cancelModalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
  },
  cancelModalText: { color: Colors.textSecondary, fontFamily: Fonts.bold },
  saveModalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
  },
  saveModalText: { color: Colors.white, fontFamily: Fonts.bold },
});
