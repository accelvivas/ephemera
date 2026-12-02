import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';

import type { TicketTemplateType } from '@/types/ticket';

export type LayoutBreakpoint = 'compact' | 'standard' | 'large' | 'expanded' | 'tablet';
export type LayoutOrientation = 'portrait' | 'landscape';

export interface ResponsiveLayoutMetrics {
  readonly windowWidth: number;
  readonly windowHeight: number;
  readonly insets: EdgeInsets;
  readonly availableWidth: number;
  readonly availableHeight: number;
  readonly contentWidth: number;
  readonly maxContentWidth: number;
  readonly screenPadding: number;
  readonly fontScale: number;
  readonly breakpoint: LayoutBreakpoint;
  readonly orientation: LayoutOrientation;
  readonly isCompact: boolean;
  readonly isStandard: boolean;
  readonly isLarge: boolean;
  readonly isExpanded: boolean;
  readonly isTablet: boolean;
  readonly isShortHeight: boolean;
  readonly isLargeFont: boolean;
  readonly isExtraLargeFont: boolean;
  readonly shouldStackControls: boolean;
  readonly archiveColumns: number;
  readonly archiveGridGutter: number;
  readonly archiveColumnWidth: number;
  readonly getTicketWidth: (
    templateType: TicketTemplateType,
    context?: 'detail' | 'seal' | 'stack' | 'editor' | 'modal'
  ) => number;
}

export function resolveBreakpoint(width: number): LayoutBreakpoint {
  if (width < 360) return 'compact';
  if (width < 400) return 'standard';
  if (width < 480) return 'large';
  if (width < 600) return 'expanded';
  return 'tablet';
}

export function resolveScreenPadding(breakpoint: LayoutBreakpoint): number {
  switch (breakpoint) {
    case 'compact':
      return 16;
    case 'standard':
      return 20;
    case 'large':
      return 24;
    case 'expanded':
      return 28;
    case 'tablet':
      return 32;
  }
}

export function resolveMaxContentWidth(breakpoint: LayoutBreakpoint): number {
  switch (breakpoint) {
    case 'tablet':
      return 840;
    case 'expanded':
      return 640;
    default:
      return 600;
  }
}

export function computeResponsiveLayout(
  windowWidth: number,
  windowHeight: number,
  fontScale: number,
  insets: EdgeInsets
): ResponsiveLayoutMetrics {
  const safeWidth = Math.max(240, windowWidth);
  const safeHeight = Math.max(320, windowHeight);
  const safeFontScale = Number.isFinite(fontScale) && fontScale > 0 ? fontScale : 1;

  const availableWidth = Math.max(240, safeWidth - insets.left - insets.right);
  const availableHeight = Math.max(280, safeHeight - insets.top - insets.bottom);

  const breakpoint = resolveBreakpoint(availableWidth);
  const orientation: LayoutOrientation = availableWidth > availableHeight ? 'landscape' : 'portrait';
  const screenPadding = resolveScreenPadding(breakpoint);
  const maxContentWidth = resolveMaxContentWidth(breakpoint);
  const contentWidth = Math.max(200, Math.min(availableWidth, maxContentWidth) - 2 * screenPadding);

  const isCompact = breakpoint === 'compact';
  const isStandard = breakpoint === 'standard';
  const isLarge = breakpoint === 'large';
  const isExpanded = breakpoint === 'expanded' || breakpoint === 'tablet';
  const isTablet = breakpoint === 'tablet';
  const isShortHeight = availableHeight < 640;
  const isLargeFont = safeFontScale >= 1.25;
  const isExtraLargeFont = safeFontScale >= 1.5;
  const shouldStackControls = isCompact || isLargeFont;

  // Archive grid column count:
  // - Tablet / unfolded (>= 600dp): 3 columns when each card stays >= 180dp wide
  // - Standard / Large / Expanded: 2 columns
  // - Compact (< 360dp): 2 columns when cards stay >= 134dp wide, otherwise 1 column
  const archiveGridGutter = isCompact ? 12 : isTablet ? 20 : 16;
  let archiveColumns = 2;
  if (isTablet && contentWidth >= 600) {
    archiveColumns = 3;
  } else if (contentWidth < 280) {
    archiveColumns = 1;
  }

  const archiveColumnWidth = Math.floor(
    (contentWidth - archiveGridGutter * (archiveColumns - 1)) / archiveColumns
  );

  const getTicketWidth = (
    templateType: TicketTemplateType,
    context: 'detail' | 'seal' | 'stack' | 'editor' | 'modal' = 'detail'
  ): number => {
    const isThermal = templateType === 'thermal_receipt';
    const horizontalInset = context === 'detail' || context === 'seal' ? 8 : context === 'editor' ? 24 : 0;
    const maxFit = Math.max(208, contentWidth - horizontalInset);

    if (context === 'editor') {
      return Math.min(maxFit, isThermal ? 264 : 320);
    }
    if (context === 'stack') {
      return Math.min(maxFit, isThermal ? 286 : 364);
    }
    if (context === 'modal') {
      return Math.min(maxFit, isThermal ? 292 : 368);
    }
    // detail & seal
    return Math.min(maxFit, isThermal ? 292 : 368);
  };

  return {
    windowWidth: safeWidth,
    windowHeight: safeHeight,
    insets,
    availableWidth,
    availableHeight,
    contentWidth,
    maxContentWidth,
    screenPadding,
    fontScale: safeFontScale,
    breakpoint,
    orientation,
    isCompact,
    isStandard,
    isLarge,
    isExpanded,
    isTablet,
    isShortHeight,
    isLargeFont,
    isExtraLargeFont,
    shouldStackControls,
    archiveColumns,
    archiveGridGutter,
    archiveColumnWidth,
    getTicketWidth,
  };
}

export function useResponsiveLayout(): ResponsiveLayoutMetrics {
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  return useMemo(
    () => computeResponsiveLayout(width, height, fontScale, insets),
    [fontScale, height, insets, width]
  );
}
