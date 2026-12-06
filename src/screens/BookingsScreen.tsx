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
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { BrandLogo3D, ServiceImages } from '../assets/serviceImages';
import { AppHeader } from '../components/AppHeader';
import { useApp } from '../context/AppContext';
import { Colors, Shadows } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { RootStackParamList } from './HomeScreen';

type FilterTab = 'all' | 'live' | 'completed' | 'cancelled';

export const BookingsScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { bookings } = useApp();
  const [filter, setFilter] = useState<FilterTab>('all');

  const filtered = useMemo(() => {
    if (filter === 'all') return bookings;
    if (filter === 'live') return bookings.filter((b) => b.status === 'live' || b.status === 'upcoming');
    return bookings.filter((b) => b.status === filter);
  }, [bookings, filter]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <AppHeader
        title="Your Bookings"
        subtitle={`${bookings.length} saved in your DoorbellDost account`}
        showBack={false}
      />

      <View style={styles.filterRow}>
        {(['all', 'live', 'completed', 'cancelled'] as FilterTab[]).map((tab) => {
          const active = filter === tab;
          return (
            <Pressable
              key={tab}
              onPress={() => setFilter(tab)}
              style={[styles.filterPill, active && styles.filterPillActive]}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {tab === 'all' ? 'All' : tab === 'live' ? 'Active' : tab[0].toUpperCase() + tab.slice(1)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {filtered.length === 0 ? (
          <View style={[styles.emptyCard, Shadows.card]}>
            <Image source={BrandLogo3D} style={styles.emptyLogo} resizeMode="cover" />
            <Text style={styles.emptyTitle}>No Bookings Yet</Text>
            <Text style={styles.emptySub}>
              Book any house help service from Home and track live updates here.
            </Text>
          </View>
        ) : (
          filtered.map((b) => {
            const isLive = b.status === 'live' || b.status === 'upcoming';
            const firstSvc = b.items[0]?.service;
            return (
              <View key={b.id} style={[styles.card, Shadows.card]}>
                <View style={styles.topRow}>
                  <Text style={styles.bookingId}>#{b.id}</Text>
                  <View
                    style={[
                      styles.statusBadge,
                      b.status === 'cancelled' && { backgroundColor: Colors.dangerLight },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        b.status === 'cancelled' && { color: Colors.danger },
                      ]}
                    >
                      {b.status.toUpperCase()}
                    </Text>
                  </View>
                </View>

                <View style={styles.bodyRow}>
                  <Image
                    source={(firstSvc && ServiceImages[firstSvc.id]) || BrandLogo3D}
                    style={styles.thumb}
                    resizeMode="cover"
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.servicesText}>
                      {b.items.map((i) => i.service.name).join(' + ')}
                    </Text>
                    <Text style={styles.metaText}>
                      {new Date(b.createdAt).toLocaleString()} • {b.address.label}
                    </Text>
                    <Text style={styles.partnerText}>
                      Partner: {b.partnerName} (★ {b.partnerRating})
                    </Text>
                  </View>
                </View>

                <View style={styles.bottomRow}>
                  <View>
                    <Text style={styles.amount}>₹{b.totalAmount}</Text>
                    <Text style={styles.payMethod}>{b.paymentMethod}</Text>
                  </View>

                  {isLive ? (
                    <Pressable
                      onPress={() => navigation.navigate('LiveTracking')}
                      style={styles.trackBtn}
                    >
                      <Text style={styles.trackBtnText}>Track Live</Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      onPress={() =>
                        firstSvc &&
                        navigation.navigate('ServiceDetail', {
                          serviceId: firstSvc.id,
                          defaultMode: b.mode,
                        })
                      }
                      style={styles.rebookBtn}
                    >
                      <MaterialCommunityIcons name="refresh" size={16} color={Colors.emerald} />
                      <Text style={styles.rebookText}>Rebook</Text>
                    </Pressable>
                  )}
                </View>

                {b.ratingGiven ? (
                  <View style={styles.ratingBar}>
                    <MaterialCommunityIcons name="star" size={14} color={Colors.starHighlight} />
                    <Text style={styles.ratingText}>
                      Rated {b.ratingGiven}/5 {b.feedbackGiven ? `• "${b.feedbackGiven}"` : ''}
                    </Text>
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.canvas },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 4,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 99,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterPillActive: { backgroundColor: Colors.emerald, borderColor: Colors.emerald },
  filterText: { fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.textSecondary },
  filterTextActive: { color: Colors.white, fontFamily: Fonts.bold },
  scrollContent: { padding: 16, gap: 12, paddingBottom: 100 },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: 20,
  },
  emptyLogo: { width: 64, height: 64, borderRadius: 18, marginBottom: 12 },
  emptyTitle: { fontSize: 16, fontFamily: Fonts.bold, color: Colors.textPrimary },
  emptySub: { fontSize: 12.5, fontFamily: Fonts.regular, color: Colors.textSecondary, textAlign: 'center', marginTop: 4 },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 10,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bookingId: { fontSize: 13, fontFamily: Fonts.extraBold, color: Colors.primary },
  statusBadge: {
    backgroundColor: Colors.emeraldSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  statusText: { fontSize: 10, fontFamily: Fonts.extraBold, color: Colors.emerald },
  bodyRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumb: { width: 56, height: 56, borderRadius: 12, backgroundColor: Colors.tileBg },
  servicesText: { fontSize: 14.5, fontFamily: Fonts.bold, color: Colors.textPrimary },
  metaText: { fontSize: 11, fontFamily: Fonts.regular, color: Colors.textSecondary, marginTop: 2 },
  partnerText: { fontSize: 11.5, fontFamily: Fonts.semiBold, color: Colors.emerald, marginTop: 2 },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: 10,
  },
  amount: { fontSize: 16, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  payMethod: { fontSize: 11, fontFamily: Fonts.regular, color: Colors.textMuted },
  trackBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
  },
  trackBtnText: { color: Colors.white, fontSize: 13, fontFamily: Fonts.bold },
  rebookBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.emeraldSoft,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  rebookText: { color: Colors.emerald, fontSize: 13, fontFamily: Fonts.bold },
  ratingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  ratingText: { fontSize: 12, fontFamily: Fonts.medium, color: Colors.textSecondary, flex: 1 },
});
