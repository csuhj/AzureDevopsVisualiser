import { Timebox } from '../core/data/work-item-data-source';

export interface TimeboxBand {
  /** `timebox` for a sprint; `after` for the stretch past the last one. */
  kind: 'timebox' | 'after';
  label: string;
  title: string;
  /** Position along the scrubber, as percentages of the timeline range. */
  leftPct: number;
  widthPct: number;
}

const dayFormat: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };

/** Bands to draw under the scrubber: each timebox clipped to the range, then any time after the last one. */
export function computeTimeboxBands(
  timeboxes: readonly Timebox[],
  rangeStartMs: number,
  rangeEndMs: number,
): TimeboxBand[] {
  const span = rangeEndMs - rangeStartMs;
  if (span <= 0 || timeboxes.length === 0) {
    return [];
  }
  const pct = (ms: number) => ((ms - rangeStartMs) / span) * 100;

  const bands: TimeboxBand[] = [];
  for (const timebox of timeboxes) {
    const start = Math.max(timebox.start.getTime(), rangeStartMs);
    const end = Math.min(timebox.end.getTime(), rangeEndMs);
    if (end <= start) {
      continue;
    }
    const lastDay = new Date(timebox.end.getTime() - 1);
    bands.push({
      kind: 'timebox',
      label: timebox.label,
      title:
        `${timebox.label}: ${timebox.start.toLocaleDateString(undefined, dayFormat)}` +
        ` – ${lastDay.toLocaleDateString(undefined, dayFormat)}`,
      leftPct: pct(start),
      widthPct: pct(end) - pct(start),
    });
  }

  const lastEnd = Math.max(...timeboxes.map((t) => t.end.getTime()));
  if (lastEnd < rangeEndMs) {
    const start = Math.max(lastEnd, rangeStartMs);
    const days = Math.round((rangeEndMs - start) / 86_400_000);
    bands.push({
      kind: 'after',
      label: 'after sprint',
      title: `${days} day${days === 1 ? '' : 's'} after the last sprint ended`,
      leftPct: pct(start),
      widthPct: 100 - pct(start),
    });
  }
  return bands;
}

/** Which timebox `t` falls in, "after <last>" once past them all, or null before/between them. */
export function timeboxLabelAt(timeboxes: readonly Timebox[], t: number): string | null {
  const current = timeboxes.find((tb) => tb.start.getTime() <= t && t < tb.end.getTime());
  if (current) {
    return current.label;
  }
  const last = timeboxes.reduce<Timebox | null>(
    (latest, tb) => (!latest || tb.end > latest.end ? tb : latest),
    null,
  );
  return last && t >= last.end.getTime() ? `after ${last.label}` : null;
}
