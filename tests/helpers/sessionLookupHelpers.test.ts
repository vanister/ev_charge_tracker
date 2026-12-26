import { describe, expect, it } from 'vitest';
import { findSessions, resolveLookup } from '../../app/helpers/sessionLookupHelpers';
import type { ChargingSessionRecord } from '../../app/data/data-types';
import type { AssistantData } from '../../app/types/assistant-types';
import { MAX_FOUND_SESSIONS } from '../../shared/assistant-tools';

// Only the fields a lookup reads
const DATA = {
  vehicles: [{ id: 'veh-1-aaaa', name: 'Car' }],
  locations: [{ id: 'loc-1-aaaa', name: 'Work' }]
} as AssistantData;

function session(chargedAt: string, locationId = 'loc-1-aaaa'): ChargingSessionRecord {
  return {
    id: `ses-${chargedAt}`,
    vehicleId: 'veh-1-aaaa',
    locationId,
    energyKwh: 10,
    ratePerKwh: 0.2,
    costCents: 200,
    chargedAt: new Date(chargedAt).getTime()
  };
}

describe('findSessions', () => {
  it('includes a session late on the last day', () => {
    const lookup = findSessions({ to: '2026-06-30' }, DATA, [session('2026-06-30T23:30')]);

    expect(lookup.matched).toBe(1);
  });

  it('cuts to the limit after counting and totaling every match, oldest first when asked', () => {
    const sessions = [session('2026-06-02T10:00'), session('2026-06-01T10:00')];
    const lookup = findSessions({ order: 'asc', limit: 1 }, DATA, sessions);

    expect(lookup).toMatchObject({ matched: 2, totalKwh: 20, totalCost: 4 });
    expect(lookup.sessions.map(({ chargedAt }) => chargedAt)).toEqual(['2026-06-01T10:00']);
  });

  it('keeps only the named location from the first day on', () => {
    const data = { ...DATA, locations: [...DATA.locations, { id: 'loc-2-bbbb', name: 'Home' }] };
    const sessions = [
      session('2026-06-01T00:00'),
      session('2026-05-31T23:59'),
      session('2026-06-02T10:00', 'loc-2-bbbb')
    ];
    const lookup = findSessions(
      { locationId: 'loc-1', from: '2026-06-01' },
      data as AssistantData,
      sessions
    );

    expect(lookup.sessions.map(({ chargedAt }) => chargedAt)).toEqual(['2026-06-01T00:00']);
  });

  it('never sends more sessions than the request accepts', () => {
    const sessions = Array.from({ length: MAX_FOUND_SESSIONS + 1 }, () =>
      session('2026-06-01T10:00')
    );
    const lookup = findSessions({ limit: 500 }, DATA, sessions);

    expect(lookup.sessions).toHaveLength(MAX_FOUND_SESSIONS);
  });

  it('leaves out a session at an inactive location', () => {
    const lookup = findSessions({}, DATA, [session('2026-06-01T10:00', 'loc-gone')]);

    expect(lookup.matched).toBe(0);
  });
});

describe('resolveLookup', () => {
  it('asks which location when the id matches none', () => {
    const message = resolveLookup({ locationId: 'zzzzz' }, DATA);

    expect(message.text).toBe('Which location: Work?');
    expect(message.lookup).toBeUndefined();
  });
});
