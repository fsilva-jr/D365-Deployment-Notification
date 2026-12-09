/**
 * Time helpers. Uses the IANA time zone database bundled with Node (full ICU),
 * so daylight saving time is handled automatically (e.g. AEST/AEDT).
 */

export function assertTimeZone(timeZone: string): void {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(new Date());
  } catch {
    throw new Error(`Invalid time zone '${timeZone}'. Use an IANA name such as 'Australia/Sydney'.`);
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Formats a date as e.g. "Wed 09 Dec 2026 09:09 AM AEDT". */
export function formatInTimeZone(date: Date, timeZone: string, locale = 'en-AU'): string {
  const parts = new Intl.DateTimeFormat(locale, {
    timeZone,
    weekday: 'short',
    day: '2-digit',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZoneName: 'short'
  }).formatToParts(date);

  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find(p => p.type === type)?.value ?? '';

  // Month names come from a fixed list: locale data varies (e.g. en-AU uses "July" and "Sept").
  const month = MONTHS[parseInt(get('month'), 10) - 1] ?? get('month');
  const weekday = get('weekday').substring(0, 3);
  const dayPeriod = get('dayPeriod').replace(/\./g, '').toUpperCase();
  return `${weekday} ${get('day')} ${month} ${get('year')} ${get('hour')}:${get('minute')} ${dayPeriod} ${get('timeZoneName')}`
    .replace(/\s+/g, ' ')
    .trim();
}

/** Formats a duration as e.g. "1h 05m". */
export function formatDuration(start: Date, end: Date): string {
  const totalMinutes = Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000));
  if (totalMinutes === 0) return '< 1m';
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}h ${minutes.toString().padStart(2, '0')}m`;
}

export function parseIsoDate(value: string | undefined): Date | undefined {
  if (!value) return undefined;
  const d = new Date(value);
  return isNaN(d.getTime()) ? undefined : d;
}
