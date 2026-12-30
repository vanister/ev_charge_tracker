import { describe, expect, it } from 'vitest';
import { USER_PREFERENCES_STORAGE_KEY } from '../../app/constants';
import { mergePreferences, readPreferences } from '../../app/helpers/preferenceHelpers';

function storageWith(value: unknown): Storage {
  const items = new Map([[USER_PREFERENCES_STORAGE_KEY, JSON.stringify(value)]]);

  return {
    getItem: (key: string) => items.get(key) ?? null
  } as Storage;
}

describe('readPreferences', () => {
  it('turns the assistant on for preferences saved before the setting existed', () => {
    expect(readPreferences(storageWith({ recentSessionsLimit: 25 })).assistantIsEnabled).toBe(true);
  });

  it('keeps the assistant off once the user turns it off', () => {
    expect(readPreferences(storageWith({ assistantIsEnabled: false })).assistantIsEnabled).toBe(
      false
    );
  });
});

describe('mergePreferences', () => {
  it('keeps a key another caller saved after this caller read its copy', () => {
    const items = new Map<string, string>();
    const storage = {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value)
    } as Storage;

    mergePreferences({ dashboardFilterVehicleId: 'v1' }, storage);
    const merged = mergePreferences({ sessionsFilterVehicleId: 'v2' }, storage);

    expect(merged.dashboardFilterVehicleId).toBe('v1');
    expect(merged.sessionsFilterVehicleId).toBe('v2');
  });

  it('does not throw when storage is full, so a record already saved is not left hanging', () => {
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      }
    } as unknown as Storage;

    expect(() => mergePreferences({ lastVehicleId: 'v1' }, storage)).not.toThrow();
  });
});
