import type { TextStyle } from 'react-native';

export const colors = {
  appBackground: '#0D0D0F',
  secondaryBackground: '#171719',
  elevatedBackground: '#202023',
  textPrimary: '#F4F1EB',
  textSecondary: '#A6A39E',
  textDisabled: '#68666A',
  border: '#313134',
  accent: '#D76A52',
  accentPressed: '#BE5843',
  error: '#E27B6A',
  success: '#79A585',
  ticketPaper: '#EFE7D7',
  ticketInk: '#282522',
  ticketMuted: '#777067',
} as const;

export const fontFamilies = {
  display: 'InstrumentSerif_400Regular',
  displayItalic: 'InstrumentSerif_400Regular_Italic',
  sans: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemibold: 'Inter_600SemiBold',
  mono: 'IBMPlexMono_400Regular',
  monoMedium: 'IBMPlexMono_500Medium',
  monoSemibold: 'IBMPlexMono_600SemiBold',
} as const;

export const typography = {
  brand: {
    fontFamily: fontFamilies.display,
    fontSize: 52,
    lineHeight: 56,
    letterSpacing: -1.5,
  },
  display: {
    fontFamily: fontFamilies.display,
    fontSize: 38,
    lineHeight: 44,
    letterSpacing: -0.6,
  },
  pageHeading: {
    fontFamily: fontFamilies.display,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.3,
  },
  sectionHeading: {
    fontFamily: fontFamilies.sansSemibold,
    fontSize: 17,
    lineHeight: 23,
  },
  body: {
    fontFamily: fontFamilies.sans,
    fontSize: 15,
    lineHeight: 22,
  },
  support: {
    fontFamily: fontFamilies.sans,
    fontSize: 13,
    lineHeight: 19,
  },
  fieldLabel: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 13,
    lineHeight: 18,
  },
  button: {
    fontFamily: fontFamilies.sansSemibold,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0.2,
  },
  metadata: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 1.2,
  },
} satisfies Record<string, TextStyle>;

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
} as const;

export const layout = {
  screenPadding: spacing.xl,
  compactScreenPadding: spacing.lg,
  touchTarget: 48,
  contentMaxWidth: 640,
} as const;

export const radii = {
  small: 4,
  medium: 8,
  pill: 999,
} as const;
