import { describe, expect, it } from 'vitest';
import {
  buildSessionContext,
  issueHandle
} from '../../../src/pages/sessions/sessionAssistantContext';
import { HOME, NOW, SESSION, TZ, VEHICLE_A, WORK } from './sessionAssistantFixtures';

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
  it('names records, issues handles and formats now from the inputs', () => {
    const { context, handles } = buildSessionContext(
      { mode: 'list', vehicles: [VEHICLE_A], locations: [HOME, WORK], handles: new Map() },
      NOW,
      TZ
    );

    expect(context).toEqual({
      now: '2026-11-28T09:30',
      timeZone: TZ,
      mode: 'add',
      vehicles: [{ handle: 'v1', name: 'Mach-E' }],
      locations: [
        { handle: 'l1', name: 'Home' },
        { handle: 'l2', name: 'Work' }
      ],
      editing: undefined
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
      chargedAt: '2026-11-27T20:00'
    });
    expect(second.context).toEqual(first.context);
  });

  it('keeps a time just after midnight on the right day', () => {
    const justAfterMidnight = new Date(2026, 10, 28, 0, 10).getTime();
    const { context } = buildSessionContext(
      { mode: 'add', vehicles: [], locations: [], handles: new Map() },
      justAfterMidnight,
      TZ
    );

    expect(context.now).toBe('2026-11-28T00:10');
  });

  it('clamps long names and notes and caps the number of refs', () => {
    const many = Array.from({ length: 60 }, (_, i) => ({
      ...HOME,
      id: `loc-${i}`,
      name: 'N'.repeat(150)
    }));
    const { context } = buildSessionContext(
      {
        mode: 'edit',
        vehicles: [VEHICLE_A],
        locations: many,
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
});
