import { Platform } from 'react-native';

export const colors = {
  canvas: '#0D0D0F',
  ink: '#F4EFE7',
  paper: '#D8CBB8',
  muted: '#8B8781',
  subtle: '#5F5C58',
  rule: '#2A292B',
  accent: '#C94932',
} as const;

export const fontFamilies = {
  sans: Platform.select({ ios: 'System', android: 'sans-serif', default: 'sans-serif' }),
  serif: Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' }),
  mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
} as const;

export const spacing = {
  small: 12,
  medium: 20,
  gutter: 24,
  page: 24,
  heroOffset: 48,
} as const;
