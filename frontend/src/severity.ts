import type { Intent } from '@blueprintjs/core';
import type { Severity } from './codingStyle';

/** Labels and colors of the coding style severities, most severe first. */
export const SEVERITIES: Record<Severity, { label: string; intent: Intent }> = {
  major: { label: 'Major', intent: 'danger' },
  minor: { label: 'Minor', intent: 'warning' },
  info: { label: 'Info', intent: 'primary' },
};
