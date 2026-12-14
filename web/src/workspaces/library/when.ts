/* "Now", "Today", "Yesterday" or a date, for the My songs list. */
export function whenText(ms: number, now = Date.now()): string {
  if (!ms) return '';
  if (now - ms < 2 * 60_000) return 'Now';
  const day = (t: number): number => Math.floor((t - new Date(t).getTimezoneOffset() * 60_000) / 86_400_000);
  const d = day(now) - day(ms);
  if (d <= 0) return 'Today';
  if (d === 1) return 'Yesterday';
  const date = new Date(ms);
  const same = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString(undefined, same ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
}

export const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;
