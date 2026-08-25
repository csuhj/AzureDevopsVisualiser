/**
 * Formats an elapsed duration as "HH:MM", or "D days HH:MM" once it spans a
 * full day or more. Seconds aren't shown — not needed at this granularity.
 */
export function formatDuration(ms: number): string {
  const totalMinutes = Math.max(0, Math.floor(ms / 60000));
  const minutesPerDay = 24 * 60;
  const days = Math.floor(totalMinutes / minutesPerDay);
  const hours = Math.floor((totalMinutes % minutesPerDay) / 60);
  const minutes = totalMinutes % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const hhmm = `${pad(hours)}:${pad(minutes)}`;
  return days > 0 ? `${days} days ${hhmm}` : hhmm;
}
