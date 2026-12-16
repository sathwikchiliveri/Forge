export function localDateKey(date: Date, timeZone?: string): string {
  let year: string | number;
  let month: string | number;
  let day: string | number;
  if (timeZone) {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
    year = parts.find((part) => part.type === 'year')?.value ?? '';
    month = parts.find((part) => part.type === 'month')?.value ?? '';
    day = parts.find((part) => part.type === 'day')?.value ?? '';
    if (!year || !month || !day) throw new Error('Could not determine the local calendar date.');
  } else {
    year = date.getFullYear();
    month = String(date.getMonth() + 1).padStart(2, '0');
    day = String(date.getDate()).padStart(2, '0');
  }
  return `${year}-${month}-${day}`;
}

export function dateFromKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  if (!year || !month || !day) throw new Error('Invalid calendar date.');
  return new Date(year, month - 1, day, 12);
}

export function shiftDateKey(key: string, amount: number): string {
  const date = dateFromKey(key);
  date.setDate(date.getDate() + amount);
  return localDateKey(date);
}
