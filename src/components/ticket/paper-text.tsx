import type { ComponentProps } from 'react';

import { AppText } from '@/components/ui/app-text';

/**
 * Typography rendered as physical printed ink inside a ticket artifact.
 * Keeps canonical printed ticket proportions stable under system accessibility
 * font scaling, while interactive UI chrome and expanded note readers scale freely.
 */
export function PaperText(props: ComponentProps<typeof AppText>) {
  return <AppText allowFontScaling={false} {...props} />;
}
