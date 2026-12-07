import { describe, expect, it } from 'vitest';
import {
  describeFatigueScoreAge,
  getFatigueScoreFreshness,
  isFatigueScoreFresh,
} from '../utils/patientContextStorage';

const at = (iso: string) => new Date(iso).getTime();
const HOUR = 60 * 60 * 1000;

describe('fatigue score freshness', () => {
  it('treats a score from the last 12 hours as fresh, even across local midnight', () => {
    const recorded = at('2026-12-07T22:30:00');
    const nextMorning = at('2026-12-08T06:00:00');
    expect(getFatigueScoreFreshness(recorded, nextMorning)).toBe('fresh');
  });

  it('treats a same-day score older than 12 hours as fresh', () => {
    const recorded = at('2026-12-07T06:00:00');
    const sameEvening = at('2026-12-07T21:00:00');
    expect(sameEvening - recorded).toBeGreaterThan(12 * HOUR);
    expect(isFatigueScoreFresh(recorded, sameEvening)).toBe(true);
  });

  it('treats a score from a previous day and more than 12 hours ago as stale', () => {
    const recorded = at('2026-12-06T09:00:00');
    const now = at('2026-12-07T10:00:00');
    expect(getFatigueScoreFreshness(recorded, now)).toBe('stale');
    expect(describeFatigueScoreAge(7, recorded, now)).toBe('Last recorded yesterday · 7/10');
    expect(describeFatigueScoreAge(7, at('2026-12-04T09:00:00'), now)).toBe('Last recorded 3 days ago · 7/10');
  });

  it('asks for confirmation of a legacy score saved without a timestamp', () => {
    expect(getFatigueScoreFreshness(null)).toBe('unconfirmed');
    expect(isFatigueScoreFresh(undefined)).toBe(false);
    expect(describeFatigueScoreAge(6, null)).toBe('Previously recorded · 6/10');
  });

  it('does not trust a timestamp far in the future', () => {
    const now = at('2026-12-07T10:00:00');
    expect(getFatigueScoreFreshness(now + 3 * HOUR, now)).toBe('stale');
  });
});
