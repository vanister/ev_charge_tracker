import { describe, expect, it } from 'vitest';
import type { ProposeSessionArgs } from '../../../shared/assistant-tools';
import type {
  ChargingSessionRecord,
  LocationRecord,
  VehicleRecord
} from '../../../src/data/data-types';
import {
  buildSessionContext,
  issueHandle,
  parseAssistantDraft,
  resolveSessionProposal,
  runFindSessions,
  toProposalOutcome,
  toSessionFormPatch,
  type HandleMap,
  type ResolveContext
} from '../../../src/pages/sessions/sessionAssistantHelpers';
import { success } from '../../../src/utilities/resultUtils';

const TZ = 'America/Chicago';
const NOW = new Date(2026, 10, 28, 9, 30).getTime();
const JUST_AFTER_MIDNIGHT = new Date(2026, 10, 28, 0, 10).getTime();

const VEHICLE_A: VehicleRecord = {
  id: 'veh-a',
  name: 'Mach-E',
  make: 'Ford',
  model: 'Mustang Mach-E',
  year: 2024,
  icon: 'car',
  createdAt: 1,
  isActive: 1
};
const VEHICLE_B: VehicleRecord = { ...VEHICLE_A, id: 'veh-b', name: 'Mach 3', createdAt: 2 };
const HOME: LocationRecord = {
  id: 'loc-home',
  name: 'Home',
  icon: 'home',
  color: '#3b82f6',
  defaultRate: 0.125,
  createdAt: 1,
  isActive: 1
};
const WORK: LocationRecord = {
  ...HOME,
  id: 'loc-work',
  name: 'Work',
  defaultRate: 0.2,
  icon: 'building'
};

const SESSION: ChargingSessionRecord = {
  id: 'ses-1',
  vehicleId: 'veh-a',
  locationId: 'loc-home',
  energyKwh: 30,
  ratePerKwh: 0.125,
  costCents: 375,
  chargedAt: new Date(2026, 10, 27, 20, 0).getTime(),
  notes: 'overnight'
};

function resolveProposal(args: ProposeSessionArgs, ctx: ResolveContext) {
  return toProposalOutcome(resolveSessionProposal(args, ctx), ctx);
}

function withHandles(): HandleMap {
  const first = issueHandle(new Map(), 'vehicle', 'veh-a');
  const second = issueHandle(first.handles, 'vehicle', 'veh-b');
  const third = issueHandle(second.handles, 'location', 'loc-home');
  return issueHandle(third.handles, 'session', 'ses-1').handles;
}

function resolveContext(overrides: Partial<ResolveContext> = {}): ResolveContext {
  return {
    mode: 'list',
    handles: withHandles(),
    vehicles: [VEHICLE_A],
    locations: [HOME, WORK],
    preferences: { recentSessionsLimit: 10, lastVehicleId: 'veh-a', lastLocationId: 'loc-home' },
    sessions: new Map([[SESSION.id, SESSION]]),
    now: NOW,
    ...overrides
  };
}

describe('issueHandle', () => {
  it('reuses the handle for a known id and numbers each prefix separately', () => {
    const first = issueHandle(new Map(), 'vehicle', 'veh-a');
    const location = issueHandle(first.handles, 'location', 'loc-home');
    const again = issueHandle(location.handles, 'vehicle', 'veh-a');
    const next = issueHandle(again.handles, 'vehicle', 'veh-b');

    expect([first.handle, location.handle, again.handle, next.handle]).toEqual([
      'v1',
      'l1',
      'v1',
      'v2'
    ]);
    expect(first.handles.size).toBe(1);
  });
});

describe('buildSessionContext', () => {
  it('names active records, issues handles and formats now from the inputs', () => {
    const { context, handles } = buildSessionContext(
      { mode: 'list', vehicles: [VEHICLE_A], locations: [HOME, WORK], handles: new Map() },
      NOW,
      TZ
    );

    expect(context).toMatchObject({
      now: '2026-11-28T09:30',
      timeZone: TZ,
      mode: 'add',
      vehicles: [{ handle: 'v1', name: 'Mach-E' }],
      locations: [
        { handle: 'l1', name: 'Home' },
        { handle: 'l2', name: 'Work' }
      ]
    });
    expect(handles.size).toBe(3);
  });

  it('describes the edited session and keeps handles stable across calls', () => {
    const input = {
      mode: 'edit' as const,
      vehicles: [VEHICLE_A],
      locations: [HOME],
      editing: SESSION
    };
    const first = buildSessionContext({ ...input, handles: new Map() }, NOW, TZ);
    const second = buildSessionContext({ ...input, handles: first.handles }, NOW, TZ);

    expect(first.context.mode).toBe('edit');
    expect(first.context.editing).toMatchObject({
      handle: 's1',
      vehicle: 'Mach-E',
      location: 'Home',
      chargedAt: '2026-11-27T20:00'
    });
    expect(second.context).toEqual(first.context);
  });

  it('clamps long names and notes and caps the number of refs to what the Worker accepts', () => {
    const manyLocations = Array.from({ length: 60 }, (_, i) => ({
      ...HOME,
      id: `loc-${i}`,
      name: 'N'.repeat(150)
    }));
    const { context } = buildSessionContext(
      {
        mode: 'edit',
        vehicles: [VEHICLE_A],
        locations: manyLocations,
        editing: { ...SESSION, locationId: 'loc-0', notes: 'x'.repeat(500) },
        handles: new Map()
      },
      NOW,
      TZ
    );

    expect(context.locations).toHaveLength(50);
    expect(context.locations[0].name).toHaveLength(100);
    expect(context.editing?.notes).toHaveLength(200);
  });

  it('keeps a local date-time just after midnight on the right day', () => {
    const { context } = buildSessionContext(
      { mode: 'add', vehicles: [VEHICLE_A], locations: [HOME], handles: new Map() },
      JUST_AFTER_MIDNIGHT,
      TZ
    );

    expect(context.now).toBe('2026-11-28T00:10');
  });
});

describe('resolveProposal create', () => {
  it('builds a card with defaults and marks them', () => {
    const outcome = resolveProposal({ action: 'create', energyKwh: 30 }, resolveContext());

    expect(outcome.kind).toBe('awaiting_approval');

    if (outcome.kind !== 'awaiting_approval') {
      return;
    }

    expect(outcome.card.session).toMatchObject({
      vehicleId: 'veh-a',
      locationId: 'loc-home',
      energyKwh: 30,
      ratePerKwh: 0.125,
      chargedAt: NOW
    });
    expect(outcome.card.defaulted).toEqual(['vehicleId', 'locationId', 'ratePerKwh', 'chargedAt']);
    expect(outcome.card.display).toMatchObject({
      vehicle: 'Mach-E',
      location: 'Home',
      energy: '30.00 kWh'
    });
  });

  it('does not mark fields the model gave and uses the matched location rate', () => {
    const outcome = resolveProposal(
      { action: 'create', energyKwh: 12.5, location: 'l1', chargedAt: '2026-11-27T23:50' },
      resolveContext()
    );

    expect(outcome.kind === 'awaiting_approval' && outcome.card.defaulted).toEqual([
      'vehicleId',
      'ratePerKwh'
    ]);
  });

  it('asks for energy when it is missing', () => {
    expect(resolveProposal({ action: 'create', location: 'Home' }, resolveContext())).toEqual({
      kind: 'needs_clarification',
      question: 'How many kWh did you add?'
    });
  });

  it('matches names case-insensitively, exact before partial', () => {
    const outcome = resolveProposal(
      { action: 'create', energyKwh: 5, location: 'work' },
      resolveContext({ vehicles: [VEHICLE_A, VEHICLE_B] })
    );

    expect(outcome.kind === 'awaiting_approval' && outcome.card.session.locationId).toBe(
      'loc-work'
    );
  });

  it('asks which one when a name is ambiguous and names the options', () => {
    const outcome = resolveProposal(
      { action: 'create', energyKwh: 5, vehicle: 'mach' },
      resolveContext({ vehicles: [VEHICLE_A, VEHICLE_B] })
    );

    expect(outcome).toEqual({
      kind: 'needs_clarification',
      question: 'Which vehicle: Mach-E, Mach 3?'
    });
  });

  it('asks when no default is clear', () => {
    const outcome = resolveProposal(
      { action: 'create', energyKwh: 5 },
      resolveContext({ vehicles: [VEHICLE_A, VEHICLE_B], preferences: { recentSessionsLimit: 10 } })
    );

    expect(outcome.kind).toBe('needs_clarification');
  });

  it('uses the only vehicle when there is no last used one', () => {
    const outcome = resolveProposal(
      { action: 'create', energyKwh: 5 },
      resolveContext({ preferences: { recentSessionsLimit: 10, lastLocationId: 'loc-home' } })
    );

    expect(outcome.kind === 'awaiting_approval' && outcome.card.session.vehicleId).toBe('veh-a');
  });

  it('rejects an unknown handle and a handle of the wrong kind', () => {
    expect(
      resolveProposal({ action: 'create', energyKwh: 5, vehicle: 'v9' }, resolveContext()).kind
    ).toBe('rejected');
    expect(
      resolveProposal({ action: 'create', energyKwh: 5, vehicle: 'l1' }, resolveContext()).kind
    ).toBe('rejected');
  });

  it('asks again when the date is not real', () => {
    const outcome = resolveProposal(
      { action: 'create', energyKwh: 5, chargedAt: '2026-02-30T10:00' },
      resolveContext()
    );

    expect(outcome.kind).toBe('needs_clarification');
  });

  it('rejects create while editing', () => {
    expect(
      resolveProposal(
        { action: 'create', energyKwh: 5 },
        resolveContext({ mode: 'edit', editing: SESSION })
      ).kind
    ).toBe('rejected');
  });

  it('applies on a form page instead of showing a card', () => {
    expect(
      resolveProposal({ action: 'create', energyKwh: 5 }, resolveContext({ mode: 'add' })).kind
    ).toBe('applied');
  });
});

describe('resolveProposal update', () => {
  it('merges only the given fields into the stored session', () => {
    const outcome = resolveProposal(
      { action: 'update', session: 's1', energyKwh: 35 },
      resolveContext()
    );

    expect(outcome.kind).toBe('awaiting_approval');

    if (outcome.kind !== 'awaiting_approval') {
      return;
    }

    expect(outcome.card.action).toBe('update');
    expect(outcome.card.defaulted).toEqual([]);
    expect(outcome.card.session).toEqual({
      sessionId: 'ses-1',
      vehicleId: 'veh-a',
      locationId: 'loc-home',
      energyKwh: 35,
      ratePerKwh: 0.125,
      chargedAt: SESSION.chargedAt,
      notes: 'overnight'
    });
  });

  it('rejects a session handle the client did not issue or has not seen', () => {
    expect(
      resolveProposal({ action: 'update', session: 's7', energyKwh: 35 }, resolveContext()).kind
    ).toBe('rejected');
    expect(
      resolveProposal(
        { action: 'update', session: 's1', energyKwh: 35 },
        resolveContext({ sessions: new Map() })
      ).kind
    ).toBe('rejected');
  });

  it('targets the open session in edit mode without a handle', () => {
    const outcome = resolveProposal(
      { action: 'update', energyKwh: 40 },
      resolveContext({ mode: 'edit', editing: SESSION })
    );

    expect(outcome.kind).toBe('applied');
  });

  it('asks which session on the list when no handle is given', () => {
    expect(resolveProposal({ action: 'update', energyKwh: 40 }, resolveContext()).kind).toBe(
      'needs_clarification'
    );
  });
});

describe('runFindSessions', () => {
  const older: ChargingSessionRecord = {
    ...SESSION,
    id: 'ses-0',
    chargedAt: SESSION.chargedAt - 86_400_000
  };

  it('maps handles and dates to filters, sorts newest first, and issues session handles', async () => {
    let seenFilters: unknown;
    const result = await runFindSessions(
      { from: '2026-11-26T00:00', to: '2026-11-27T23:59', vehicle: 'v1', location: 'l1', limit: 1 },
      {
        getSessionList: async (filters) => {
          seenFilters = filters;
          return success([older, SESSION]);
        },
        handles: withHandles(),
        vehicles: [VEHICLE_A],
        locations: [HOME]
      }
    );

    expect(seenFilters).toEqual({
      vehicleId: 'veh-a',
      locationId: 'loc-home',
      dateRange: {
        start: new Date(2026, 10, 26, 0, 0).getTime(),
        end: new Date(2026, 10, 27, 23, 59).getTime() + 59_999
      }
    });
    expect(result.success && result.data.summaries).toEqual([
      {
        handle: 's1',
        vehicle: 'Mach-E',
        location: 'Home',
        energyKwh: 30,
        ratePerKwh: 0.125,
        chargedAt: '2026-11-27T20:00',
        notes: 'overnight'
      }
    ]);
  });

  it('fails on an unknown handle or a bad date without querying', async () => {
    const deps = {
      getSessionList: async () => {
        throw new Error('should not be called');
      },
      handles: new Map() as HandleMap,
      vehicles: [],
      locations: []
    };

    expect((await runFindSessions({ vehicle: 'v1' }, deps)).success).toBe(false);
    expect((await runFindSessions({ from: 'yesterday' }, deps)).success).toBe(false);
  });
});

describe('form helpers', () => {
  it('builds a form patch from only the chosen fields', () => {
    const session = {
      vehicleId: 'veh-a',
      locationId: 'loc-home',
      energyKwh: 30,
      ratePerKwh: 0.125,
      chargedAt: SESSION.chargedAt
    };

    expect(toSessionFormPatch(session, ['energyKwh', 'ratePerKwh'])).toEqual({
      energyKwh: '30',
      ratePerKwh: '0.125'
    });
    expect(toSessionFormPatch(session)).toMatchObject({ chargedAt: '2026-11-27T20:00', notes: '' });
  });

  it('only accepts a well formed draft from navigation state', () => {
    expect(parseAssistantDraft(null)).toBeUndefined();
    expect(parseAssistantDraft({ assistantDraft: { vehicleId: 1 } })).toBeUndefined();
    expect(
      parseAssistantDraft({
        assistantDraft: {
          vehicleId: 'a',
          locationId: 'b',
          energyKwh: 1,
          ratePerKwh: 1,
          chargedAt: 1
        }
      })
    ).toMatchObject({ vehicleId: 'a' });
  });
});
