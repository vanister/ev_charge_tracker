import { describe, expect, it } from 'vitest';
import { USER_PREFERENCES_STORAGE_KEY } from '../../src/constants';
import { readPreferences } from '../../src/helpers/preferenceHelpers';

function storageWith(value: unknown): Storage {
  const items = new Map([[USER_PREFERENCES_STORAGE_KEY, JSON.stringify(value)]]);

  return {
    getItem: (key: string) => items.get(key) ?? null
  } as Storage;
}

describe('readPreferences', () => {
  it('turns the assistant on for preferences saved before the setting existed', () => {
    expect(readPreferences(storageWith({ recentSessionsLimit: 25 })).isAssistantEnabled).toBe(true);
  });

  it('keeps the assistant off once the user turns it off', () => {
    expect(readPreferences(storageWith({ isAssistantEnabled: false })).isAssistantEnabled).toBe(
      false
    );
  });
});
