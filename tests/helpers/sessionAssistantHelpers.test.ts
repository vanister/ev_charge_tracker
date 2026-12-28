import { describe, expect, it } from 'vitest';
import type { ProposeSession } from '../../shared/assistant-tools';
import type {
  ChargingSessionRecord,
  LocationRecord,
  VehicleRecord
} from '../../app/data/data-types';
import {
  buildSessionContext,
  resolveProposal,
  toShortId
} from '../../app/helpers/sessionAssistantHelpers';
import type { AssistantData, AssistantMessage } from '../../app/types/assistant-types';

const TZ = 'America/Chicago';
const NOW = new Date(2026, 10, 28, 9, 30).getTime();

const MACH_E: VehicleRecord = {
  id: 'a1b2c3d4-0000-4000-8000-000000000001',
  name: 'Mach-E',
  make: 'Ford',
  model: 'Mustang Mach-E',
  year: 2024,
  icon: 'car',
  createdAt: 1,
  isActive: 1
};
const MODEL_3: VehicleRecord = {
  ...MACH_E,
  id: 'f9e8d7c6-0000-4000-8000-000000000002',
  name: 'Model 3'
};
const HOME: LocationRecord = {
  id: '11112222-0000-4000-8000-000000000003',
  name: 'Home',
  icon: 'home',
  color: '#3b82f6',
  defaultRate: 0.125,
  createdAt: 1,
  isActive: 1
};
const WORK: LocationRecord = {
  ...HOME,
  id: '33334444-0000-4000-8000-000000000004',
  name: 'Work',
  defaultRate: 0.2
};
const SESSION: ChargingSessionRecord = {
  id: 'abcde123-0000-4000-8000-000000000005',
  vehicleId: MACH_E.id,
  locationId: HOME.id,
  energyKwh: 30,
  ratePerKwh: 0.125,
  costCents: 375,
  chargedAt: new Date(2026, 10, 27, 20, 0).getTime(),
  notes: 'overnight',
  odometer: 12000,
  gasPriceCents: 410
};

function data(overrides: Partial<AssistantData> = {}): AssistantData {
  return {
    vehicles: [MACH_E],
    locations: [HOME, WORK],
    sessions: [SESSION],
    preferences: {
      recentSessionsLimit: 10,
      assistantIsEnabled: true,
      lastVehicleId: MACH_E.id,
      lastLocationId: HOME.id
    },
    defaultGasPriceCents: 350,
    ...overrides
  };
}

type ProposedFields = ProposeSession['session'];

function add(session: ProposedFields, overrides: Partial<AssistantData> = {}) {
  return resolveProposal({ type: 'add', session }, data(overrides), NOW);
}

function update(session: ProposedFields, overrides: Partial<AssistantData> = {}) {
  return resolveProposal({ type: 'update', session }, data(overrides), NOW);
}

function toProposal(message: AssistantMessage) {
  return message.card?.type === 'proposal' ? message.card.proposal : undefined;
}

function defaultedLabels(message: AssistantMessage): string[] | undefined {
  return toProposal(message)
    ?.rows.filter((row) => row.isDefaulted)
    .map((row) => row.label);
}

describe('buildSessionContext', () => {
  it('sends short ids, names, defaults and the sessions in view with local dates', () => {
    expect(buildSessionContext(data(), NOW, TZ)).toEqual({
      now: '2026-11-28T09:30',
      dayOfWeek: 'Saturday',
      defaults: { vehicleId: 'a1b2c', locationId: '11112' },
      timeZone: TZ,
      vehicles: [{ id: 'a1b2c', name: 'Mach-E' }],
      locations: [
        { id: '11112', name: 'Home' },
        { id: '33334', name: 'Work' }
      ],
      sessions: [
        {
          id: 'abcde',
          vehicleId: 'a1b2c',
          locationId: '11112',
          energyKwh: 30,
          ratePerKwh: 0.125,
          chargedAt: '2026-11-27T20:00',
          dayOfWeek: 'Friday',
          notes: 'overnight'
        }
      ],
      hasMoreSessions: false
    });
  });

  it('defaults to the only record or the last used one, and leaves out an unclear default', () => {
    const noLastUsed = { recentSessionsLimit: 10, assistantIsEnabled: true };
    const context = buildSessionContext(
      data({ vehicles: [MACH_E, MODEL_3], preferences: noLastUsed }),
      NOW,
      TZ
    );

    expect(context.defaults).toEqual({ vehicleId: undefined, locationId: undefined });
    expect(buildSessionContext(data({ preferences: noLastUsed }), NOW, TZ).defaults).toEqual({
      vehicleId: 'a1b2c',
      locationId: undefined
    });
  });

  it('keeps a time just after midnight on the right day', () => {
    expect(buildSessionContext(data(), new Date(2026, 10, 28, 0, 10).getTime(), TZ).now).toBe(
      '2026-11-28T00:10'
    );
  });

  it('caps sessions and clamps long names and notes', () => {
    const sessions = Array.from({ length: 40 }, () => ({ ...SESSION, notes: 'x'.repeat(500) }));
    const context = buildSessionContext(
      data({ sessions, vehicles: [{ ...MACH_E, name: 'N'.repeat(150) }] }),
      NOW,
      TZ
    );

    expect(context.sessions).toHaveLength(30);
    expect(context.hasMoreSessions).toBe(true);
    expect(
      buildSessionContext(data({ sessions: sessions.slice(0, 30) }), NOW, TZ).hasMoreSessions
    ).toBe(false);
    expect(context.sessions[0].notes).toHaveLength(200);
    expect(context.vehicles[0].name).toHaveLength(100);
  });
});

describe('resolveProposal add', () => {
  it('fills defaults, marks them and shows names on the card', () => {
    const message = add({ energyKwh: 30, notes: 'Milano' });

    expect(message).toMatchObject({
      role: 'assistant',
      text: 'I filled in the vehicle, location, rate and date, so check those before you approve.',
      card: {
        type: 'proposal',
        state: 'pending',
        proposal: {
          session: {
            vehicleId: MACH_E.id,
            locationId: HOME.id,
            energyKwh: 30,
            ratePerKwh: 0.125,
            chargedAt: NOW
          }
        }
      }
    });
    expect(toProposal(message)?.rows.map((row) => [row.label, row.value])).toEqual([
      ['Vehicle', 'Mach-E'],
      ['Location', 'Home'],
      ['Energy', '30.0 kWh'],
      ['Rate', '$0.125/kWh'],
      ['When', expect.any(String)],
      ['Gas price', '$3.50/gal'],
      ['Notes', 'Milano']
    ]);
    expect(toProposal(message)?.sessionId).toBeUndefined();
    expect(defaultedLabels(message)).toEqual(['Vehicle', 'Location', 'Rate', 'When', 'Gas price']);
  });

  it('looks up the ids the model gave and uses that location rate', () => {
    const message = add({
      energyKwh: 12,
      locationId: '33334',
      chargedAt: '2026-11-27T23:50'
    });

    expect(toProposal(message)?.session).toMatchObject({
      locationId: WORK.id,
      ratePerKwh: 0.2
    });
    expect(toProposal(message)?.rows.find((row) => row.label === 'Rate')?.value).toBe('$0.20/kWh');
    expect(defaultedLabels(message)).toEqual(['Vehicle', 'Rate', 'Gas price']);
    expect(message.text).toBe(
      'I filled in the vehicle and rate, so check those before you approve.'
    );
  });

  it('names a single filled-in field and leaves gas price out of the callout', () => {
    const fields = { energyKwh: 12, locationId: '33334', ratePerKwh: 0.2 };
    const single = add({ ...fields, vehicleId: toShortId(MACH_E.id) });
    const complete = add({
      ...fields,
      vehicleId: toShortId(MACH_E.id),
      chargedAt: '2026-11-27T23:50'
    });

    expect(single.text).toBe('I filled in the date, so check it before you approve.');
    expect(complete.text).toBe('Here is what I have. Review it, then approve.');
    expect(toProposal(complete)?.callout).toBeUndefined();
  });

  it('stays an add when the model also sends a session id', () => {
    const message = add({ energyKwh: 5, id: toShortId(SESSION.id) });

    expect(message.card).toBeDefined();
    expect(toProposal(message)?.sessionId).toBeUndefined();
  });

  it('does not mark a free rate the model gave as defaulted', () => {
    const message = add({ energyKwh: 5, ratePerKwh: 0 });

    expect(toProposal(message)?.session.ratePerKwh).toBe(0);
    expect(defaultedLabels(message)).not.toContain('Rate');
  });

  it('fills odometer and gas price the model gave, gas price in cents', () => {
    const message = add({
      energyKwh: 38,
      ratePerKwh: 0.45,
      odometer: 44023,
      gasPricePerGallon: 4.299
    });

    expect(toProposal(message)?.session).toMatchObject({ odometer: 44023, gasPriceCents: 430 });
    expect(toProposal(message)?.rows.map((row) => [row.label, row.value])).toContainEqual([
      'Odometer',
      '44,023 mi'
    ]);
    expect(defaultedLabels(message)).not.toContain('Gas price');
  });

  it('asks for energy when it is missing', () => {
    expect(add({ locationId: '11112' })).toMatchObject({
      role: 'assistant',
      text: 'How many kWh did you add?'
    });
    // The model may send a proposal with no session at all
    expect(add(undefined)).toMatchObject({ text: 'How many kWh did you add?' });
  });

  it('asks which vehicle for an unknown id or when no default is clear', () => {
    const which = { text: 'Which vehicle: Mach-E, Model 3?' };
    const twoVehicles = {
      vehicles: [MACH_E, MODEL_3],
      preferences: { recentSessionsLimit: 10, assistantIsEnabled: true }
    };

    expect(add({ energyKwh: 5, vehicleId: 'zzzzz' }, twoVehicles)).toMatchObject(which);
    expect(add({ energyKwh: 5 }, twoVehicles)).toMatchObject(which);
    expect(add({ energyKwh: 5 }, { vehicles: [] })).toMatchObject({
      text: 'Add a vehicle in Settings first.'
    });
  });

  it('asks instead of guessing when the model sends a truncated id', () => {
    const twoVehicles = {
      vehicles: [MACH_E, MODEL_3],
      preferences: { recentSessionsLimit: 10, assistantIsEnabled: true }
    };

    expect(add({ energyKwh: 5, vehicleId: 'a' }, twoVehicles)).toMatchObject({
      text: 'Which vehicle: Mach-E, Model 3?'
    });
    expect(
      toProposal(add({ energyKwh: 5, vehicleId: 'A1B2C' }, { vehicles: [MACH_E, MODEL_3] }))
        ?.session.vehicleId
    ).toBe(MACH_E.id);
    expect(
      toProposal(add({ energyKwh: 5, vehicleId: MODEL_3.id }, { vehicles: [MACH_E, MODEL_3] }))
        ?.session.vehicleId
    ).toBe(MODEL_3.id);
  });

  it('asks again when the date does not exist', () => {
    expect(add({ energyKwh: 5, chargedAt: '2026-02-30T10:00' })).toMatchObject({
      text: 'I could not read that date. When was it?'
    });
  });
});

describe('resolveProposal update', () => {
  it('changes only the given fields of a session in view', () => {
    const message = update({ id: toShortId(SESSION.id), energyKwh: 40 });

    expect(message).toMatchObject({
      card: {
        type: 'proposal',
        proposal: {
          sessionId: SESSION.id,
          session: {
            vehicleId: MACH_E.id,
            locationId: HOME.id,
            energyKwh: 40,
            ratePerKwh: 0.125,
            chargedAt: SESSION.chargedAt,
            notes: 'overnight'
          }
        }
      }
    });
    expect(defaultedLabels(message)).toEqual([]);
    expect(message.text).toBe('Here is what I have. Review it, then approve.');
  });

  it('keeps stored ids and rate when the vehicle and location are no longer listed', () => {
    const message = update(
      { id: toShortId(SESSION.id), energyKwh: 40 },
      { vehicles: [], locations: [] }
    );

    expect(toProposal(message)?.session).toMatchObject({
      vehicleId: SESSION.vehicleId,
      locationId: SESSION.locationId,
      ratePerKwh: SESSION.ratePerKwh
    });
  });

  it('keeps the stored odometer and gas price unless the model changes them', () => {
    const kept = update({ id: toShortId(SESSION.id), energyKwh: 40 });
    const changed = update({
      id: toShortId(SESSION.id),
      odometer: 12050
    });

    expect(toProposal(kept)?.session).toMatchObject({ odometer: 12000, gasPriceCents: 410 });
    expect(toProposal(changed)?.session).toMatchObject({ odometer: 12050, gasPriceCents: 410 });
  });

  it('keeps the stored energy when the model only changes notes', () => {
    const message = update({ id: toShortId(SESSION.id), notes: 'work' });

    expect(toProposal(message)?.session).toMatchObject({
      energyKwh: SESSION.energyKwh,
      notes: 'work'
    });
  });

  it('asks which session when it is not in view', () => {
    const question = {
      text: 'Which session? I can only change sessions shown in your list.'
    };

    expect(update({ id: 'zzzzz', energyKwh: 40 })).toMatchObject(question);
    expect(update({ energyKwh: 40 })).toMatchObject(question);
    expect(update(undefined)).toMatchObject(question);
    expect(update({ id: 'abcde', energyKwh: 40 }, { sessions: [] })).toMatchObject(question);
    expect(update({ id: 'abc', energyKwh: 40 })).toMatchObject(question);
  });

  it('asks the user to narrow the filters when the session may be past the context cap', () => {
    const filler = Array.from({ length: 30 }, (_, i) => ({
      ...SESSION,
      id: `${`${i}`.padStart(5, '0')}000-0000-4000-8000-000000000000`
    }));
    // The target sits past the cap, so the model never saw it and it cannot be changed
    const message = update(
      { id: toShortId(SESSION.id), energyKwh: 40 },
      { sessions: [...filler, SESSION] }
    );

    expect(message).toMatchObject({
      text: 'Which session? I can only change the newest 30 sessions in your list, so narrow the filters to find an older one.'
    });
    const newer = update(
      { id: toShortId(SESSION.id), energyKwh: 40 },
      { sessions: [SESSION, ...filler] }
    );
    expect(toProposal(newer)?.sessionId).toBe(SESSION.id);
  });
});
