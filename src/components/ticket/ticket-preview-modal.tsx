import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ClassicTicket } from '@/components/ticket/classic-ticket';
import type { TicketRenderModel } from '@/components/ticket/ticket-render-model';
import { AppHeader } from '@/components/ui/app-header';
import { PrimaryButton } from '@/components/ui/primary-button';
import { colors, layout, spacing } from '@/theme/tokens';

interface TicketPreviewModalProps {
  readonly model: TicketRenderModel;
  readonly onClose: () => void;
  readonly visible: boolean;
}

export function TicketPreviewModal({ model, onClose, visible }: TicketPreviewModalProps) {
  return (
    <Modal
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      visible={visible}
    >
      <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={styles.safeArea}>
        <View style={styles.inner}>
          <AppHeader
            backAccessibilityLabel="Close ticket preview"
            eyebrow="STUDIO / LIVE PROOF"
            onBack={onClose}
            title="TICKET PREVIEW"
          />

          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <ClassicTicket model={model} mode="preview" />
          </ScrollView>

          <View style={styles.footer}>
            <PrimaryButton label="Close Preview" onPress={onClose} />
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.appBackground,
  },
  inner: {
    flex: 1,
    width: '100%',
    maxWidth: layout.contentMaxWidth,
    alignSelf: 'center',
    paddingHorizontal: layout.screenPadding,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: spacing.lg,
  },
  footer: {
    paddingVertical: spacing.sm,
  },
});
