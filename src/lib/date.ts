const JAKARTA_OFFSET_MS = 7 * 60 * 60 * 1000;

function toJakartaWallDate(date: Date): Date {
  return new Date(date.getTime() + JAKARTA_OFFSET_MS);
}

function formatYMDFromUTC(d: Date): string {
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getJakartaDateString(now: Date = new Date()): string {
  return formatYMDFromUTC(toJakartaWallDate(now));
}

export function getJakartaTomorrowString(now: Date = new Date()): string {
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  return formatYMDFromUTC(toJakartaWallDate(tomorrow));
}

export function getEarliestOrderDateJakarta(leadTimeHours: number, now: Date = new Date()): string {
  const safeHours = Math.max(0, Math.floor(leadTimeHours));
  const target = new Date(now.getTime() + safeHours * 60 * 60 * 1000);
  return formatYMDFromUTC(toJakartaWallDate(target));
}

const MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const DAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export function formatDateID(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (!match) return dateStr;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month, day));
  const weekday = DAYS_ID[utc.getUTCDay()];
  const monthName = MONTHS_ID[utc.getUTCMonth()];
  return `${weekday}, ${day} ${monthName} ${year}`;
}

export function formatDateTimeWIB(isoStr: string | null | undefined): string {
  if (!isoStr) return '-';
  const parsed = new Date(isoStr);
  if (Number.isNaN(parsed.getTime())) return isoStr;
  const wall = toJakartaWallDate(parsed);
  const day = wall.getUTCDate();
  const month = MONTHS_ID[wall.getUTCMonth()];
  const year = wall.getUTCFullYear();
  const hh = String(wall.getUTCHours()).padStart(2, '0');
  const mm = String(wall.getUTCMinutes()).padStart(2, '0');
  return `${day} ${month} ${year}, ${hh}:${mm} WIB`;
}
