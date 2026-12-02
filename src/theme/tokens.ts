import type { TextStyle } from 'react-native';

export const colors = {
  // Studio Black splash/intro canvas & obsidian exhibition surface
  studioBlack: '#0D0D0F',
  appBackground: '#0A0A0C',
  studioMat: '#111114',
  secondaryBackground: '#16161A',
  elevatedBackground: '#1F1F24',

  // Editorial inks (WCAG AA/AAA verified against #0A0A0C & #16161A)
  textPrimary: '#F3EFE6',
  textSecondary: '#9E9A92',
  textDisabled: '#686561',

  // Hairline architectural rules (preferred over heavy card borders)
  border: '#2C2B30',
  borderSubtle: '#1E1E22',
  hairlineLight: 'rgba(243, 239, 230, 0.12)',

  // Restrained vermilion-oxide accent
  accent: '#D76A52',
  accentPressed: '#B8543F',
  accentSoft: 'rgba(215, 106, 82, 0.14)',
  sealStamp: '#943F2C',
  error: '#E27B6A',
  success: '#7BA888',

  // Physical cardstock & thermal receipt paper materiality
  ticketPaper: '#EFE7D6',
  ticketPaperDeep: '#E4D9C4',
  ticketInk: '#26231F',
  ticketMuted: '#6D665C',
  ticketRule: 'rgba(38, 35, 31, 0.22)',
  ticketSubtleRule: 'rgba(38, 35, 31, 0.09)',

  thermalPaper: '#F3F0E8',
  thermalSecondaryPaper: '#E8E4DA',
  thermalInk: '#22211D',
  thermalMuted: '#625E57',
  thermalRule: 'rgba(34, 33, 29, 0.34)',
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
    fontSize: 54,
    lineHeight: 56,
    letterSpacing: -1.4,
  },
  display: {
    fontFamily: fontFamilies.display,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -0.7,
  },
  displayItalic: {
    fontFamily: fontFamilies.displayItalic,
    fontSize: 38,
    lineHeight: 42,
    letterSpacing: -0.4,
  },
  pageHeading: {
    fontFamily: fontFamilies.display,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: -0.4,
  },
  sectionHeading: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.1,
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
    fontFamily: fontFamilies.monoMedium,
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 1.1,
  },
  button: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0.15,
  },
  metadata: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 1.25,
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
  xxxxl: 48,
} as const;

export const layout = {
  screenPadding: spacing.lg,
  compactScreenPadding: spacing.md,
  touchTarget: 48,
  contentMaxWidth: 640,
} as const;

export const radii = {
  none: 0,
  small: 3,
  medium: 6,
  pill: 999,
} as const;

export const motion = {
  micro: 130,
  transition: 240,
  artifact: 420,
} as const;
