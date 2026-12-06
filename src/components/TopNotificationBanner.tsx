import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { Colors, Shadows } from '../theme/colors';
import { Fonts } from '../theme/typography';

interface TopNotificationBannerProps {
  onPressNotification: () => void;
}

export const TopNotificationBanner: React.FC<TopNotificationBannerProps> = ({
  onPressNotification,
}) => {
  const { activeBannerNotification, dismissBannerNotification } = useApp();
  const insets = useSafeAreaInsets();

  if (!activeBannerNotification) return null;

  const isHelperAssigned = activeBannerNotification.type === 'helper_assigned';

  return (
    <View style={[styles.wrapper, { top: Math.max(insets.top + 8, 36) }]} pointerEvents="box-none">
      <Pressable
        onPress={() => {
          dismissBannerNotification(activeBannerNotification.id);
          onPressNotification();
        }}
        style={[
          styles.banner,
          Shadows.search,
          { borderLeftColor: isHelperAssigned ? Colors.emerald : Colors.primary },
        ]}
      >
        <View
          style={[
            styles.iconCircle,
            { backgroundColor: isHelperAssigned ? Colors.emeraldSoft : Colors.primaryLight },
          ]}
        >
          <MaterialCommunityIcons
            name={isHelperAssigned ? 'account-check' : 'bell-ring-outline'}
            size={20}
            color={isHelperAssigned ? Colors.emerald : Colors.primary}
          />
        </View>

        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>
            {activeBannerNotification.title}
          </Text>
          <Text style={styles.message} numberOfLines={2}>
            {activeBannerNotification.message}
          </Text>
        </View>

        <Pressable
          onPress={(e) => {
            e.stopPropagation?.();
            dismissBannerNotification(activeBannerNotification.id);
          }}
          hitSlop={8}
          style={styles.closeBtn}
        >
          <MaterialCommunityIcons name="close" size={18} color={Colors.textMuted} />
        </Pressable>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    top: 38,
    left: 12,
    right: 12,
    zIndex: 9999,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.white,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderLeftWidth: 4,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 13.5, fontFamily: Fonts.extraBold, color: Colors.textPrimary },
  message: { fontSize: 12, fontFamily: Fonts.medium, color: Colors.textSecondary, marginTop: 1 },
  closeBtn: { padding: 4 },
});
