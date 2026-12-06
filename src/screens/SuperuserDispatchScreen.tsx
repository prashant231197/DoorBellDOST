import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import { useApp } from '../context/AppContext';
import { Colors } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { BookingRecord } from '../types/app';

const PRESET_HELPERS = [
  { name: 'Sunita Devi', phone: '+91 98111 22334', vehicle: 'EV Scooter' },
  { name: 'Kavita Verma', phone: '+91 98200 44556', vehicle: 'EV Scooter' },
  { name: 'Ramesh Kumar', phone: '+91 98711 55667', vehicle: 'Bike' },
];

export const SuperuserDispatchScreen: React.FC = () => {
  const navigation = useNavigation();
  const {
    superuserOrders,
    bookings,
    notifications,
    refreshSuperuserOrders,
    assignHelperToOrder,
  } = useApp();

  const ordersToDisplay = superuserOrders.length > 0 ? superuserOrders : bookings;

  const [selectedOrder, setSelectedOrder] = useState<BookingRecord | null>(null);
  const [helperName, setHelperName] = useState(PRESET_HELPERS[0].name);
  const [helperPhone, setHelperPhone] = useState(PRESET_HELPERS[0].phone);
  const [helperVehicle, setHelperVehicle] = useState(PRESET_HELPERS[0].vehicle);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    refreshSuperuserOrders().catch(() => {});
  }, [refreshSuperuserOrders]);

  const handleAssign = async () => {
    if (!selectedOrder || !helperName.trim()) return;
    setBusy(true);
    try {
      await assignHelperToOrder(selectedOrder.id, {
        helperName: helperName.trim(),
        helperPhone: helperPhone.trim() || '+91 98111 22334',
        helperVehicle: helperVehicle.trim() || 'EV Scooter',
      });
      setSelectedOrder(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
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
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Superuser Order Dispatch</Text>
          <Text style={styles.headerSub}>Live orders & helper assignment (6204507166)</Text>
        </View>
        <Pressable onPress={() => refreshSuperuserOrders()} style={styles.refreshBtn}>
          <MaterialCommunityIcons name="refresh" size={19} color={Colors.emerald} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {notifications.length > 0 ? (
          <View style={styles.notifCard}>
            <Text style={styles.sectionHeading}>Recent Alerts ({notifications.length})</Text>
            {notifications.slice(0, 3).map((n) => (
              <View key={n.id} style={styles.notifItem}>
                <MaterialCommunityIcons name="bell-outline" size={16} color={Colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.notifTitle}>{n.title}</Text>
                  <Text style={styles.notifMsg}>{n.message}</Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        <Text style={styles.sectionHeading}>Customer Orders ({ordersToDisplay.length})</Text>

        {ordersToDisplay.length === 0 ? (
          <View style={styles.emptyCard}>
            <MaterialCommunityIcons name="clipboard-clock-outline" size={44} color={Colors.primaryBorder} />
            <Text style={styles.emptyTitle}>No Orders Yet</Text>
            <Text style={styles.emptySub}>
              When any customer places an order, you will receive an instant notification here.
            </Text>
          </View>
        ) : (
          ordersToDisplay.map((order) => {
            const addrLat = order.address?.lat ?? 28.5245;
            const addrLng = order.address?.lng ?? 77.2066;
            const assigned = order.helperAssigned || order.telemetry?.tripState === 'en_route';
            return (
              <View key={order.id} style={styles.orderCard}>
                <View style={styles.orderTopRow}>
                  <Text style={styles.orderId}>#{order.id}</Text>
                  <View style={[styles.statusBadge, assigned && styles.statusBadgeAssigned]}>
                    <Text style={[styles.statusText, assigned && styles.statusTextAssigned]}>
                      {assigned ? `HELPER: ${order.partnerName}` : 'NEEDS HELPER'}
                    </Text>
                  </View>
                </View>

                <Text style={styles.customerLine}>
                  {order.userName || 'Customer'} • {order.userMobile ? `+91 ${order.userMobile}` : order.address.contactPhone}
                </Text>
                <Text style={styles.itemsLine}>
                  {order.items.map((i) => `${i.service.shortName} (${i.durationMinutes}m)`).join(', ')} • ₹{order.totalAmount}
                </Text>

                <View style={styles.locBox}>
                  <MaterialCommunityIcons name="map-marker" size={16} color={Colors.emerald} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.locAddr}>
                      {order.address.label}: {order.address.line1}, {order.address.area}
                    </Text>
                    <Text style={styles.locCoords}>
                      Lat: {Number(addrLat).toFixed(5)} • Lng: {Number(addrLng).toFixed(5)}
                    </Text>
                  </View>
                </View>

                <Pressable
                  onPress={() => {
                    setSelectedOrder(order);
                    setHelperName(order.partnerName || PRESET_HELPERS[0].name);
                    setHelperPhone(order.partnerPhone || PRESET_HELPERS[0].phone);
                    setHelperVehicle(order.partnerVehicle || PRESET_HELPERS[0].vehicle);
                  }}
                  style={[styles.assignBtn, assigned && styles.assignBtnSecondary]}
                >
                  <MaterialCommunityIcons name="account-plus-outline" size={17} color={Colors.white} />
                  <Text style={styles.assignBtnText}>
                    {assigned ? 'Reassign Helper' : 'Assign Helper'}
                  </Text>
                </Pressable>
              </View>
            );
          })
        )}
      </ScrollView>

      <Modal visible={Boolean(selectedOrder)} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Assign Helper to #{selectedOrder?.id}</Text>
              <Pressable onPress={() => setSelectedOrder(null)}>
                <MaterialCommunityIcons name="close" size={22} color={Colors.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.presetRow}>
              {PRESET_HELPERS.map((h) => {
                const active = helperName === h.name;
                return (
                  <Pressable
                    key={h.name}
                    onPress={() => {
                      setHelperName(h.name);
                      setHelperPhone(h.phone);
                      setHelperVehicle(h.vehicle);
                    }}
                    style={[styles.presetChip, active && styles.presetChipActive]}
                  >
                    <Text style={[styles.presetChipText, active && { color: Colors.emerald }]}>
                      {h.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              value={helperName}
              onChangeText={setHelperName}
              placeholder="Helper Name"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />
            <TextInput
              value={helperPhone}
              onChangeText={setHelperPhone}
              placeholder="Helper Phone"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />
            <TextInput
              value={helperVehicle}
              onChangeText={setHelperVehicle}
              placeholder="Vehicle (e.g. EV Scooter)"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />

            <Pressable onPress={handleAssign} disabled={busy} style={styles.confirmBtn}>
              {busy ? (
                <ActivityIndicator color={Colors.white} />
              ) : (
                <Text style={styles.confirmBtnText}>Assign & Notify User</Text>
              )}
            </Pressable>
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
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  backBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 16.5, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  headerSub: { fontSize: 11.5, fontFamily: Fonts.regular, color: Colors.textSecondary },
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.emeraldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: { padding: 14, gap: 12, paddingBottom: 40 },
  sectionHeading: { fontSize: 14.5, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  notifCard: {
    backgroundColor: Colors.primaryLight,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    gap: 8,
  },
  notifItem: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  notifTitle: { fontSize: 12.5, fontFamily: Fonts.bold, color: Colors.textPrimary },
  notifMsg: { fontSize: 11.5, fontFamily: Fonts.regular, color: Colors.textSecondary },
  emptyCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  emptyTitle: { fontSize: 15, fontFamily: Fonts.bold, color: Colors.textPrimary },
  emptySub: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary, textAlign: 'center' },
  orderCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  orderTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderId: { fontSize: 14, fontFamily: Fonts.extraBold, color: Colors.primary },
  statusBadge: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  statusBadgeAssigned: { backgroundColor: Colors.emeraldSoft },
  statusText: { fontSize: 10.5, fontFamily: Fonts.extraBold, color: Colors.primaryDark },
  statusTextAssigned: { color: Colors.emerald },
  customerLine: { fontSize: 13.5, fontFamily: Fonts.bold, color: Colors.textPrimary },
  itemsLine: { fontSize: 12.5, fontFamily: Fonts.medium, color: Colors.textSecondary },
  locBox: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#F8FAFC',
    padding: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  locAddr: { fontSize: 12, fontFamily: Fonts.medium, color: Colors.textPrimary },
  locCoords: { fontSize: 11, fontFamily: Fonts.semiBold, color: Colors.emerald, marginTop: 2 },
  assignBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.emerald,
    paddingVertical: 11,
    borderRadius: 11,
    marginTop: 2,
  },
  assignBtnSecondary: { backgroundColor: Colors.primary },
  assignBtnText: { color: Colors.white, fontSize: 13.5, fontFamily: Fonts.bold },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    gap: 10,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { fontSize: 16, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 99,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  presetChipActive: { borderColor: Colors.emerald, backgroundColor: Colors.emeraldSoft },
  presetChipText: { fontSize: 12, fontFamily: Fonts.bold, color: Colors.textSecondary },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: Fonts.regular,
    color: Colors.textPrimary,
  },
  confirmBtn: {
    backgroundColor: Colors.emerald,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  confirmBtnText: { color: Colors.white, fontSize: 14, fontFamily: Fonts.bold },
});
