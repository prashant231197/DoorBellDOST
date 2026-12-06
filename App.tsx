import React from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { BottomTabBarProps, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNavigationContainerRef, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Lexend_400Regular,
  Lexend_500Medium,
  Lexend_600SemiBold,
  Lexend_700Bold,
  Lexend_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/lexend';
import { StatusBar } from 'expo-status-bar';
import { BrandLogo3D } from './src/assets/serviceImages';
import { TopNotificationBanner } from './src/components/TopNotificationBanner';
import { AppProvider, useApp } from './src/context/AppContext';
import { BookingsScreen } from './src/screens/BookingsScreen';
import { CartCheckoutScreen } from './src/screens/CartCheckoutScreen';
import { HomeScreen, RootStackParamList } from './src/screens/HomeScreen';
import { LiveTrackingScreen } from './src/screens/LiveTrackingScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { PassQuestsScreen } from './src/screens/PassQuestsScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { ServiceDetailScreen } from './src/screens/ServiceDetailScreen';
import { SuperuserDispatchScreen } from './src/screens/SuperuserDispatchScreen';
import { Colors, Shadows } from './src/theme/colors';
import { Fonts } from './src/theme/typography';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator();
const navigationRef = createNavigationContainerRef<RootStackParamList>();

function DoorbellDostTabBar({ state, navigation }: BottomTabBarProps) {
  const currentRoute = state.routes[state.index]?.name;
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.tabBarWrap, Shadows.bottomNav, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {/* Home Pill */}
      <Pressable
        onPress={() => navigation.navigate('Home')}
        style={[styles.tabPill, currentRoute === 'Home' && styles.tabPillActive]}
      >
        <MaterialCommunityIcons
          name={currentRoute === 'Home' ? 'home' : 'home-outline'}
          size={20}
          color={currentRoute === 'Home' ? Colors.emerald : Colors.textSecondary}
        />
        <Text style={[styles.tabLabel, currentRoute === 'Home' && styles.tabLabelActive]}>
          Home
        </Text>
      </Pressable>

      {/* Bookings */}
      <Pressable
        onPress={() => navigation.navigate('Bookings')}
        style={[styles.tabPill, currentRoute === 'Bookings' && styles.tabPillActive]}
      >
        <MaterialCommunityIcons
          name={currentRoute === 'Bookings' ? 'clipboard-text' : 'clipboard-text-outline'}
          size={20}
          color={currentRoute === 'Bookings' ? Colors.emerald : Colors.textSecondary}
        />
        <Text style={[styles.tabLabel, currentRoute === 'Bookings' && styles.tabLabelActive]}>
          Bookings
        </Text>
      </Pressable>

      {/* Money / Wallet & Pass */}
      <Pressable
        onPress={() => navigation.navigate('Pass')}
        style={[styles.tabPill, currentRoute === 'Pass' && styles.tabPillActiveOrange]}
      >
        <MaterialCommunityIcons
          name={currentRoute === 'Pass' ? 'wallet' : 'wallet-outline'}
          size={20}
          color={currentRoute === 'Pass' ? Colors.primary : Colors.textSecondary}
        />
        <Text style={[styles.tabLabel, currentRoute === 'Pass' && styles.tabLabelActiveOrange]}>
          Money
        </Text>
      </Pressable>
    </View>
  );
}

function MainTabs() {
  return (
    <Tab.Navigator
      tabBar={(props) => <DoorbellDostTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Bookings" component={BookingsScreen} />
      <Tab.Screen name="Pass" component={PassQuestsScreen} />
    </Tab.Navigator>
  );
}

function AppNavigator() {
  const { isAuthenticated, bootstrapping, activeBannerNotification } = useApp();

  if (bootstrapping) {
    return (
      <View style={styles.loader}>
        <Image source={BrandLogo3D} style={styles.splashLogo} resizeMode="cover" />
        <Text style={styles.splashTitle}>DoorbellDost</Text>
        <ActivityIndicator size="small" color={Colors.primary} style={{ marginTop: 12 }} />
      </View>
    );
  }

  if (!isAuthenticated) {
    return <LoginScreen />;
  }

  return (
    <View style={{ flex: 1 }}>
      <NavigationContainer ref={navigationRef}>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Tabs" component={MainTabs} />
          <Stack.Screen name="ServiceDetail" component={ServiceDetailScreen} />
          <Stack.Screen name="CartCheckout" component={CartCheckoutScreen} />
          <Stack.Screen name="LiveTracking" component={LiveTrackingScreen} />
          <Stack.Screen name="ProfileScreenRoute" component={ProfileScreen} />
          <Stack.Screen name="SuperuserDispatch" component={SuperuserDispatchScreen} />
        </Stack.Navigator>
      </NavigationContainer>
      <TopNotificationBanner
        onPressNotification={() => {
          if (!navigationRef.isReady()) return;
          if (activeBannerNotification?.type === 'new_order') {
            navigationRef.navigate('SuperuserDispatch');
          } else {
            navigationRef.navigate('LiveTracking');
          }
        }}
      />
    </View>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    ...MaterialCommunityIcons.font,
    Lexend_400Regular,
    Lexend_500Medium,
    Lexend_600SemiBold,
    Lexend_700Bold,
    Lexend_800ExtraBold,
  });

  if (!fontsLoaded && !fontError) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <AppProvider>
        <StatusBar style="dark" />
        <AppNavigator />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.emerald,
  },
  splashLogo: {
    width: 84,
    height: 84,
    borderRadius: 24,
    marginBottom: 12,
  },
  splashTitle: {
    fontSize: 22,
    fontFamily: Fonts.extraBold,
    color: Colors.white,
  },
  tabBarWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceMuted,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  tabPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
  },
  tabPillActive: {
    backgroundColor: Colors.emeraldSoft,
  },
  tabPillActiveOrange: {
    backgroundColor: Colors.primaryLight,
  },
  tabLabel: {
    fontSize: 13,
    fontFamily: Fonts.semiBold,
    color: Colors.textSecondary,
  },
  tabLabelActive: {
    color: Colors.emerald,
    fontFamily: Fonts.bold,
  },
  tabLabelActiveOrange: {
    color: Colors.primary,
    fontFamily: Fonts.bold,
  },
  premierWrap: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  premierPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  premierSmall: {
    fontSize: 8.5,
    fontFamily: Fonts.semiBold,
    color: Colors.white,
    letterSpacing: 0.2,
  },
  premierBig: {
    fontSize: 12.5,
    fontFamily: Fonts.extraBold,
    color: Colors.rewardYellow,
    lineHeight: 14,
    letterSpacing: 0.5,
  },
  premierSub: {
    fontSize: 8,
    fontFamily: Fonts.bold,
    color: Colors.white,
    letterSpacing: 0.9,
  },
});
