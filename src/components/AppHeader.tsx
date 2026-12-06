import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { BrandLogo3D } from '../assets/serviceImages';
import { Colors } from '../theme/colors';
import { Fonts } from '../theme/typography';

interface AppHeaderProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  rightBadge?: React.ReactNode;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  title,
  subtitle,
  showBack = true,
  rightBadge,
}) => {
  const navigation = useNavigation();

  return (
    <LinearGradient colors={[Colors.emerald, Colors.emeraldDark]} style={styles.header}>
      <View style={styles.row}>
        {showBack ? (
          <Pressable
            onPress={() => {
              if (navigation.canGoBack()) {
                navigation.goBack();
              } else {
                navigation.navigate('Tabs' as never);
              }
            }}
            style={styles.backBtn}
            hitSlop={8}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="arrow-left" size={20} color={Colors.white} />
          </Pressable>
        ) : (
          <Image source={BrandLogo3D} style={styles.logoThumb} resizeMode="cover" />
        )}

        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>

        {rightBadge}
      </View>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 18,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoThumb: {
    width: 38,
    height: 38,
    borderRadius: 11,
  },
  title: {
    fontSize: 18,
    fontFamily: Fonts.extraBold,
    color: Colors.white,
  },
  subtitle: {
    fontSize: 11.5,
    fontFamily: Fonts.regular,
    color: 'rgba(255,255,255,0.82)',
    marginTop: 1,
  },
});
