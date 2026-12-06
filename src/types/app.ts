export type BookingMode = 'instant' | 'schedule' | 'recurring';

export type TripState =
  | 'scheduled'
  | 'assigning'
  | 'en_route'
  | 'arrived'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface UserProfile {
  id: number;
  mobile: string;
  name: string;
  email: string;
  walletBalance: number;
  hasPass: boolean;
  passVisitsRemaining: number;
  referralCode: string;
  selectedAppIcon: DynamicIconKey;
  lastDeviceId?: string;
  lastLat?: number;
  lastLng?: number;
  createdAt: string;
}

export interface WalletTransaction {
  id: number;
  type: 'credit' | 'debit' | 'info';
  amount: number;
  description: string;
  createdAt: string;
}

export interface ServiceItem {
  id: string;
  name: string;
  shortName: string;
  category: 'cleaning' | 'kitchen' | 'laundry' | 'deep_care';
  iconName: string;
  tagline: string;
  basePrice: number;
  originalPrice: number;
  etaMinutes: number;
  rating: number;
  reviewsLabel: string;
  includedTasks: string[];
  howItWorks: string[];
}

export interface AddonItem {
  id: string;
  name: string;
  price: number;
  durationMins: number;
}

export interface AddressItem {
  id: string;
  label: string;
  line1: string;
  area: string;
  city: string;
  pincode: string;
  contactPhone: string;
  lat?: number;
  lng?: number;
  isDefault?: boolean;
}

export interface RecommendedAddress {
  formattedAddress: string;
  line1: string;
  area: string;
  city: string;
  pincode: string;
  lat: number;
  lng: number;
  source: 'maps-api' | 'local-api' | 'gps-fallback';
}

export interface AppNotification {
  id: string;
  targetMobile: string;
  bookingId?: string;
  title: string;
  message: string;
  type: 'new_order' | 'helper_assigned' | 'info';
  read: boolean;
  createdAt: string;
}

export interface CartItem {
  id: string;
  service: ServiceItem;
  mode: BookingMode;
  durationMinutes: number;
  scheduledSlot?: string;
  recurringDays?: string[];
  addons: AddonItem[];
  unitPrice: number;
}

export interface CouponItem {
  code: string;
  title: string;
  description: string;
  discountPct?: number;
  flatDiscount?: number;
  minOrder: number;
}

export interface LiveTelemetry {
  bookingId: string;
  tripState: TripState;
  etaSeconds: number;
  remainingDistanceMeters: number;
  progressPct: number;
  updatedAt: string;
}

export interface BookingRecord {
  id: string;
  items: CartItem[];
  address: AddressItem;
  mode: BookingMode;
  scheduledSlot?: string;
  recurringDays?: string[];
  subtotal: number;
  discountAmount: number;
  walletUsed: number;
  totalAmount: number;
  paymentMethod: string;
  createdAt: string;
  status: 'upcoming' | 'live' | 'completed' | 'cancelled';
  partnerName: string;
  partnerRating: number;
  partnerPhone: string;
  partnerVehicle: string;
  helperAssigned?: boolean;
  userName?: string;
  userMobile?: string;
  startOtp: string;
  ratingGiven?: number;
  feedbackGiven?: string;
  telemetry?: LiveTelemetry | null;
}

export interface QuestItem {
  id: string;
  questKey: string;
  title: string;
  description: string;
  rewardAmount: number;
  progress: number;
  target: number;
  unlocked: boolean;
}

export type DynamicIconKey = 'default' | 'diwali' | 'independence_day' | 'navratri';
