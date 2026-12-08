/**
 * Strict Indian Standard Time (IST — Asia/Kolkata, UTC+05:30) date utilities.
 * Guarantees Today / Yesterday / Last 7 Days filters align with IST 12:00 AM,
 * never UTC server midnight.
 */
const IST_TIMEZONE = 'Asia/Kolkata';

const istYmdFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: IST_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const istDisplayDateFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIMEZONE,
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const istDisplayDateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIMEZONE,
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

/** Returns YYYY-MM-DD in Asia/Kolkata timezone */
export function getIstDateKey(input: string | Date): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return '';
  return istYmdFormatter.format(d);
}

/** Returns YYYY-MM-DD in IST shifted by `offsetDays` (e.g. 0 = today, -1 = yesterday) */
export function getIstRelativeDateKey(offsetDays: number): string {
  // Shift current timestamp by offsetDays * 24h and format in IST
  const shifted = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  return istYmdFormatter.format(shifted);
}

export function isTodayIst(isoDate: string): boolean {
  return getIstDateKey(isoDate) === getIstRelativeDateKey(0);
}

export function isYesterdayIst(isoDate: string): boolean {
  return getIstDateKey(isoDate) === getIstRelativeDateKey(-1);
}

export function isLast7DaysIst(isoDate: string): boolean {
  const key = getIstDateKey(isoDate);
  if (!key) return false;
  const cutoff = getIstRelativeDateKey(-6); // Today + previous 6 calendar IST days = 7 days
  return key >= cutoff;
}

export function formatDateIst(input: string | Date): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return '-';
  return istDisplayDateFormatter.format(d);
}

export function formatDateTimeIst(input: string | Date): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return '-';
  return istDisplayDateTimeFormatter.format(d);
}
