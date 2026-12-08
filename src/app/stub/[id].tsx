import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FlippableTicket, type TicketSide } from '@/components/ticket/flippable-ticket';
import { TicketBack } from '@/components/ticket/ticket-back';
import { TicketExportModal } from '@/components/ticket/ticket-export-modal';
import { ActionButton } from '@/components/ui/action-button';
import { AppHeader } from '@/components/ui/app-header';
import { AppScreen } from '@/components/ui/app-screen';
import { AppText } from '@/components/ui/app-text';
import { IconButton } from '@/components/ui/icon-button';
import { PrimaryButton } from '@/components/ui/primary-button';
import { UnavailableState } from '@/components/ui/unavailable-state';
import { useTicketPersistence } from '@/database/hooks';
import { ArchivedTicket } from '@/features/archive/archived-ticket';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { getValidTicketId } from '@/navigation/route-params';
import { useArchiveNavigation } from '@/navigation/use-archive-navigation';
import { colors, layout, radii, spacing } from '@/theme/tokens';
import { formatSerialNumber, type TicketRecord } from '@/types/ticket';

type Lookup = { readonly id: string; readonly result: TicketRecord | null | 'error' };

const TEMPLATE_LABEL = {
  classic_stub: 'CLASSIC STUB',
  thermal_receipt: 'THERMAL RECEIPT',
} as const;

export default function StubDetailScreen() {
  const router = useRouter();
  const { id: routeId } = useLocalSearchParams<{ id?: string | string[] }>();
  const id = getValidTicketId(routeId);
  const { goBack, goToArchive } = useArchiveNavigation();
  const { deleteTicket, getTicketById } = useTicketPersistence();
  const responsive = useResponsiveLayout();

  const [lookup, setLookup] = useState<Lookup>();
  const [side, setSide] = useState<TicketSide>('front');
  const [menuOpen, setMenuOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [fullNoteOpen, setFullNoteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadTicket = useCallback(() => {
    if (!id) return () => undefined;
    let active = true;
    void getTicketById(id)
      .then((result) => {
        if (active) {
          setLookup({ id, result });
        }
      })
      .catch(() => {
        if (active) {
          setLookup({ id, result: 'error' });
        }
      });
    return () => {
      active = false;
    };
  }, [getTicketById, id]);

  useFocusEffect(loadTicket);

  const result = lookup?.id === id ? lookup?.result : undefined;
  const ticket = result && result !== 'error' ? result : null;

  const handleToggleSide = useCallback(() => {
    setSide((current) => (current === 'front' ? 'back' : 'front'));
  }, []);

  const handleOpenEditor = useCallback(() => {
    if (!id) return;
    setMenuOpen(false);
    router.push({ pathname: '/stub/edit/[id]', params: { id } });
  }, [id, router]);

  const executeDelete = useCallback(async () => {
    if (!id || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      const outcome = await deleteTicket(id);
      if (outcome.deleted) {
        router.dismissTo('/');
        return;
      }
      setLookup({ id, result: null });
    } catch {
      setDeleteError('This memory couldn’t be deleted. Your collection is unchanged.');
    } finally {
      setIsDeleting(false);
    }
  }, [deleteTicket, id, isDeleting, router]);

  const handleRequestDelete = useCallback(() => {
    setMenuOpen(false);
    Alert.alert(
      'Delete this memory?',
      'This ticket and its locally stored photograph will be removed from your collection. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Memory',
          style: 'destructive',
          onPress: () => {
            void executeDelete();
          },
        },
      ]
    );
  }, [executeDelete]);

  if (!id || result === null) {
    return (
      <UnavailableState
        eyebrow="ARCHIVE / SAVED MEMORY"
        message="Return to the Archive to select a saved ticket."
        onBack={goBack}
        onReturnHome={goToArchive}
        title={id ? 'This memory could not be found.' : 'Invalid ticket reference.'}
      />
    );
  }

  const ticketWidth = ticket ? responsive.getTicketWidth(ticket.templateType, 'detail') : 300;
  const stackDock = responsive.isLargeFont;

  const eyebrowText = ticket
    ? `NO. ${formatSerialNumber(ticket.serialNumber)} · ${TEMPLATE_LABEL[ticket.templateType]}`
    : 'ARCHIVE';

  return (
    <AppScreen
      contentContainerStyle={styles.screenContent}
      fixedAction={
        ticket ? (
          <View style={styles.dockColumn}>
            {deleteError ? (
              <AppText
                accessibilityLiveRegion="polite"
                color={colors.error}
                style={styles.deleteError}
                variant="support"
              >
                {deleteError}
              </AppText>
            ) : null}

            {isDeleting ? (
              <View style={styles.deletingRow}>
                <ActivityIndicator color={colors.accent} size="small" />
                <AppText color={colors.textSecondary} variant="support">
                  Removing memory…
                </AppText>
              </View>
            ) : (
              <View style={stackDock ? styles.dockColumn : styles.dockRow}>
                <View style={stackDock ? undefined : styles.dockSecondary}>
                  <ActionButton
                    accessibilityLabel="Edit Memory"
                    disabled={isDeleting}
                    label="Edit"
                    onPress={handleOpenEditor}
                    variant="secondary"
                  />
                </View>
                <View style={stackDock ? undefined : styles.dockPrimary}>
                  <ActionButton
                    accessibilityLabel="Export Ticket"
                    disabled={isDeleting}
                    label="Export PNG"
                    onPress={() => setExportOpen(true)}
                    variant="primary"
                  />
                </View>
              </View>
            )}
          </View>
        ) : undefined
      }
      fixedHeader={
        <AppHeader
          backAccessibilityLabel="Back to Archive"
          eyebrow={eyebrowText}
          onBack={goBack}
          rightAction={
            ticket ? (
              <IconButton
                accessibilityLabel="Memory actions"
                disabled={isDeleting}
                onPress={() => setMenuOpen(true)}
              >
                <AppText color={colors.textPrimary} style={styles.menuGlyph}>
                  •••
                </AppText>
              </IconButton>
            ) : undefined
          }
          title="ARTIFACT"
          variant="compact"
        />
      }
      scrollable
    >
      <View style={styles.stage}>
        {result === 'error' ? (
          <View style={styles.errorBox}>
            <AppText accessibilityLiveRegion="polite" color={colors.error} variant="body">
              This memory couldn’t be loaded.
            </AppText>
            <PrimaryButton
              label="Retry"
              onPress={() => {
                setLookup(undefined);
                loadTicket();
              }}
            />
          </View>
        ) : ticket ? (
          <>
            <View style={styles.exhibitionPlinth}>
              <View style={[styles.plinthTick, styles.tickTL]} />
              <View style={[styles.plinthTick, styles.tickTR]} />
              <View style={[styles.plinthTick, styles.tickBL]} />
              <View style={[styles.plinthTick, styles.tickBR]} />

              <FlippableTicket
                accessibilityHint={
                  side === 'front'
                    ? 'Flips to reveal the back of this ticket'
                    : 'Flips to return to the front of this ticket'
                }
                accessibilityLabel={`${ticket.title}, ${
                  ticket.templateType === 'thermal_receipt' ? 'Thermal Receipt' : 'Classic Stub'
                }, serial ${formatSerialNumber(ticket.serialNumber)}, ${side} side`}
                back={(measuredHeight) => (
                  <TicketBack
                    backNote={ticket.backNote}
                    minHeight={measuredHeight}
                    onAddNote={handleOpenEditor}
                    onReadFullNote={() => setFullNoteOpen(true)}
                    serialNumber={ticket.serialNumber}
                    templateType={ticket.templateType}
                    validatedAt={ticket.validatedAt}
                    width={ticketWidth}
                  />
                )}
                front={<ArchivedTicket ticket={ticket} width={ticketWidth} />}
                layoutKey={ticketWidth}
                onFlip={handleToggleSide}
                side={side}
              />
            </View>

            {/* Architectural Front | Reverse Switcher */}
            <View style={styles.sideControls}>
              <View accessibilityRole="tablist" style={styles.sideRail}>
                {(
                  [
                    { id: 'front', label: 'Front' },
                    { id: 'back', label: 'Reverse' },
                  ] as const
                ).map((tab) => {
                  const active = side === tab.id;
                  return (
                    <Pressable
                      key={tab.id}
                      accessibilityLabel={`Show ${tab.label.toLowerCase()} of ticket`}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      disabled={isDeleting}
                      onPress={() => setSide(tab.id)}
                      style={({ pressed }) => [
                        styles.sideTab,
                        active ? styles.sideTabActive : undefined,
                        pressed ? styles.pressed : undefined,
                      ]}
                    >
                      <AppText
                        color={active ? colors.textPrimary : colors.textSecondary}
                        variant="metadata"
                      >
                        {tab.label.toUpperCase()}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
              <AppText color={colors.textDisabled} variant="metadata">
                TAP ARTIFACT TO TURN
              </AppText>
            </View>
          </>
        ) : (
          <ActivityIndicator
            accessibilityLabel="Loading saved memory"
            color={colors.accent}
            style={styles.loading}
          />
        )}
      </View>

      {/* Action Menu Modal */}
      <Modal
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
        transparent
        visible={menuOpen}
      >
        <Pressable onPress={() => setMenuOpen(false)} style={styles.menuBackdrop}>
          <Pressable
            onPress={() => undefined}
            style={[
              styles.menuSheet,
              {
                maxWidth: responsive.maxContentWidth,
                maxHeight: Math.round(responsive.availableHeight * 0.84),
                paddingBottom: Math.max(spacing.sm, responsive.insets.bottom + spacing.xs),
              },
            ]}
          >
            <View style={styles.sheetHandle} />
            <View style={styles.menuHeader}>
              <AppText color={colors.textSecondary} variant="metadata">
                ARTIFACT ACTIONS
              </AppText>
              {ticket ? (
                <AppText color={colors.textDisabled} variant="metadata">
                  NO. {formatSerialNumber(ticket.serialNumber)}
                </AppText>
              ) : null}
            </View>

            <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
              <Pressable
                accessibilityLabel="Edit Memory"
                accessibilityRole="button"
                onPress={handleOpenEditor}
                style={({ pressed }) => [styles.menuRow, pressed ? styles.pressed : undefined]}
              >
                <AppText variant="body">Edit Details &amp; Note</AppText>
                <AppText color={colors.textSecondary} variant="support">
                  Update title, caption, location, or reverse note
                </AppText>
              </Pressable>

              <Pressable
                accessibilityLabel="Export Ticket"
                accessibilityRole="button"
                onPress={() => {
                  setMenuOpen(false);
                  setExportOpen(true);
                }}
                style={({ pressed }) => [styles.menuRow, pressed ? styles.pressed : undefined]}
              >
                <AppText variant="body">Export High-Res PNG</AppText>
                <AppText color={colors.textSecondary} variant="support">
                  Proof, save to gallery, or share outside ephemera
                </AppText>
              </Pressable>

              <Pressable
                accessibilityLabel="Delete Memory"
                accessibilityRole="button"
                onPress={handleRequestDelete}
                style={({ pressed }) => [
                  styles.menuRow,
                  styles.menuRowLast,
                  pressed ? styles.pressed : undefined,
                ]}
              >
                <AppText color={colors.error} variant="body">
                  Delete Permanently
                </AppText>
                <AppText color={colors.textSecondary} variant="support">
                  Remove this ticket and its stored photograph
                </AppText>
              </Pressable>
            </ScrollView>

            <Pressable
              accessibilityLabel="Cancel"
              accessibilityRole="button"
              onPress={() => setMenuOpen(false)}
              style={({ pressed }) => [styles.menuCancel, pressed ? styles.pressed : undefined]}
            >
              <AppText color={colors.textSecondary} variant="button">
                Cancel
              </AppText>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {ticket ? (
        <TicketExportModal
          onClose={() => setExportOpen(false)}
          ticket={ticket}
          visible={exportOpen}
        />
      ) : null}

      {/* Full Back-Note Reader Modal */}
      <Modal
        animationType="fade"
        onRequestClose={() => setFullNoteOpen(false)}
        statusBarTranslucent
        visible={fullNoteOpen}
      >
        <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={styles.noteModalSafe}>
          <View
            style={[
              styles.noteModalInner,
              {
                maxWidth: responsive.maxContentWidth,
                paddingHorizontal: responsive.screenPadding,
              },
            ]}
          >
            <AppHeader
              backAccessibilityLabel="Close note"
              eyebrow={ticket ? `NO. ${formatSerialNumber(ticket.serialNumber)} · REVERSE` : undefined}
              onBack={() => setFullNoteOpen(false)}
              title="PRIVATE NOTE"
            />
            <ScrollView
              contentContainerStyle={styles.noteModalContent}
              showsVerticalScrollIndicator={false}
            >
              <AppText color={colors.textPrimary} style={styles.noteModalHeading} variant="displayItalic">
                A note to myself.
              </AppText>
              <AppText color={colors.textPrimary} style={styles.noteModalText} variant="body">
                {ticket?.backNote ?? ''}
              </AppText>
            </ScrollView>
            <View style={styles.noteModalFooter}>
              <PrimaryButton label="Close" onPress={() => setFullNoteOpen(false)} />
            </View>
          </View>
        </SafeAreaView>
      </Modal>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  screenContent: {
    paddingBottom: spacing.xxl,
  },
  menuGlyph: {
    fontSize: 16,
    letterSpacing: 1,
  },
  stage: {
    gap: spacing.lg,
    paddingTop: spacing.md,
  },
  exhibitionPlinth: {
    position: 'relative',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    alignItems: 'center',
  },
  plinthTick: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderColor: colors.border,
  },
  tickTL: {
    top: 0,
    left: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: StyleSheet.hairlineWidth,
  },
  tickTR: {
    top: 0,
    right: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  tickBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: StyleSheet.hairlineWidth,
  },
  tickBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  sideControls: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  sideRail: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: spacing.xl,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
    paddingHorizontal: spacing.md,
  },
  sideTab: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    marginBottom: -StyleSheet.hairlineWidth,
  },
  sideTabActive: {
    borderBottomColor: colors.accent,
  },
  errorBox: {
    gap: spacing.md,
    paddingVertical: spacing.xxl,
  },
  dockColumn: {
    gap: spacing.xs,
  },
  dockRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  dockSecondary: {
    flex: 1,
  },
  dockPrimary: {
    flex: 1.5,
  },
  deleteError: {
    textAlign: 'center',
  },
  deletingRow: {
    minHeight: layout.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  loading: {
    marginVertical: spacing.xxxl,
  },
  pressed: {
    opacity: 0.72,
  },
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 10, 12, 0.82)',
    justifyContent: 'flex-end',
    padding: spacing.md,
  },
  menuSheet: {
    width: '100%',
    maxWidth: layout.contentMaxWidth,
    alignSelf: 'center',
    backgroundColor: colors.studioMat,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.medium,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  sheetHandle: {
    width: 32,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  menuHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  menuRow: {
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
    gap: 2,
  },
  menuRowLast: {
    borderBottomColor: colors.border,
  },
  menuCancel: {
    minHeight: layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xxs,
  },
  noteModalSafe: {
    flex: 1,
    backgroundColor: colors.appBackground,
  },
  noteModalInner: {
    flex: 1,
    width: '100%',
    maxWidth: layout.contentMaxWidth,
    alignSelf: 'center',
    paddingHorizontal: layout.screenPadding,
  },
  noteModalContent: {
    paddingVertical: spacing.xl,
    gap: spacing.md,
  },
  noteModalHeading: {
    fontSize: 32,
    lineHeight: 44,
    paddingHorizontal: 2,
  },
  noteModalText: {
    fontSize: 16,
    lineHeight: 26,
  },
  noteModalFooter: {
    paddingVertical: spacing.sm,
  },
});
