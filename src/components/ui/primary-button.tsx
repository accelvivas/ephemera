import type { ReactNode } from 'react';

import { ActionButton } from '@/components/ui/action-button';

interface PrimaryButtonProps {
  accessibilityLabel?: string;
  disabled?: boolean;
  icon?: ReactNode;
  label: string;
  loading?: boolean;
  onPress: () => void;
}

export function PrimaryButton(props: PrimaryButtonProps) {
  return <ActionButton {...props} variant="primary" />;
}
