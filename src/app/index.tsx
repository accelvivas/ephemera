import { useRouter, type Href } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type LayoutChangeEvent,
  type ListRenderItemInfo,
} from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import Svg, { Line, Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { PaperText } from '@/components/ticket/paper-text';
import {
  ARCHIVE_FILTER_OPTIONS,
  getTemplateDefinition,
} from '@/components/ticket/template-registry';
import {
  buildPerforationBandPath,
  buildSerratedEdgePath,
} from '@/components/ticket/ticket-paper-geometry';
import { AppScreen } from '@/components/ui/app-screen';
import { AppText } from '@/components/ui/app-text';
import { CollapsibleStickyBar } from '@/components/ui/collapsible-sticky-bar';
import { EmptyState } from '@/components/ui/empty-state';
import { FilterChip } from '@/components/ui/filter-chip';
import { IconButton } from '@/components/ui/icon-button';
import { PrimaryButton } from '@/components/ui/primary-button';
import type { ArchiveTicket } from '@/database/ticketRepository';
import { ArchivedTicket } from '@/features/archive/archived-ticket';
import { useArchiveCollection } from '@/features/archive/use-archive-collection';
import { useTicketDraftActions } from '@/features/ticket-draft/ticket-draft-context';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { colors, fontFamilies, layout, radii, spacing } from '@/theme/tokens';
import { formatSerialNumber, type TicketFilter } from '@/types/ticket';
import { formatMomentDate } from '@/utils/moment-timestamp';

const NO_TICKETS: ArchiveTicket[] = [];
const ticketKey = (ticket: ArchiveTicket) => ticket.id;

const BlankArchiveStub = memo(function BlankArchiveStub({
  stubWidth,
}: {
  readonly stubWidth: number;
}) {
  const topPath = useMemo(() => buildSerratedEdgePath(stubWidth, 6, 'top', 10), [stubWidth]);
  const bottomPath = useMemo(() => buildSerratedEdgePath(stubWidth, 6, 'bottom', 10), [stubWidth]);
  const perfPath = useMemo(() => buildPerforationBandPath(stubWidth, 18, 7), [stubWidth]);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.specimenStage}
    >
      <View style={[styles.regTick, styles.regTopLeft]} />
      <View style={[styles.regTick, styles.regTopRight]} />
      <View style={[styles.regTick, styles.regBottomLeft]} />
      <View style={[styles.regTick, styles.regBottomRight]} />

      <View style={[styles.blankStubWrap, { width: stubWidth }]}>
        <Svg height={6} viewBox={`0 0 ${stubWidth} 6`} width={stubWidth}>
          <Path d={topPath} fill={colors.ticketPaper} />
        </Svg>

        <View style={styles.blankStubBody}>
          <View style={styles.blankStubOuterFrame}>
            <View style={styles.blankStubInnerFrame}>
              <View style={styles.blankStubTop}>
                <PaperText color={colors.ticketInk} style={styles.blankStubBrand}>
                  ephemera
                </PaperText>
                <PaperText color={colors.ticketMuted} style={styles.blankStubSerial}>
                  NO. 00001
                </PaperText>
              </View>

              <View style={styles.blankStubRule} />

              <View style={styles.blankStubWindow}>
                <PaperText color={colors.ticketInk} style={styles.blankStubPrompt}>
                  A quiet place{'\n'}for what remains.
                </PaperText>
              </View>
            </View>
          </View>
        </View>

        <Svg height={18} viewBox={`0 0 ${stubWidth} 18`} width={stubWidth}>
          <Path d={perfPath} fill={colors.ticketPaper} />
          <Line
            stroke="rgba(38, 35, 31, 0.34)"
            strokeDasharray="3 4"
            strokeWidth={1}
            x1={12}
            x2={stubWidth - 12}
            y1={9}
            y2={9}
          />
        </Svg>

        <View style={styles.blankStubFoot}>
          <PaperText color={colors.ticketMuted} style={styles.blankStubSerial}>
            PRIVATE EDITION
          </PaperText>
          <PaperText color={colors.sealStamp} style={styles.blankStubSerial}>
            ADMIT ONE
          </PaperText>
        </View>

        <Svg height={6} viewBox={`0 0 ${stubWidth} 6`} width={stubWidth}>
          <Path d={bottomPath} fill={colors.ticketPaper} />
        </Svg>
      </View>
    </View>
  );
});

export default function ArchiveScreen() {
  const router = useRouter();
  const { resetDraft } = useTicketDraftActions();
  const responsive = useResponsiveLayout();
  const reducedMotion = useReducedMotion();
  const listRef = useRef<FlatList<ArchiveTicket> | null>(null);
  const searchInputRef = useRef<ComponentRef<typeof TextInput> | null>(null);
  const searchFocusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const viewportHeightRef = useRef(0);
  const contentHeightRef = useRef(0);

  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [filter, setFilter] = useState<TicketFilter>('all');
  const [mode, setMode] = useState<'Grid' | 'Stack'>('Grid');
  const [stickyInteractive, setStickyInteractive] = useState(false);

  const mastheadHeightSV = useSharedValue(76);
  const canCollapseSV = useSharedValue(0);
  const collapseProgress = useSharedValue(0);
  const wasInteractiveSV = useSharedValue(0);

  useEffect(() => {
    return () => {
      if (searchFocusTimerRef.current !== null) {
        clearTimeout(searchFocusTimerRef.current);
        searchFocusTimerRef.current = null;
      }
    };
  }, []);

  const { tickets, status, total, refresh } = useArchiveCollection(search, filter);
  const grid = mode === 'Grid';
  const numColumns = grid ? responsive.archiveColumns : 1;
  const columnWidth = responsive.archiveColumnWidth;
  const stackClassicWidth = responsive.getTicketWidth('classic_stub', 'stack');
  const stackThermalWidth = responsive.getTicketWidth('thermal_receipt', 'stack');
  const stackBoardingWidth = responsive.getTicketWidth('boarding_pass', 'stack');
  const stackPolaroidWidth = responsive.getTicketWidth('polaroid_stub', 'stack');
  const emptyArchive = status === 'ready' && total === 0;
  const isSearching = search.trim().length > 0;
  const filtered = isSearching || filter !== 'all';
  const emptyStubWidth = Math.min(236, Math.max(188, Math.round(responsive.contentWidth * 0.68)));
  const mastheadFontSize = responsive.isCompact ? 34 : responsive.isTablet ? 48 : 42;

  const syncScrollability = useCallback(() => {
    const canScroll = !emptyArchive && contentHeightRef.current > viewportHeightRef.current + 32;
    canCollapseSV.set(canScroll ? 1 : 0);
    if (!canScroll) {
      collapseProgress.set(0);
      if (wasInteractiveSV.value === 1) {
        wasInteractiveSV.set(0);
        setStickyInteractive(false);
      }
    }
  }, [canCollapseSV, collapseProgress, emptyArchive, wasInteractiveSV]);

  useEffect(() => {
    if (emptyArchive) {
      canCollapseSV.set(0);
      collapseProgress.set(0);
      wasInteractiveSV.set(0);
    }
  }, [canCollapseSV, collapseProgress, emptyArchive, wasInteractiveSV]);

  const handleListLayout = useCallback(
    (event: LayoutChangeEvent) => {
      viewportHeightRef.current = Math.round(event.nativeEvent.layout.height);
      syncScrollability();
    },
    [syncScrollability]
  );

  const handleListContentSizeChange = useCallback(
    (_width: number, height: number) => {
      contentHeightRef.current = Math.round(height);
      syncScrollability();
    },
    [syncScrollability]
  );

  const handleMastheadLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const nextHeight = Math.round(event.nativeEvent.layout.height);
      if (nextHeight > 0) {
        mastheadHeightSV.set(nextHeight);
      }
    },
    [mastheadHeightSV]
  );

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      if (canCollapseSV.value === 0) {
        collapseProgress.set(0);
        if (wasInteractiveSV.value === 1) {
          wasInteractiveSV.set(0);
          scheduleOnRN(setStickyInteractive, false);
        }
        return;
      }

      const y = Math.max(0, event.contentOffset.y);
      const start = 16;
      const range = Math.max(48, mastheadHeightSV.value - 8);
      const next = Math.min(1, Math.max(0, (y - start) / range));
      collapseProgress.set(next);

      const nextInteractive = next > 0.5 ? 1 : 0;
      if (nextInteractive !== wasInteractiveSV.value) {
        wasInteractiveSV.set(nextInteractive);
        scheduleOnRN(setStickyInteractive, nextInteractive === 1);
      }
    },
  });

  const editorialMastheadStyle = useAnimatedStyle(() => {
    if (canCollapseSV.value === 0) {
      return { opacity: 1 };
    }
    return {
      opacity: interpolate(collapseProgress.value, [0, 0.85], [1, 0.14], Extrapolation.CLAMP),
    };
  });

  const scrollToTop = useCallback(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: !reducedMotion });
  }, [reducedMotion]);

  const createMemory = useCallback(() => {
    resetDraft();
    router.navigate('/create');
  }, [resetDraft, router]);

  const openTicket = useCallback(
    (id: string) => {
      router.push({ pathname: '/stub/[id]', params: { id } });
    },
    [router]
  );

  const openSettings = useCallback(() => {
    router.push('/settings' as Href);
  }, [router]);

  const toggleMode = useCallback(() => {
    collapseProgress.set(0);
    wasInteractiveSV.set(0);
    setStickyInteractive(false);
    setMode((current) => (current === 'Grid' ? 'Stack' : 'Grid'));
  }, [collapseProgress, wasInteractiveSV]);

  const focusSearchInput = useCallback(() => {
    if (searchFocusTimerRef.current !== null) {
      clearTimeout(searchFocusTimerRef.current);
      searchFocusTimerRef.current = null;
    }
    searchFocusTimerRef.current = setTimeout(() => {
      searchFocusTimerRef.current = null;
      searchInputRef.current?.focus();
    }, 80);
  }, []);

  const handleToggleSearch = useCallback(() => {
    setSearchOpen((current) => {
      const next = !current;
      if (searchFocusTimerRef.current !== null) {
        clearTimeout(searchFocusTimerRef.current);
        searchFocusTimerRef.current = null;
      }
      if (!next) {
        setSearch('');
      } else {
        focusSearchInput();
      }
      return next;
    });
  }, [focusSearchInput]);

  const handleStickySearchPress = useCallback(() => {
    setSearchOpen(true);
    scrollToTop();
    focusSearchInput();
  }, [focusSearchInput, scrollToTop]);

  const renderTicket = useCallback(
    ({ item }: ListRenderItemInfo<ArchiveTicket>) => {
      const templateDef = getTemplateDefinition(item.templateType);
      const stackWidth =
        item.templateType === 'thermal_receipt'
          ? stackThermalWidth
          : item.templateType === 'boarding_pass'
            ? stackBoardingWidth
            : item.templateType === 'polaroid_stub'
              ? stackPolaroidWidth
              : stackClassicWidth;
      const ticketWidth = grid
        ? Math.floor(columnWidth * templateDef.gridWidthFactor)
        : stackWidth;

      return (
        <View style={grid ? [styles.gridCell, { width: columnWidth }] : styles.stackCell}>
          <ArchivedTicket onOpen={openTicket} ticket={item} width={ticketWidth} />
          {!grid ? (
            <View style={styles.plateCaption}>
              <AppText color={colors.textSecondary} variant="metadata">
                NO. {formatSerialNumber(item.serialNumber)}
              </AppText>
              <AppText color={colors.textDisabled} variant="metadata">
                ·
              </AppText>
              <AppText color={colors.textSecondary} variant="metadata">
                {formatMomentDate(item.momentAt)}
              </AppText>
            </View>
          ) : null}
        </View>
      );
    },
    [
      columnWidth,
      grid,
      openTicket,
      stackBoardingWidth,
      stackClassicWidth,
      stackPolaroidWidth,
      stackThermalWidth,
    ]
  );

  const filteredTicketCount = tickets?.length;

  const header = useMemo(
    () => (
      <View style={styles.header}>
        <Animated.View
          onLayout={handleMastheadLayout}
          style={[styles.masthead, editorialMastheadStyle]}
        >
          <View style={styles.mastheadCopy}>
            <AppText
              accessibilityRole="header"
              style={[
                styles.mastheadTitle,
                { fontSize: mastheadFontSize, lineHeight: Math.round(mastheadFontSize * 1.3) },
              ]}
              variant="display"
            >
              ephemera
            </AppText>
            {total !== undefined && total > 0 ? (
              <AppText
                accessibilityLiveRegion="polite"
                color={colors.textSecondary}
                style={styles.countLine}
                variant="metadata"
              >
                {String(total).padStart(3, '0')} {total === 1 ? 'ARTIFACT KEPT' : 'ARTIFACTS KEPT'}
              </AppText>
            ) : (
              <AppText color={colors.textSecondary} style={styles.countLine} variant="metadata">
                PRIVATE MEMORY ARCHIVE
              </AppText>
            )}
          </View>

          <View style={styles.mastheadTools}>
            {!emptyArchive ? (
              <>
                <IconButton
                  accessibilityLabel={searchOpen ? 'Close search' : 'Search archive'}
                  onPress={handleToggleSearch}
                >
                  <AppText
                    color={searchOpen || isSearching ? colors.accent : colors.textPrimary}
                    style={styles.toolGlyph}
                  >
                    {searchOpen ? '✕' : '⌕'}
                  </AppText>
                </IconButton>

                <IconButton
                  accessibilityLabel={grid ? 'Switch to Stack view' : 'Switch to Grid view'}
                  onPress={toggleMode}
                >
                  <AppText color={colors.textPrimary} style={styles.toolGlyph}>
                    {grid ? '☰' : '⊞'}
                  </AppText>
                </IconButton>
              </>
            ) : null}

            <IconButton
              accessibilityLabel="Security and privacy settings"
              onPress={openSettings}
            >
              <AppText color={colors.textSecondary} style={styles.toolGlyph}>
                ⚙
              </AppText>
            </IconButton>
          </View>
        </Animated.View>

        {!emptyArchive && (searchOpen || isSearching) ? (
          <View style={styles.searchRail}>
            <TextInput
              ref={searchInputRef}
              accessibilityLabel="Search memories by title or location"
              autoCapitalize="none"
              onChangeText={setSearch}
              placeholder="Search title or place…"
              placeholderTextColor={colors.textDisabled}
              returnKeyType="search"
              selectionColor={colors.accent}
              style={styles.searchInput}
              value={search}
            />
            {search ? (
              <Pressable
                accessibilityLabel="Clear search"
                accessibilityRole="button"
                onPress={() => setSearch('')}
                style={styles.clearButton}
              >
                <AppText color={colors.accent} variant="metadata">
                  CLEAR
                </AppText>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {!emptyArchive ? (
          <View style={styles.indexRail}>
            <ScrollView
              contentContainerStyle={styles.filterGroup}
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.filterScroller}
            >
              {ARCHIVE_FILTER_OPTIONS.map(({ id, label }) => (
                <FilterChip
                  key={id}
                  label={label}
                  onPress={() => setFilter(id)}
                  selected={filter === id}
                />
              ))}
            </ScrollView>

            <AppText color={colors.textSecondary} style={styles.indexCount} variant="metadata">
              {filtered && filteredTicketCount !== undefined
                ? `${filteredTicketCount} FOUND`
                : 'NEWEST'}
            </AppText>
          </View>
        ) : null}

        {status === 'error' ? (
          <View style={styles.error}>
            <AppText accessibilityLiveRegion="polite" color={colors.error} variant="support">
              {filteredTicketCount !== undefined
                ? 'The archive couldn’t be refreshed.'
                : 'Your archive couldn’t be loaded.'}
            </AppText>
            <PrimaryButton label="Retry" onPress={refresh} />
          </View>
        ) : null}
      </View>
    ),
    [
      editorialMastheadStyle,
      emptyArchive,
      filter,
      filtered,
      filteredTicketCount,
      grid,
      handleMastheadLayout,
      handleToggleSearch,
      isSearching,
      mastheadFontSize,
      openSettings,
      refresh,
      search,
      searchOpen,
      status,
      toggleMode,
      total,
    ]
  );

  let emptyContent = null;
  if (status === 'loading') {
    emptyContent = (
      <ActivityIndicator
        accessibilityLabel="Loading collection"
        color={colors.accent}
        style={styles.loading}
      />
    );
  } else if (status === 'ready') {
    emptyContent = emptyArchive ? (
      <View style={styles.emptyArchiveWrap}>
        <BlankArchiveStub stubWidth={emptyStubWidth} />
        <View style={styles.emptyCopy}>
          <AppText accessibilityRole="header" style={styles.emptyHeading} variant="display">
            Every memory{' '}
            <AppText style={styles.emptyHeadingItalic} variant="displayItalic">
              starts somewhere.
            </AppText>
          </AppText>
          <AppText color={colors.textSecondary} style={styles.emptySub} variant="body">
            Turn an ordinary photograph into a collectible printed keepsake.
          </AppText>
        </View>
        <View style={styles.emptyAction}>
          <PrimaryButton label="Create Your First Memory" onPress={createMemory} />
        </View>
      </View>
    ) : (
      <View style={styles.noMatchesWrap}>
        <EmptyState
          actionLabel={isSearching ? 'Clear Search' : 'Show All'}
          description={
            isSearching
              ? 'No saved memories match that title or location.'
              : 'Switch to All to view your other sealed artifacts.'
          }
          onAction={isSearching ? () => setSearch('') : () => setFilter('all')}
          title={
            isSearching
              ? 'Nothing matched.'
              : filter === 'all'
                ? 'Nothing matched.'
                : getTemplateDefinition(filter).emptyFilterTitle
          }
        />
      </View>
    );
  }

  return (
    <AppScreen keyboardAware padded={false}>
      <View style={styles.root}>
        {!emptyArchive ? (
          <CollapsibleStickyBar
            horizontalPadding={responsive.screenPadding}
            interactive={stickyInteractive}
            left={
              <Pressable
                accessibilityHint="Scrolls back to the top of the archive"
                accessibilityLabel="ephemera archive"
                accessibilityRole="button"
                onPress={scrollToTop}
                style={({ pressed }) => [
                  styles.stickyBrandButton,
                  pressed ? styles.stickyPressed : undefined,
                ]}
              >
                <AppText style={styles.stickyWordmark} variant="display">
                  ephemera
                </AppText>
              </Pressable>
            }
            maxContentWidth={responsive.maxContentWidth}
            progress={collapseProgress}
            right={
              <>
                <IconButton
                  accessibilityLabel="Search archive"
                  onPress={handleStickySearchPress}
                >
                  <AppText
                    color={searchOpen || isSearching ? colors.accent : colors.textPrimary}
                    style={styles.toolGlyph}
                  >
                    ⌕
                  </AppText>
                </IconButton>
                <IconButton
                  accessibilityLabel="Security and privacy settings"
                  onPress={openSettings}
                >
                  <AppText color={colors.textSecondary} style={styles.toolGlyph}>
                    ⚙
                  </AppText>
                </IconButton>
              </>
            }
          />
        ) : null}

        <Animated.FlatList
          ref={listRef}
          key={`${mode}-${numColumns}`}
          ListEmptyComponent={emptyContent ?? undefined}
          ListHeaderComponent={header}
          columnWrapperStyle={
            numColumns > 1 ? [styles.gridRow, { gap: responsive.archiveGridGutter }] : undefined
          }
          contentContainerStyle={[
            styles.list,
            { paddingHorizontal: responsive.screenPadding },
            !emptyArchive ? styles.listWithFab : undefined,
          ]}
          data={tickets ?? NO_TICKETS}
          initialNumToRender={6}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          keyExtractor={ticketKey}
          maxToRenderPerBatch={6}
          numColumns={numColumns}
          onContentSizeChange={handleListContentSizeChange}
          onLayout={handleListLayout}
          onRefresh={refresh}
          onScroll={scrollHandler}
          refreshing={status === 'loading' && Boolean(tickets)}
          renderItem={renderTicket}
          scrollEventThrottle={16}
          updateCellsBatchingPeriod={40}
          windowSize={5}
        />

        {!emptyArchive ? (
          <View
            pointerEvents="box-none"
            style={[styles.fabDock, { right: responsive.screenPadding }]}
          >
            <Pressable
              accessibilityLabel="Create new memory"
              accessibilityRole="button"
              onPress={createMemory}
              style={({ pressed }) => [styles.fabButton, pressed ? styles.fabPressed : undefined]}
            >
            <AppText color={colors.ticketPaper} style={styles.fabPlus}>
              +
            </AppText>
            <AppText color={colors.ticketPaper} variant="button">
              New Memory
            </AppText>
          </Pressable>
        </View>
        ) : null}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    position: 'relative',
  },
  stickyBrandButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingRight: spacing.sm,
  },
  stickyPressed: {
    opacity: 0.72,
  },
  stickyWordmark: {
    fontSize: 24,
    lineHeight: 32,
    letterSpacing: -0.5,
    paddingHorizontal: 2,
  },
  list: {
    flexGrow: 1,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
  },
  listWithFab: {
    paddingBottom: 112,
  },
  header: {
    paddingBottom: spacing.md,
  },
  masthead: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingBottom: spacing.sm,
  },
  mastheadCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  mastheadTitle: {
    fontSize: 44,
    lineHeight: 58,
    letterSpacing: -0.8,
  },
  countLine: {
    marginTop: 2,
    letterSpacing: 1.4,
  },
  mastheadTools: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  toolGlyph: {
    fontSize: 20,
    lineHeight: 24,
  },
  searchRail: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: layout.touchTarget,
    borderBottomWidth: 1,
    borderBottomColor: colors.accent,
    marginBottom: spacing.xs,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingVertical: spacing.xs,
    color: colors.textPrimary,
    fontFamily: fontFamilies.sans,
    fontSize: 15,
    lineHeight: 22,
    includeFontPadding: true,
  },
  clearButton: {
    minHeight: layout.touchTarget,
    paddingLeft: spacing.sm,
    justifyContent: 'center',
  },
  indexRail: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  filterScroller: {
    flex: 1,
    minWidth: 0,
  },
  filterGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  indexCount: {
    flexShrink: 0,
  },
  gridRow: {
    alignItems: 'flex-start',
  },
  gridCell: {
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  stackCell: {
    alignItems: 'center',
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  plateCaption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  error: {
    gap: spacing.xs,
    marginTop: spacing.md,
  },
  loading: {
    marginVertical: spacing.xxxl,
  },
  emptyArchiveWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  specimenStage: {
    position: 'relative',
    padding: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  regTick: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderColor: colors.border,
  },
  regTopLeft: {
    top: 0,
    left: 0,
    borderTopWidth: 1,
    borderLeftWidth: 1,
  },
  regTopRight: {
    top: 0,
    right: 0,
    borderTopWidth: 1,
    borderRightWidth: 1,
  },
  regBottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 1,
    borderLeftWidth: 1,
  },
  regBottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 1,
    borderRightWidth: 1,
  },
  blankStubWrap: {
    transform: [{ rotate: '-1.4deg' }],
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.42,
    shadowRadius: 22,
    elevation: 10,
  },
  blankStubBody: {
    backgroundColor: colors.ticketPaper,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
  },
  blankStubOuterFrame: {
    borderWidth: 1,
    borderColor: colors.ticketRule,
    padding: 3,
  },
  blankStubInnerFrame: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.ticketRule,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  blankStubTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  blankStubBrand: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 9.5,
    lineHeight: 13,
    letterSpacing: 1.8,
  },
  blankStubSerial: {
    fontFamily: fontFamilies.mono,
    fontSize: 8.5,
    lineHeight: 12,
    letterSpacing: 1.1,
  },
  blankStubRule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.ticketRule,
  },
  blankStubWindow: {
    minHeight: 82,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
  },
  blankStubPrompt: {
    fontFamily: fontFamilies.displayItalic,
    fontSize: 22,
    lineHeight: 30,
    textAlign: 'center',
    paddingHorizontal: 4,
  },
  blankStubFoot: {
    backgroundColor: colors.ticketPaper,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  emptyCopy: {
    alignItems: 'center',
    marginTop: spacing.xl,
    maxWidth: 310,
  },
  emptyHeading: {
    textAlign: 'center',
    fontSize: 36,
    lineHeight: 48,
  },
  emptyHeadingItalic: {
    color: colors.ticketPaper,
  },
  emptySub: {
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  emptyAction: {
    width: '100%',
    maxWidth: 276,
    marginTop: spacing.xl,
  },
  noMatchesWrap: {
    paddingTop: spacing.xl,
  },
  fabDock: {
    position: 'absolute',
    bottom: spacing.lg,
  },
  fabButton: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.accent,
    borderRadius: radii.small,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.42,
    shadowRadius: 16,
    elevation: 9,
  },
  fabPressed: {
    backgroundColor: colors.accentPressed,
    transform: [{ scale: 0.98 }],
  },
  fabPlus: {
    fontSize: 18,
    lineHeight: 20,
  },
});
