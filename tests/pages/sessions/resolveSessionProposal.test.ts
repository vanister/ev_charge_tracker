import { describe, expect, it } from 'vitest';
import type { ProposeSessionArgs } from '../../../shared/assistant-tools';
import {
  resolveSessionProposal,
  toProposalOutcome
} from '../../../src/pages/sessions/resolveSessionProposal';
import type { HandleMap, ResolveContext } from '../../../src/pages/sessions/session-types';
import { issueHandle } from '../../../src/pages/sessions/sessionAssistantContext';
import { HOME, NOW, SESSION, VEHICLE_A, VEHICLE_B, WORK } from './sessionAssistantFixtures';

function withHandles(): HandleMap {
  const vehicle = issueHandle(new Map(), 'vehicle', 'veh-a');
  return issueHandle(vehicle.handles, 'location', 'loc-home').handles;
}

function context(overrides: Partial<ResolveContext> = {}): ResolveContext {
  return {
    mode: 'list',
    handles: withHandles(),
    vehicles: [VEHICLE_A],
    locations: [HOME, WORK],
    preferences: { recentSessionsLimit: 10, lastVehicleId: 'veh-a', lastLocationId: 'loc-home' },
    now: NOW,
    ...overrides
  };
}

function resolve(args: ProposeSessionArgs, ctx: ResolveContext = context()) {
  return toProposalOutcome(resolveSessionProposal(args, ctx), ctx);
}

describe('resolveSessionProposal create', () => {
  it('builds a card with defaults and marks them', () => {
    const outcome = resolve({ action: 'create', energyKwh: 30 });

    expect(outcome.kind).toBe('awaiting_approval');

    if (outcome.kind !== 'awaiting_approval') {
      return;
    }

    expect(outcome.card.session).toEqual({
      vehicleId: 'veh-a',
      locationId: 'loc-home',
      energyKwh: 30,
      ratePerKwh: 0.125,
      chargedAt: NOW,
      notes: undefined
    });
    expect(outcome.card.defaulted).toEqual(['vehicleId', 'locationId', 'ratePerKwh', 'chargedAt']);
    expect(outcome.card.display).toMatchObject({
      vehicleId: 'Mach-E',
      locationId: 'Home',
      energyKwh: '30.00 kWh'
    });
  });

  it('does not mark fields the model gave', () => {
    const outcome = resolve({
      action: 'create',
      energyKwh: 12.5,
      location: 'l1',
      chargedAt: '2026-11-27T23:50'
    });

    expect(outcome.kind === 'awaiting_approval' && outcome.card.defaulted).toEqual([
      'vehicleId',
      'ratePerKwh'
    ]);
  });

  it('asks for energy when it is missing', () => {
    expect(resolve({ action: 'create', location: 'Home' })).toEqual({
      kind: 'needs_clarification',
      question: 'How many kWh did you add?'
    });
  });

  it('matches names case-insensitively, exact before partial', () => {
    const outcome = resolve({ action: 'create', energyKwh: 5, location: 'work' });

    expect(outcome.kind === 'awaiting_approval' && outcome.card.session.locationId).toBe(
      'loc-work'
    );
  });

  it('asks which one when a name is ambiguous, naming the options', () => {
    expect(
      resolve(
        { action: 'create', energyKwh: 5, vehicle: 'mach' },
        context({ vehicles: [VEHICLE_A, VEHICLE_B] })
      )
    ).toEqual({
      kind: 'needs_clarification',
      question: 'Which vehicle: Mach-E, Mach 3?'
    });
  });

  it('asks when no default is clear, and points to Settings when there is nothing to choose', () => {
    const noPreference = { recentSessionsLimit: 10 };

    expect(
      resolve(
        { action: 'create', energyKwh: 5 },
        context({ vehicles: [VEHICLE_A, VEHICLE_B], preferences: noPreference })
      ).kind
    ).toBe('needs_clarification');
    expect(resolve({ action: 'create', energyKwh: 5 }, context({ vehicles: [] }))).toEqual({
      kind: 'rejected',
      reason: 'Add a vehicle in Settings first.'
    });
  });

  it('rejects an unknown handle and a handle of the wrong kind', () => {
    expect(resolve({ action: 'create', energyKwh: 5, vehicle: 'v9' }).kind).toBe('rejected');
    expect(resolve({ action: 'create', energyKwh: 5, vehicle: 'l1' }).kind).toBe('rejected');
  });

  it('asks again when the date does not exist', () => {
    expect(resolve({ action: 'create', energyKwh: 5, chargedAt: '2026-02-30T10:00' }).kind).toBe(
      'needs_clarification'
    );
  });

  it('applies on a form page instead of showing a card, and rejects create while editing', () => {
    expect(resolve({ action: 'create', energyKwh: 5 }, context({ mode: 'add' })).kind).toBe(
      'applied'
    );
    expect(
      resolve({ action: 'create', energyKwh: 5 }, context({ mode: 'edit', editing: SESSION })).kind
    ).toBe('rejected');
  });
});

describe('resolveSessionProposal update', () => {
  it('merges only the given fields into the edited session', () => {
    const ctx = context({ mode: 'edit', editing: SESSION });
    const resolution = resolveSessionProposal({ action: 'update', energyKwh: 35 }, ctx);

    expect(resolution).toEqual({
      kind: 'resolved',
      action: 'update',
      session: {
        sessionId: 'ses-1',
        vehicleId: 'veh-a',
        locationId: 'loc-home',
        energyKwh: 35,
        ratePerKwh: 0.125,
        chargedAt: SESSION.chargedAt,
        notes: 'overnight'
      },
      provided: ['energyKwh'],
      defaulted: []
    });
    expect(toProposalOutcome(resolution, ctx).kind).toBe('applied');
  });

  it('rejects an update outside the edit page and asks when nothing would change', () => {
    expect(resolve({ action: 'update', energyKwh: 35 }).kind).toBe('rejected');
    expect(resolve({ action: 'update' }, context({ mode: 'edit', editing: SESSION })).kind).toBe(
      'needs_clarification'
    );
  });
});
