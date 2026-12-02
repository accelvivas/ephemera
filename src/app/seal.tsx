import { usePreventRemove, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Alert,
  AppState,
  BackHandler,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { SealTear, sealHaptic } from '@/components/ticket/seal-tear';
import {
  createTicketRenderModelFromDraft,
  createTicketRenderModelFromRecord,
} from '@/components/ticket/ticket-render-model';
import { TicketRenderer } from '@/components/ticket/ticket-renderer';
import type { RenderTearParts } from '@/components/ticket/ticket-seal-parts';
import { ActionButton } from '@/components/ui/action-button';
import { AppHeader } from '@/components/ui/app-header';
import { AppScreen } from '@/components/ui/app-screen';
import { AppText } from '@/components/ui/app-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { UnavailableState } from '@/components/ui/unavailable-state';
import { getUserFacingStorageMessage, isEphemeraStorageError } from '@/database/errors';
import { useTicketPersistence } from '@/database/hooks';
import { useTicketDraft } from '@/features/ticket-draft/ticket-draft-context';
import { validateTicketDraft } from '@/features/ticket-draft/validate-ticket-draft';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { colors, layout, radii, spacing } from '@/theme/tokens';
import { formatSerialNumber, type SaveValidatedTicketInput, type TicketRecord } from '@/types/ticket';

type SealState =
  | { readonly phase: 'idle' | 'tearing' | 'resetting' | 'committing' }
  | { readonly phase: 'sealed'; readonly record: TicketRecord }
  | { readonly phase: 'error'; readonly message: string; readonly uncertain: boolean };

const HOLD_DURATION = 1250;

function HoldToSeal({ onComplete }: { readonly onComplete: () => void }) {
  const fill = useSharedValue(0);
  const progress = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  const hold = Gesture.LongPress()
    .minDuration(HOLD_DURATION)
    .maxDistance(12)
    .onBegin(() => {
      fill.value = withTiming(1, { duration: HOLD_DURATION });
    })
    .onStart(() => {
      scheduleOnRN(onComplete);
    })
    .onFinalize(() => {
      fill.value = 0;
    });

  return (
    <GestureDetector gesture={hold}>
      <View
        accessibilityLabel="Hold to seal visually. Use Confirm Seal for a tap alternative."
        accessible
        collapsable={false}
        style={styles.hold}
      >
        <Animated.View pointerEvents="none" style={[styles.holdFill, progress]} />
        <AppText color={colors.textPrimary} variant="button">
          Hold to Seal
        </AppText>
      </View>
    </GestureDetector>
  );
}

export default function SealScreen() {
  const router = useRouter();
  const responsive = useResponsiveLayout();
  const { draft, resetDraft, setFinalizationLock } = useTicketDraft();
  const { saveTicket, getTicketImageUri } = useTicketPersistence();
  const [state, setState] = useState<SealState>({ phase: 'idle' });
  const stateRef = useRef(state);
  const [alternative, setAlternative] = useState(false);
  const [detached, setDetached] = useState(false);
  const [interactionEpoch, setInteractionEpoch] = useState(0);
  const epochRef = useRef(0);
  const mounted = useRef(false);
  const snapshot = useRef<SaveValidatedTicketInput | null>(null);

  const transition = useCallback((next: SealState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') return;
      const phase = stateRef.current.phase;
      if (phase === 'idle' || phase === 'tearing' || phase === 'resetting') {
        transition({ phase: 'idle' });
        epochRef.current += 1;
        setInteractionEpoch(epochRef.current);
      }
    });
    return () => {
      mounted.current = false;
      subscription.remove();
    };
  }, [transition]);

  const errors = useMemo(() => validateTicketDraft(draft), [draft]);
  const invalid = errors.photo ?? errors.title ?? errors.template ?? errors.details;
  const record = state.phase === 'sealed' ? state.record : null;
  const model = useMemo(
    () =>
      record
        ? createTicketRenderModelFromRecord(record, getTicketImageUri(record))
        : createTicketRenderModelFromDraft(draft),
    [draft, getTicketImageUri, record]
  );

  const goToArchive = useCallback(() => router.dismissTo('/'), [router]);
  const goToEditing = useCallback(() => router.dismissTo('/create'), [router]);
  const inspectArtifact = useCallback(() => {
    if (!record) return;
    router.replace({ pathname: '/stub/[id]', params: { id: record.id } });
  }, [record, router]);

  const navigationLocked =
    state.phase === 'committing' || (state.phase === 'error' && state.uncertain);
  usePreventRemove(navigationLocked, () => {});

  useEffect(() => {
    if (state.phase !== 'sealed') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      goToArchive();
      return true;
    });
    return () => subscription.remove();
  }, [goToArchive, state.phase]);

  const finalize = useCallback(
    async (epoch: number) => {
      const phase = stateRef.current.phase;
      if (
        !mounted.current ||
        epoch !== epochRef.current ||
        phase === 'committing' ||
        phase === 'sealed' ||
        (AppState.currentState && AppState.currentState !== 'active')
      ) {
        return;
      }

      if (!snapshot.current) {
        const validation = validateTicketDraft(draft);
        const issue =
          validation.photo ?? validation.title ?? validation.template ?? validation.details;
        if (issue || !draft.photo) {
          transition({
            phase: 'error',
            message: issue ?? 'Select a photograph to continue.',
            uncertain: false,
          });
          return;
        }
        snapshot.current = {
          id: draft.id,
          title: draft.title,
          caption: draft.caption,
          backNote: draft.backNote,
          locationName: draft.locationName,
          momentAt: draft.momentAt,
          templateType: draft.templateType,
          sourceImageUri: draft.photo.uri,
        };
      }

      setFinalizationLock(true);
      transition({ phase: 'committing' });
      try {
        const savedRecord = await saveTicket(snapshot.current);
        setFinalizationLock(false);
        resetDraft();
        if (!mounted.current) return;
        transition({ phase: 'sealed', record: savedRecord });
        if (AppState.currentState === 'active') void sealHaptic('saved');
      } catch (error) {
        const uncertain = isEphemeraStorageError(error) && error.code === 'SAVE_OUTCOME_UNKNOWN';
        if (!uncertain) setFinalizationLock(false);
        if (mounted.current) {
          transition({ phase: 'error', message: getUserFacingStorageMessage(error), uncertain });
        }
      }
    },
    [draft, resetDraft, saveTicket, setFinalizationLock, transition]
  );

  const onBegin = useCallback(() => {
    if (mounted.current && stateRef.current.phase === 'idle') transition({ phase: 'tearing' });
  }, [transition]);
  const onReset = useCallback(() => {
    if (mounted.current && stateRef.current.phase === 'tearing') transition({ phase: 'resetting' });
  }, [transition]);
  const onIdle = useCallback(() => {
    const phase = stateRef.current.phase;
    if (mounted.current && (phase === 'tearing' || phase === 'resetting')) {
      transition({ phase: 'idle' });
    }
  }, [transition]);
  const onDetached = useCallback(() => {
    if (mounted.current) setDetached(true);
  }, []);
  const onComplete = useCallback(() => {
    void finalize(interactionEpoch);
  }, [finalize, interactionEpoch]);

  const canTear = state.phase === 'idle' || state.phase === 'tearing';
  const saved = state.phase === 'sealed';
  const renderTearParts = useCallback<RenderTearParts>(
    (seam, counterfoil) => (
      <SealTear
        key={interactionEpoch}
        counterfoil={counterfoil}
        enabled={canTear}
        onBegin={onBegin}
        onComplete={onComplete}
        onDetached={onDetached}
        onIdle={onIdle}
        onReset={onReset}
        saved={saved}
        seam={seam}
      />
    ),
    [canTear, interactionEpoch, onBegin, onComplete, onDetached, onIdle, onReset, saved]
  );

  const confirm = () =>
    Alert.alert('Seal this memory?', 'This saves the ticket to your private archive.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Seal Memory', onPress: onComplete },
    ]);

  const sealedSerial = record ? `NO. ${formatSerialNumber(record.serialNumber)}` : null;

  const status =
    state.phase === 'sealed'
      ? `Preserved in your archive as ${sealedSerial}.`
      : state.phase === 'committing'
        ? 'Sealing artifact to your archive…'
        : state.phase === 'error'
          ? state.message
          : 'Tear across the perforation from left to right.';

  useEffect(() => {
    if (
      Platform.OS === 'ios' &&
      (state.phase === 'sealed' || state.phase === 'committing' || state.phase === 'error')
    ) {
      AccessibilityInfo.announceForAccessibility(status);
    }
  }, [state.phase, status]);

  if (invalid && state.phase === 'idle') {
    return (
      <UnavailableState
        eyebrow="SEAL / DRAFT"
        message={`${invalid} Use Back to return to the Print Studio.`}
        onBack={goToEditing}
        onReturnHome={goToArchive}
        title="Your ticket needs a draft."
      />
    );
  }

  return (
    <AppScreen
      contentContainerStyle={styles.content}
      fixedAction={
        <View style={styles.actions}>
          <AppText
            accessibilityLiveRegion="polite"
            color={
              state.phase === 'error'
                ? colors.error
                : state.phase === 'sealed'
                  ? colors.textPrimary
                  : colors.textSecondary
            }
            style={styles.status}
            variant="support"
          >
            {status}
          </AppText>

          {state.phase === 'sealed' ? (
            <View
              style={
                responsive.shouldStackControls ? styles.stackedActions : styles.sealedActionsRow
              }
            >
              <View style={responsive.shouldStackControls ? undefined : styles.sealedActionSecondary}>
                <ActionButton
                  accessibilityLabel="Inspect sealed artifact"
                  label="Inspect"
                  onPress={inspectArtifact}
                  variant="secondary"
                />
              </View>
              <View style={responsive.shouldStackControls ? undefined : styles.sealedActionPrimary}>
                <PrimaryButton label="Back to Archive" onPress={goToArchive} />
              </View>
            </View>
          ) : null}

          {state.phase === 'error' ? (
            <PrimaryButton
              label={state.uncertain ? 'Check Saved Memory' : 'Try Again'}
              onPress={onComplete}
            />
          ) : null}

          {canTear && !alternative ? (
            <ActionButton
              label="Can’t swipe? Use Hold or Tap"
              onPress={() => setAlternative(true)}
              variant="quiet"
            />
          ) : null}

          {state.phase === 'idle' && alternative ? (
            <View
              style={
                responsive.shouldStackControls ? styles.stackedActions : styles.alternativeRow
              }
            >
              <View style={responsive.shouldStackControls ? undefined : styles.alternativeFlex}>
                <HoldToSeal key={interactionEpoch} onComplete={onComplete} />
              </View>
              <View style={responsive.shouldStackControls ? undefined : styles.alternativeFlex}>
                <ActionButton label="Confirm Seal" onPress={confirm} variant="secondary" />
              </View>
            </View>
          ) : null}
        </View>
      }
      fixedHeader={
        <AppHeader
          backAccessibilityLabel={saved ? 'Return to Archive' : 'Return to Print Studio'}
          eyebrow={saved && sealedSerial ? `ARCHIVED · ${sealedSerial}` : 'TEAR TO SEAL'}
          onBack={navigationLocked ? undefined : saved ? goToArchive : goToEditing}
          title={saved ? 'SEALED' : 'SEAL MOMENT'}
          variant="minimal"
        />
      }
      scrollable
    >
      <View style={styles.stage}>
        <View style={[styles.cornerTick, styles.tickTL]} />
        <View style={[styles.cornerTick, styles.tickTR]} />
        <View style={[styles.cornerTick, styles.tickBL]} />
        <View style={[styles.cornerTick, styles.tickBR]} />

        <View style={styles.ticket}>
          <TicketRenderer
            model={model}
            renderTearParts={detached ? undefined : renderTearParts}
            width={responsive.getTicketWidth(model.templateType, 'seal')}
          />
        </View>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.xxxl,
  },
  stage: {
    position: 'relative',
    marginTop: spacing.md,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.xs,
    alignItems: 'center',
  },
  cornerTick: {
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
  ticket: {
    width: '100%',
  },
  actions: {
    gap: spacing.sm,
  },
  status: {
    textAlign: 'center',
  },
  sealedActionsRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  stackedActions: {
    gap: spacing.xs,
  },
  sealedActionSecondary: {
    flex: 1,
  },
  sealedActionPrimary: {
    flex: 1.5,
  },
  alternativeRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  alternativeFlex: {
    flex: 1,
  },
  hold: {
    minHeight: layout.touchTarget,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.studioMat,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.small,
  },
  holdFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: colors.accentPressed,
  },
});
