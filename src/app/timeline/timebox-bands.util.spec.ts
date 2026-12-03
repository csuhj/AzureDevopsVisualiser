import { Timebox } from '../core/data/work-item-data-source';
import { computeTimeboxBands, timeboxLabelAt } from './timebox-bands.util';

const day = (d: number) => new Date(2026, 10, d).getTime();
const sprint1: Timebox = { label: 'Sprint 1', start: new Date(day(2)), end: new Date(day(16)) };
const sprint2: Timebox = { label: 'Sprint 2', start: new Date(day(16)), end: new Date(day(30)) };

describe('computeTimeboxBands', () => {
  it('positions sprints as percentages of the range and adds the stretch after them', () => {
    // Range: 2 Nov to 7 Dec = 35 days; sprints fill the first 28.
    const bands = computeTimeboxBands([sprint1, sprint2], day(2), day(37));
    expect(bands.map((b) => [b.kind, b.label])).toEqual([
      ['timebox', 'Sprint 1'],
      ['timebox', 'Sprint 2'],
      ['after', 'after sprint'],
    ]);
    expect(bands[0].leftPct).toBeCloseTo(0);
    expect(bands[0].widthPct).toBeCloseTo(40);
    expect(bands[1].leftPct).toBeCloseTo(40);
    expect(bands[2].leftPct).toBeCloseTo(80);
    expect(bands[2].widthPct).toBeCloseTo(20);
    expect(bands[2].title).toBe('7 days after the last sprint ended');
  });

  it('clips a sprint that runs past the range end (still in progress) and adds no after band', () => {
    const bands = computeTimeboxBands([sprint1], day(2), day(9));
    expect(bands.length).toBe(1);
    expect(bands[0].widthPct).toBeCloseTo(100);
  });

  it('returns nothing without timeboxes or with an empty range', () => {
    expect(computeTimeboxBands([], day(2), day(9))).toEqual([]);
    expect(computeTimeboxBands([sprint1], day(2), day(2))).toEqual([]);
  });
});

describe('timeboxLabelAt', () => {
  it('names the sprint containing the time, and the overrun after the last one', () => {
    expect(timeboxLabelAt([sprint1, sprint2], day(3))).toBe('Sprint 1');
    expect(timeboxLabelAt([sprint1, sprint2], day(16))).toBe('Sprint 2');
    expect(timeboxLabelAt([sprint1, sprint2], day(31))).toBe('after Sprint 2');
  });

  it('is null before the first sprint or with no timeboxes', () => {
    expect(timeboxLabelAt([sprint1], day(1))).toBeNull();
    expect(timeboxLabelAt([], day(5))).toBeNull();
  });
});
