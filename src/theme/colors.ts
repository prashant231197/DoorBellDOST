export const Colors = {
  // DoorbellDost Dual Brand Palette (Emerald Green + Vibrant Orange)
  emerald: '#0D5C34',        // Curved hero header, active category pill, + icon, active Home tab
  emeraldBright: '#059669',  // Recurring Booking gradient start
  emeraldDark: '#064E3B',    // Deep header edge & Recurring gradient end
  emeraldSoft: '#ECFDF5',    // Mint pastel tile & active Home tab pill

  primary: '#EA580C',        // Vibrant Orange CTA, Schedule card, ₹100 pill, highlights
  primaryBright: '#F97316',  // Bright orange accent & dot
  primaryDark: '#C2410C',    // Pressed / Schedule gradient end
  primaryLight: '#FFF7ED',   // Peach pastel tile
  primarySoft: '#FFEDD5',    // Soft orange tint
  primaryBorder: '#FDBA74',  // Warm orange highlight / border
  heroAccent: '#FB923C',     // "15 mins" warm orange inside dark emerald header

  // Neutrals
  background: '#FFFFFF',
  canvas: '#F8FAFC',
  tileBg: '#F4F5F7',
  surface: '#FFFFFF',
  surfaceMuted: '#F3F4F6',
  textPrimary: '#111827',
  textSecondary: '#4B5563',
  textMuted: '#9CA3AF',
  border: '#E5E7EB',
  white: '#FFFFFF',

  // Accents
  starGold: '#111827',
  starHighlight: '#FACC15',
  offerPillBg: '#FFFFFF',
  rewardYellow: '#FACC15',
  premierStart: '#0B132B',
  premierEnd: '#1E293B',
  passBgStart: '#064E3B',
  passBgEnd: '#0D5C34',
  amber: '#D97706',
  amberLight: '#FEF3C7',
  danger: '#DC2626',
  dangerLight: '#FEE2E2',
  mapRoad: '#E2E8F0',
  mapBg: '#FFFBF5',
} as const;

export const Shadows = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  search: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,
  },
  plusBtn: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
    elevation: 4,
  },
  floating: {
    shadowColor: '#0D5C34',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
    elevation: 6,
  },
  bottomNav: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 8,
  },
} as const;
