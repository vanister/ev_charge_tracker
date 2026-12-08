import { describe, it, expect } from 'vitest';
import type { ChargingSessionRecord } from '../../app/data/data-types';
import { filterSessions } from '../../app/helpers/sessionHelpers';

const NOW = new Date(2026, 5, 15, 12, 0, 0).getTime();
const DAY = 24 * 60 * 60 * 1000;

const makeSession = (
  id: string,
  vehicleId: string,
  locationId: string,
  chargedAt: number
): ChargingSessionRecord => ({
  id,
  vehicleId,
  locationId,
  chargedAt,
  energyKwh: 10,
  ratePerKwh: 0.2,
  costCents: 200
});

const startOfDaysAgo = (days: number) => {
  const d = new Date(NOW);
  d.setDate(d.getDate() - days);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

const sessions = [
  makeSession('a', 'v1', 'l1', NOW - DAY),
  makeSession('b', 'v1', 'l2', NOW - 2 * DAY),
  makeSession('c', 'v2', 'l1', NOW - 3 * DAY),
  makeSession('d', 'v2', 'l2', NOW - 400 * DAY)
];

const ids = (list: ChargingSessionRecord[]) => list.map((s) => s.id);

describe('filterSessions', () => {
  it('returns all sessions with no ids and range all', () => {
    expect(ids(filterSessions(sessions, { range: 'all' }, NOW))).toEqual(['a', 'b', 'c', 'd']);
  });

  it('filters by vehicle only', () => {
    expect(ids(filterSessions(sessions, { vehicleId: 'v1', range: 'all' }, NOW))).toEqual([
      'a',
      'b'
    ]);
  });

  it('filters by location only', () => {
    expect(ids(filterSessions(sessions, { locationId: 'l1', range: 'all' }, NOW))).toEqual([
      'a',
      'c'
    ]);
  });

  it('filters by vehicle and location', () => {
    expect(
      ids(filterSessions(sessions, { vehicleId: 'v2', locationId: 'l1', range: 'all' }, NOW))
    ).toEqual(['c']);
  });

  it('applies the time range', () => {
    expect(ids(filterSessions(sessions, { range: '7d' }, NOW))).toEqual(['a', 'b', 'c']);
  });

  it('applies a month based range', () => {
    expect(ids(filterSessions(sessions, { range: '3m' }, NOW))).toEqual(['a', 'b', 'c']);
  });

  it('keeps a session at the start of day 6 days ago and drops one the day before', () => {
    const edge = makeSession('edge', 'v1', 'l1', startOfDaysAgo(6));
    const before = makeSession('before', 'v1', 'l1', startOfDaysAgo(6) - 1);

    expect(ids(filterSessions([edge, before], { range: '7d' }, NOW))).toEqual(['edge']);
  });

  it('keeps the input order', () => {
    const reversed = [...sessions].reverse();

    expect(ids(filterSessions(reversed, { range: 'all' }, NOW))).toEqual(['d', 'c', 'b', 'a']);
  });
});
