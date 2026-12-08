import { useLocalSearchParams, useNavigation, usePreventRemove, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import type { TicketSide } from '@/components/ticket/flippable-ticket';
import { getTemplateDefinition } from '@/components/ticket/template-registry';
import { TicketBack } from '@/components/ticket/ticket-back';
import { createTicketRenderModelFromRecord } from '@/components/ticket/ticket-render-model';
import { TicketRenderer } from '@/components/ticket/ticket-renderer';
import { AppHeader } from '@/components/ui/app-header';
import { AppScreen } from '@/components/ui/app-screen';
import { AppText } from '@/components/ui/app-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextField } from '@/components/ui/text-field';
import { UnavailableState } from '@/components/ui/unavailable-state';
import { useTicketPersistence } from '@/database/hooks';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { getValidTicketId } from '@/navigation/route-params';
import { useArchiveNavigation } from '@/navigation/use-archive-navigation';
import { prepareThermalArchivePhoto } from '@/services/archivePhoto';
import { isAppOwnedImageRef, resolveImageUri } from '@/services/imageStorage';
import { colors, spacing } from '@/theme/tokens';
import {
  formatSerialNumber,
  TICKET_CONSTRAINTS,
  type TicketRecord,
} from '@/types/ticket';
import { formatMomentDate, formatMomentTime } from '@/utils/moment-timestamp';

type Lookup = { readonly id: string; readonly result: TicketRecord | null | 'error' };

interface EditFormState {
  readonly title: string;
  readonly caption: string;
  readonly locationName: string;
  readonly backNote: string;
}

function normalizeNullable(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function resolvePhotoSafely(imageRef: string): string | null {
  try {
    return isAppOwnedImageRef(imageRef) ? resolveImageUri(imageRef) : null;
  } catch {
    return null;
  }
}

export default function EditStubScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { id: routeId } = useLocalSearchParams<{ id?: string | string[] }>();
  const id = getValidTicketId(routeId);
  const { goBack, goToArchive } = useArchiveNavigation();
  const { getTicketById, updateTicket } = useTicketPersistence();
  const responsive = useResponsiveLayout();

  const [lookup, setLookup] = useState<Lookup>();
  const [retry, setRetry] = useState(0);
  const [form, setForm] = useState<EditFormState | null>(null);
  const [previewSide, setPreviewSide] = useState<TicketSide>('front');
  const [thermalPhoto, setThermalPhoto] = useState<string | null>(null);

  const [titleError, setTitleError] = useState<string | null>(null);
  const [captionError, setCaptionError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [allowExit, setAllowExit] = useState(false);

  const initializedIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let active = true;
    void getTicketById(id)
      .then((result) => {
        if (!active) return;
        setLookup({ id, result });
        if (result && initializedIdRef.current !== result.id) {
          initializedIdRef.current = result.id;
          setForm({
            title: result.title,
            caption: result.caption ?? '',
            locationName: result.locationName ?? '',
            backNote: result.backNote ?? '',
          });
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
  }, [getTicketById, id, retry]);

  const result = lookup?.id === id ? lookup?.result : undefined;
  const ticket = result && result !== 'error' ? result : null;

  useEffect(() => {
    if (
      !ticket ||
      ticket.templateType !== 'thermal_receipt' ||
      !isAppOwnedImageRef(ticket.imageUri)
    ) {
      return;
    }
    let active = true;
    void prepareThermalArchivePhoto(ticket.imageUri, () => active).then((uri) => {
      if (active) {
        setThermalPhoto(uri);
      }
    });
    return () => {
      active = false;
    };
  }, [ticket]);

  const isDirty = useMemo(() => {
    if (!ticket || !form) return false;
    return (
      form.title.trim() !== ticket.title ||
      normalizeNullable(form.caption) !== (ticket.caption ?? null) ||
      normalizeNullable(form.locationName) !== (ticket.locationName ?? null) ||
      normalizeNullable(form.backNote) !== (ticket.backNote ?? null)
    );
  }, [form, ticket]);

  usePreventRemove(isDirty && !isSaving && !allowExit, ({ data }) => {
    Alert.alert('Discard changes?', 'Your saved memory will remain unchanged.', [
      { text: 'Keep Editing', style: 'cancel' },
      {
        text: 'Discard Changes',
        style: 'destructive',
        onPress: () => {
          setAllowExit(true);
          navigation.dispatch(data.action);
        },
      },
    ]);
  });

  const previewModel = useMemo(() => {
    if (!ticket || !form) return null;
    const photoUri =
      ticket.templateType === 'thermal_receipt'
        ? thermalPhoto
        : resolvePhotoSafely(ticket.imageUri);
    const trimmedTitle = form.title.trim();

    return {
      ...createTicketRenderModelFromRecord(
        {
          ...ticket,
          title: trimmedTitle || ticket.title,
          caption: normalizeNullable(form.caption),
          locationName: normalizeNullable(form.locationName),
        },
        photoUri
      ),
      title: trimmedTitle,
    };
  }, [form, thermalPhoto, ticket]);

  const navigateBackToDetail = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    if (id) {
      router.replace({ pathname: '/stub/[id]', params: { id } });
      return;
    }
    goToArchive();
  }, [goToArchive, id, router]);

  const handleSave = useCallback(async () => {
    if (!ticket || !form || !id || isSaving) return;

    const trimmedTitle = form.title.trim();
    let valid = true;

    if (trimmedTitle.length === 0) {
      setTitleError('Enter a moment title.');
      valid = false;
    } else if (trimmedTitle.length > TICKET_CONSTRAINTS.titleMaxLength) {
      setTitleError(`Maximum ${TICKET_CONSTRAINTS.titleMaxLength} characters.`);
      valid = false;
    } else {
      setTitleError(null);
    }

    if (form.caption.trim().length > TICKET_CONSTRAINTS.captionMaxLength) {
      setCaptionError(`Maximum ${TICKET_CONSTRAINTS.captionMaxLength} characters.`);
      valid = false;
    } else {
      setCaptionError(null);
    }

    if (!valid) return;

    if (!isDirty) {
      setAllowExit(true);
      navigateBackToDetail();
      return;
    }

    const normalizedCaption = normalizeNullable(form.caption);
    const normalizedLocation = normalizeNullable(form.locationName);
    const normalizedBackNote = normalizeNullable(form.backNote);

    const locationChanged = normalizedLocation !== (ticket.locationName ?? null);
    const backNoteChanged = normalizedBackNote !== (ticket.backNote ?? null);

    if (locationChanged && normalizedLocation && normalizedLocation.length > TICKET_CONSTRAINTS.locationNameMaxLength) {
      setSaveError(`Location must be ${TICKET_CONSTRAINTS.locationNameMaxLength} characters or fewer.`);
      return;
    }

    if (backNoteChanged && normalizedBackNote && normalizedBackNote.length > TICKET_CONSTRAINTS.backNoteMaxLength) {
      setSaveError(`Back note must be ${TICKET_CONSTRAINTS.backNoteMaxLength} characters or fewer.`);
      return;
    }

    setIsSaving(true);
    setSaveError(null);

    try {
      const updated = await updateTicket(id, {
        title: trimmedTitle,
        caption: normalizedCaption,
        ...(locationChanged ? { locationName: normalizedLocation } : {}),
        ...(backNoteChanged ? { backNote: normalizedBackNote } : {}),
      });

      if (!updated) {
        setAllowExit(true);
        setLookup({ id, result: null });
        return;
      }

      setAllowExit(true);
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace({ pathname: '/stub/[id]', params: { id } });
      }
    } catch {
      setSaveError('Your changes couldn’t be saved.');
    } finally {
      setIsSaving(false);
    }
  }, [form, id, isDirty, isSaving, navigateBackToDetail, router, ticket, updateTicket]);

  if (!id || result === null) {
    return (
      <UnavailableState
        eyebrow="EDIT MEMORY"
        message="Return to the Archive to select a saved ticket."
        onBack={goBack}
        onReturnHome={goToArchive}
        title={id ? 'This memory could not be found.' : 'Invalid ticket reference.'}
      />
    );
  }

  const previewColumnWidth = responsive.isTablet
    ? Math.floor((responsive.contentWidth - spacing.xl) / 2) - spacing.lg
    : responsive.contentWidth - spacing.lg;

  const previewWidth = ticket
    ? Math.min(
        Math.max(200, previewColumnWidth),
        getTemplateDefinition(ticket.templateType).editorNaturalWidth
      )
    : 260;

  return (
    <AppScreen
      contentContainerStyle={styles.screenContent}
      fixedAction={
        ticket && form ? (
          <View style={styles.footerActions}>
            {saveError ? (
              <AppText
                accessibilityLiveRegion="polite"
                color={colors.error}
                style={styles.saveError}
                variant="support"
              >
                {saveError}
              </AppText>
            ) : null}
            <PrimaryButton
              label={isSaving ? 'Saving changes…' : saveError ? 'Retry Save' : 'Save Changes'}
              loading={isSaving}
              onPress={() => void handleSave()}
            />
          </View>
        ) : undefined
      }
      fixedHeader={
        <AppHeader
          backAccessibilityLabel="Cancel editing"
          eyebrow={ticket ? `NO. ${formatSerialNumber(ticket.serialNumber)}` : 'EDIT MEMORY'}
          onBack={goBack}
          title="EDIT ARTIFACT"
          variant="compact"
        />
      }
      keyboardAware
      scrollable
    >
      {result === 'error' ? (
        <View style={styles.errorBox}>
          <AppText accessibilityLiveRegion="polite" color={colors.error} variant="body">
            This memory couldn’t be loaded.
          </AppText>
          <PrimaryButton
            label="Retry"
            onPress={() => {
              setLookup(undefined);
              setRetry((value) => value + 1);
            }}
          />
        </View>
      ) : ticket && form && previewModel ? (
        <View style={responsive.isTablet ? styles.tabletLayout : undefined}>
          {/* Live Print Bench Preview */}
          <View style={[styles.previewStage, responsive.isTablet ? styles.tabletColumn : undefined]}>
            <View style={styles.previewTabRail}>
              <AppText color={colors.textDisabled} variant="metadata">
                LIVE PROOF
              </AppText>
              <View accessibilityRole="tablist" style={styles.sideTabs}>
                {(
                  [
                    { id: 'front', label: 'Front' },
                    { id: 'back', label: 'Reverse' },
                  ] as const
                ).map((option) => {
                  const selected = previewSide === option.id;
                  return (
                    <Pressable
                      key={option.id}
                      accessibilityLabel={`Preview ${option.label.toLowerCase()} side`}
                      accessibilityRole="tab"
                      accessibilityState={{ selected }}
                      onPress={() => setPreviewSide(option.id)}
                      style={({ pressed }) => [
                        styles.sideTab,
                        selected ? styles.sideTabActive : undefined,
                        pressed ? styles.pressed : undefined,
                      ]}
                    >
                      <AppText
                        color={selected ? colors.textPrimary : colors.textSecondary}
                        variant="metadata"
                      >
                        {option.label.toUpperCase()}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.previewWrap}>
              {previewSide === 'front' ? (
                <TicketRenderer model={previewModel} mode="detail" width={previewWidth} />
              ) : (
                <TicketBack
                  backNote={normalizeNullable(form.backNote)}
                  serialNumber={ticket.serialNumber}
                  templateType={ticket.templateType}
                  validatedAt={ticket.validatedAt}
                  width={previewWidth}
                />
              )}
            </View>
          </View>

          <View style={responsive.isTablet ? styles.tabletColumn : undefined}>
            {/* Hairline Archival Dossier Ledger (Immutable Record) */}
            <View
              style={[
                styles.dossierLedger,
                responsive.isTablet ? styles.dossierLedgerTablet : undefined,
              ]}
            >
              <View style={styles.dossierMetaRow}>
                <AppText color={colors.textSecondary} variant="metadata">
                  NO. {formatSerialNumber(ticket.serialNumber)} ·{' '}
                  {ticket.templateType === 'thermal_receipt' ? 'THERMAL RECEIPT' : 'CLASSIC STUB'}
                </AppText>
                <AppText color={colors.textDisabled} variant="metadata">
                  SEALED {formatMomentDate(ticket.validatedAt)}
                </AppText>
              </View>
              <AppText color={colors.textDisabled} variant="support">
                Captured {formatMomentDate(ticket.momentAt)} at {formatMomentTime(ticket.momentAt)}.
                Serial, photograph, date, and seal record are permanent.
              </AppText>
            </View>

            {/* Editable Metadata Form */}
            <View style={styles.fields}>
              <TextField
                autoCapitalize="sentences"
                disabled={isSaving}
                error={titleError ?? undefined}
                label="Moment Title"
                maxLength={TICKET_CONSTRAINTS.titleMaxLength}
                onChangeText={(value) => {
                  setForm((current) => (current ? { ...current, title: value } : current));
                  if (
                    titleError &&
                    value.trim().length > 0 &&
                    value.trim().length <= TICKET_CONSTRAINTS.titleMaxLength
                  ) {
                    setTitleError(null);
                  }
                }}
                placeholder="A name for this moment"
                showCharacterCount
                value={form.title}
              />

              <TextField
                autoCapitalize="sentences"
                disabled={isSaving}
                error={captionError ?? undefined}
                label="Caption"
                maxLength={TICKET_CONSTRAINTS.captionMaxLength}
                multiline
                onChangeText={(value) => {
                  setForm((current) => (current ? { ...current, caption: value } : current));
                  if (captionError && value.trim().length <= TICKET_CONSTRAINTS.captionMaxLength) {
                    setCaptionError(null);
                  }
                }}
                placeholder="What do you want to remember?"
                showCharacterCount
                value={form.caption}
              />

              <TextField
                autoCapitalize="words"
                disabled={isSaving}
                label="Location"
                maxLength={100}
                onChangeText={(value) => {
                  setForm((current) => (current ? { ...current, locationName: value } : current));
                }}
                placeholder="City or venue"
                value={form.locationName}
              />

              <TextField
                autoCapitalize="sentences"
                disabled={isSaving}
                label="Reverse Note (Private)"
                maxLength={280}
                multiline
                onChangeText={(value) => {
                  setForm((current) => (current ? { ...current, backNote: value } : current));
                }}
                onFocus={() => setPreviewSide('back')}
                placeholder="A private note for the reverse"
                showCharacterCount
                value={form.backNote}
              />
            </View>
          </View>
        </View>
      ) : (
        <ActivityIndicator
          accessibilityLabel="Loading memory editor"
          color={colors.accent}
          style={styles.loading}
        />
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  screenContent: {
    paddingBottom: spacing.xxxl,
  },
  errorBox: {
    gap: spacing.md,
    paddingVertical: spacing.xxl,
  },
  loading: {
    marginVertical: spacing.xxxl,
  },
  tabletLayout: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xl,
    marginTop: spacing.md,
  },
  tabletColumn: {
    flex: 1,
    minWidth: 0,
    marginTop: 0,
  },
  dossierLedgerTablet: {
    marginTop: 0,
  },
  previewStage: {
    marginTop: spacing.md,
    backgroundColor: colors.studioMat,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.lg,
  },
  previewTabRail: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
    marginBottom: spacing.md,
  },
  sideTabs: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  sideTab: {
    minHeight: 38,
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    marginBottom: -StyleSheet.hairlineWidth,
  },
  sideTabActive: {
    borderBottomColor: colors.accent,
  },
  previewWrap: {
    alignItems: 'center',
  },
  dossierLedger: {
    marginTop: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    gap: spacing.xs,
  },
  dossierMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  fields: {
    marginTop: spacing.xl,
    gap: spacing.xl,
  },
  footerActions: {
    gap: spacing.xs,
  },
  saveError: {
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.72,
  },
});
