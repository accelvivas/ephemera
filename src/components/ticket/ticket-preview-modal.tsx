import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TicketRenderer } from '@/components/ticket/ticket-renderer';
import type { TicketRenderModel } from '@/components/ticket/ticket-render-model';
import { AppHeader } from '@/components/ui/app-header';
import { PrimaryButton } from '@/components/ui/primary-button';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { colors, spacing } from '@/theme/tokens';

interface TicketPreviewModalProps {
  readonly model: TicketRenderModel;
  readonly onClose: () => void;
  readonly visible: boolean;
}

export function TicketPreviewModal({ model, onClose, visible }: TicketPreviewModalProps) {
  const responsive = useResponsiveLayout();
  const ticketWidth = responsive.getTicketWidth(model.templateType, 'modal');

  return (
    <Modal
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      visible={visible}
    >
      <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={styles.safeArea}>
        <View
          style={[
            styles.inner,
            {
              maxWidth: responsive.maxContentWidth,
              paddingHorizontal: responsive.screenPadding,
            },
          ]}
        >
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
            <TicketRenderer model={model} mode="preview" width={ticketWidth} />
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
    alignSelf: 'center',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.lg,
  },
  footer: {
    paddingVertical: spacing.sm,
  },
});
