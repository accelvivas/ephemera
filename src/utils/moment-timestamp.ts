const MONTH_ABBREVIATIONS = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
] as const;

export interface LocalMomentParts {
  readonly year: number;
  readonly monthIndex: number; // 0-11
  readonly day: number; // 1-31
  readonly hours24: number; // 0-23
  readonly minutes: number; // 0-59
}

export function isValidMomentTimestamp(value: string): boolean {
  if (typeof value !== 'string') {
    return false;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 && !Number.isNaN(Date.parse(trimmed));
}

export function parseMomentDate(isoString: string): Date {
  if (isValidMomentTimestamp(isoString)) {
    return new Date(isoString);
  }
  return new Date();
}

export function formatMomentDate(isoString: string): string {
  const date = parseMomentDate(isoString);
  const day = String(date.getDate()).padStart(2, '0');
  const month = MONTH_ABBREVIATIONS[date.getMonth()] ?? 'JAN';
  const year = date.getFullYear();
  return `${day} ${month} ${year}`;
}

export function formatMomentTime(isoString: string): string {
  const date = parseMomentDate(isoString);
  const rawHours = date.getHours();
  const period = rawHours >= 12 ? 'PM' : 'AM';
  const hours12 = rawHours % 12 === 0 ? 12 : rawHours % 12;
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${String(hours12).padStart(2, '0')}:${minutes} ${period}`;
}

export function getLocalMomentParts(isoString: string): LocalMomentParts {
  const date = parseMomentDate(isoString);
  return {
    year: date.getFullYear(),
    monthIndex: date.getMonth(),
    day: date.getDate(),
    hours24: date.getHours(),
    minutes: date.getMinutes(),
  };
}

export function getDaysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function updateLocalMomentParts(
  isoString: string,
  patch: Partial<LocalMomentParts>
): string {
  const current = getLocalMomentParts(isoString);
  const year = Math.min(2100, Math.max(1900, patch.year ?? current.year));
  const rawMonth = patch.monthIndex ?? current.monthIndex;
  const monthIndex = ((rawMonth % 12) + 12) % 12;
  const maxDay = getDaysInMonth(year, monthIndex);
  const day = Math.min(maxDay, Math.max(1, patch.day ?? current.day));
  const rawHours = patch.hours24 ?? current.hours24;
  const hours24 = ((rawHours % 24) + 24) % 24;
  const rawMinutes = patch.minutes ?? current.minutes;
  const minutes = ((rawMinutes % 60) + 60) % 60;

  const updated = new Date(year, monthIndex, day, hours24, minutes, 0, 0);
  return updated.toISOString();
}

export function getMonthLabel(monthIndex: number): string {
  return MONTH_ABBREVIATIONS[((monthIndex % 12) + 12) % 12] ?? 'JAN';
}
