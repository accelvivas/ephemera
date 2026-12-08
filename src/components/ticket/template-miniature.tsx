import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors } from '@/theme/tokens';
import type { TicketTemplateType } from '@/types/ticket';

interface TemplateMiniatureProps {
  readonly templateType: TicketTemplateType;
}

export const TemplateMiniature = memo(function TemplateMiniature({
  templateType,
}: TemplateMiniatureProps) {
  if (templateType === 'thermal_receipt') {
    return (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.receipt}
      >
        <View style={styles.receiptBrand} />
        <View style={styles.dashedRule} />
        <View style={styles.receiptPhoto} />
        <View style={styles.receiptLineLong} />
        <View style={styles.receiptLineShort} />
        <View style={styles.receiptBarcode} />
      </View>
    );
  }

  if (templateType === 'boarding_pass') {
    return (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.boarding}
      >
        <View style={styles.boardingNavyTop} />
        <View style={styles.boardingBody}>
          <View style={styles.boardingPhoto} />
          <View style={styles.boardingLedger} />
        </View>
        <View style={styles.boardingPerf} />
        <View style={styles.boardingStub}>
          <View style={styles.boardingBarcode} />
        </View>
      </View>
    );
  }

  if (templateType === 'polaroid_stub') {
    return (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.polaroid}
      >
        <View style={styles.polaroidPhoto} />
        <View style={styles.polaroidTitleLine} />
        <View style={styles.polaroidPerf} />
        <View style={styles.polaroidStripDot} />
      </View>
    );
  }

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.stub}
    >
      <View style={styles.stubFrame}>
        <View style={styles.stubBody}>
          <View style={styles.stubPhoto} />
          <View style={styles.stubLine} />
          <View style={styles.stubSubline} />
        </View>
        <View style={styles.stubPerforation} />
        <View style={styles.stubCounterfoil}>
          <View style={styles.stubSerialMark} />
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  stub: {
    width: 56,
    height: 36,
    padding: 2.5,
    backgroundColor: colors.ticketPaper,
  },
  stubFrame: {
    flex: 1,
    flexDirection: 'row',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.ticketRule,
  },
  stubBody: {
    flex: 1,
    gap: 2.5,
    padding: 3.5,
  },
  stubPhoto: {
    flex: 1,
    backgroundColor: '#C5B8A0',
  },
  stubLine: {
    width: '78%',
    height: 2,
    backgroundColor: colors.ticketInk,
    opacity: 0.78,
  },
  stubSubline: {
    width: '48%',
    height: 1.5,
    backgroundColor: colors.ticketMuted,
    opacity: 0.65,
  },
  stubPerforation: {
    width: 1,
    marginVertical: 2.5,
    borderLeftWidth: 1,
    borderStyle: 'dashed',
    borderLeftColor: colors.ticketMuted,
  },
  stubCounterfoil: {
    width: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.ticketPaperDeep,
  },
  stubSerialMark: {
    width: 2.5,
    height: 14,
    backgroundColor: colors.sealStamp,
    opacity: 0.75,
  },
  receipt: {
    width: 28,
    height: 42,
    alignSelf: 'center',
    alignItems: 'center',
    gap: 2.5,
    paddingHorizontal: 3.5,
    paddingTop: 4,
    paddingBottom: 3.5,
    backgroundColor: colors.thermalPaper,
  },
  receiptBrand: {
    width: 16,
    height: 2,
    backgroundColor: colors.thermalInk,
  },
  dashedRule: {
    width: '100%',
    height: 1,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderStyle: 'dashed',
    borderBottomColor: colors.thermalMuted,
  },
  receiptPhoto: {
    width: '100%',
    height: 15,
    backgroundColor: '#6D6A63',
  },
  receiptLineLong: {
    width: '100%',
    height: 2,
    backgroundColor: colors.thermalInk,
  },
  receiptLineShort: {
    width: '64%',
    height: 1.5,
    alignSelf: 'flex-start',
    backgroundColor: colors.thermalMuted,
  },
  receiptBarcode: {
    width: '76%',
    height: 3,
    marginTop: 'auto',
    backgroundColor: colors.thermalInk,
    opacity: 0.55,
  },
  boarding: {
    width: 48,
    height: 40,
    backgroundColor: '#F0EBDD',
    overflow: 'hidden',
  },
  boardingNavyTop: {
    width: '100%',
    height: 7,
    backgroundColor: '#263B46',
  },
  boardingBody: {
    flex: 1,
    paddingHorizontal: 3.5,
    paddingTop: 3,
    gap: 2.5,
  },
  boardingPhoto: {
    width: '100%',
    height: 12,
    backgroundColor: '#C9C0AA',
  },
  boardingLedger: {
    width: '80%',
    height: 2,
    backgroundColor: '#263B46',
    opacity: 0.7,
  },
  boardingPerf: {
    width: '100%',
    height: 1,
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderBottomColor: 'rgba(38, 59, 70, 0.35)',
  },
  boardingStub: {
    height: 8,
    paddingHorizontal: 4,
    justifyContent: 'center',
  },
  boardingBarcode: {
    width: '55%',
    height: 3,
    backgroundColor: '#263B46',
    opacity: 0.65,
  },
  polaroid: {
    width: 34,
    height: 42,
    backgroundColor: '#EEE9DE',
    paddingHorizontal: 3,
    paddingTop: 3,
    paddingBottom: 3,
    alignItems: 'center',
    borderRadius: 1,
  },
  polaroidPhoto: {
    width: 28,
    height: 24,
    backgroundColor: '#C5BCAA',
  },
  polaroidTitleLine: {
    width: '72%',
    height: 2,
    marginTop: 4,
    backgroundColor: '#3D3731',
    opacity: 0.72,
  },
  polaroidPerf: {
    width: '100%',
    height: 1,
    marginTop: 'auto',
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderBottomColor: 'rgba(61, 55, 49, 0.28)',
  },
  polaroidStripDot: {
    width: 8,
    height: 2,
    marginTop: 2,
    alignSelf: 'flex-end',
    backgroundColor: '#A55B49',
    opacity: 0.85,
  },
});
