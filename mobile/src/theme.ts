export const colors = {
  bg: '#F7F5F0',
  surface: '#FFFFFF',
  surfaceMuted: '#F1EEE7',
  border: '#E4DFD4',
  text: '#1C1917',
  textMuted: '#6B645A',
  primary: '#0F766E',
  primaryDark: '#115E59',
  primarySoft: '#CCEBE6',
  onPrimary: '#FFFFFF',
  points: '#B45309',
  pointsSoft: '#FEF3C7',
  success: '#15803D',
  successSoft: '#DCFCE7',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  danger: '#B91C1C',
  dangerSoft: '#FEE2E2',
  info: '#1D4ED8',
  infoSoft: '#DBEAFE',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;
export const font = {
  title: { fontSize: 26, fontWeight: '800' as const, color: colors.text, letterSpacing: -0.3 },
  heading: { fontSize: 18, fontWeight: '700' as const, color: colors.text },
  body: { fontSize: 15, color: colors.text },
  small: { fontSize: 13, color: colors.textMuted },
  label: { fontSize: 13, fontWeight: '600' as const, color: colors.textMuted },
};

/** Palette offered when adding a family member. */
export const memberColors = [
  '#F97316',
  '#A855F7',
  '#22C55E',
  '#0EA5E9',
  '#EC4899',
  '#EAB308',
  '#64748B',
  '#EF4444',
];
