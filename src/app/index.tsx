import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppScreen } from '@/components/ui/app-screen';
import { AppText } from '@/components/ui/app-text';
import { EmptyState } from '@/components/ui/empty-state';
import { FilterChip } from '@/components/ui/filter-chip';
import { useTicketCount } from '@/database/hooks';
import { colors, spacing } from '@/theme/tokens';

const filters = ['All', 'Classic', 'Receipt'] as const;
type ArchiveFilter = (typeof filters)[number];

function EmptyArchiveTicket() {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.artworkFrame}>
      <View style={styles.ticket}>
        <View style={[styles.notch, styles.notchLeft]} />
        <View style={[styles.notch, styles.notchRight]} />

        <View style={styles.ticketHeader}>
          <AppText color={colors.ticketMuted} variant="metadata">
            ARCHIVE ENTRY
          </AppText>
          <AppText color={colors.ticketMuted} variant="metadata">
            № 000
          </AppText>
        </View>

        <View style={styles.perforation} />

        <View style={styles.ticketBody}>
          <AppText color={colors.ticketInk} style={styles.ticketTitle} variant="pageHeading">
            Your first{`\n`}memory waits.
          </AppText>
          <AppText color={colors.ticketMuted} style={styles.ticketMark} variant="metadata">
            EPHEMERA / PRIVATE ISSUE
          </AppText>
        </View>
      </View>
    </View>
  );
}

export default function ArchiveScreen() {
  const router = useRouter();
  const [selectedFilter, setSelectedFilter] = useState<ArchiveFilter>('All');
  const { count: ticketCount, error: countError } = useTicketCount();
  const countLabel = countError
    ? countError
    : ticketCount === 1
      ? '1 moment kept'
      : `${ticketCount} moments kept`;

  return (
    <AppScreen contentContainerStyle={styles.screenContent} scrollable>
      <View style={styles.archiveHeader}>
        <AppText color={colors.accent} variant="metadata">
          YOUR PRIVATE COLLECTION
        </AppText>
        <AppText accessibilityRole="header" style={styles.brand} variant="brand">
          Ephemera
        </AppText>
        <AppText color={countError ? colors.error : colors.textSecondary} variant="support">
          {countLabel}
        </AppText>
      </View>

      <View accessibilityRole="tablist" style={styles.filters}>
        {filters.map((filter) => (
          <FilterChip
            key={filter}
            label={filter}
            onPress={() => setSelectedFilter(filter)}
            selected={selectedFilter === filter}
          />
        ))}
      </View>

      <View style={styles.emptyArea}>
        <EmptyState
          actionLabel="Create Your First Ticket"
          artwork={<EmptyArchiveTicket />}
          description="Every memory starts somewhere."
          onAction={() => router.navigate('/create')}
          title="Nothing here. Yet."
        />
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  screenContent: {
    paddingTop: spacing.xl,
  },
  archiveHeader: {
    paddingTop: spacing.xs,
  },
  brand: {
    marginTop: spacing.xs,
  },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xl,
  },
  emptyArea: {
    flex: 1,
    justifyContent: 'center',
    paddingTop: spacing.xxxl,
    paddingBottom: spacing.lg,
  },
  artworkFrame: {
    width: '100%',
    maxWidth: 308,
    padding: spacing.xs,
    backgroundColor: colors.secondaryBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  ticket: {
    minHeight: 188,
    padding: spacing.lg,
    overflow: 'hidden',
    backgroundColor: colors.ticketPaper,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.ticketMuted,
  },
  notch: {
    position: 'absolute',
    top: 61,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.secondaryBackground,
  },
  notchLeft: {
    left: -10,
  },
  notchRight: {
    right: -10,
  },
  ticketHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  perforation: {
    marginTop: spacing.md,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderTopColor: colors.ticketMuted,
  },
  ticketBody: {
    flex: 1,
    justifyContent: 'space-between',
    paddingTop: spacing.md,
  },
  ticketTitle: {
    fontSize: 27,
    lineHeight: 29,
  },
  ticketMark: {
    alignSelf: 'flex-end',
  },
});
