import { describe, expect, it } from 'vitest';
import {
  parseAssistantDraft,
  toSessionFormPatch
} from '../../../src/pages/sessions/sessionAssistantForm';
import { SESSION } from './sessionAssistantFixtures';

const RESOLVED = {
  vehicleId: 'veh-a',
  locationId: 'loc-home',
  energyKwh: 30,
  ratePerKwh: 0.125,
  chargedAt: SESSION.chargedAt
};

describe('toSessionFormPatch', () => {
  it('builds a patch from only the chosen fields, without rounding', () => {
    expect(toSessionFormPatch(RESOLVED, ['energyKwh', 'ratePerKwh'])).toEqual({
      energyKwh: '30',
      ratePerKwh: '0.125'
    });
    expect(toSessionFormPatch(RESOLVED)).toMatchObject({
      chargedAt: '2026-11-27T20:00',
      notes: ''
    });
  });
});

describe('parseAssistantDraft', () => {
  it('only accepts a well formed draft from navigation state', () => {
    expect(parseAssistantDraft(null)).toBeUndefined();
    expect(parseAssistantDraft({ assistantDraft: { vehicleId: 1 } })).toBeUndefined();
    expect(parseAssistantDraft({ assistantDraft: RESOLVED })).toMatchObject({ vehicleId: 'veh-a' });
  });
});
