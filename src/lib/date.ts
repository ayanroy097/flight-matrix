const DAY_MS = 86_400_000;

export function parseIsoDate(date: string): Date {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) throw new Error(`Invalid date: ${date}`);
  return parsed;
}

export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const value = parseIsoDate(date);
  value.setUTCDate(value.getUTCDate() + days);
  return isoDate(value);
}

export function daysBetween(start: string, end: string): number {
  return Math.round((parseIsoDate(end).getTime() - parseIsoDate(start).getTime()) / DAY_MS);
}

export function monthBounds(month: string): { first: string; last: string } {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new Error(`Invalid month: ${month}`);
  const [year, monthNumber] = month.split("-").map(Number);
  if (monthNumber < 1 || monthNumber > 12) throw new Error(`Invalid month: ${month}`);
  const first = new Date(Date.UTC(year, monthNumber - 1, 1));
  const last = new Date(Date.UTC(year, monthNumber, 0));
  return { first: isoDate(first), last: isoDate(last) };
}

export function datesInMonth(month: string): string[] {
  const { first, last } = monthBounds(month);
  const result: string[] = [];
  for (let cursor = first; cursor <= last; cursor = addDays(cursor, 1)) result.push(cursor);
  return result;
}

export function stayPairs(
  month: string,
  minStayDays: number,
  maxStayDays: number,
): Array<{ outboundDate: string; returnDate: string; stayDays: number }> {
  if (minStayDays < 1 || maxStayDays < minStayDays) {
    throw new Error("Invalid stay range");
  }
  const pairs: Array<{ outboundDate: string; returnDate: string; stayDays: number }> = [];
  for (const outboundDate of datesInMonth(month)) {
    for (let stayDays = minStayDays; stayDays <= maxStayDays; stayDays += 1) {
      pairs.push({ outboundDate, returnDate: addDays(outboundDate, stayDays), stayDays });
    }
  }
  return pairs;
}
