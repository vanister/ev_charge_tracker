import type { UserPreferences } from '../types/preference-types';
import { USER_PREFERENCES_STORAGE_KEY, DEFAULT_PREFERENCES } from '../constants';

export function readPreferences(storage: Storage = localStorage): UserPreferences {
  try {
    const raw = storage.getItem(USER_PREFERENCES_STORAGE_KEY);

    if (!raw) {
      return { ...DEFAULT_PREFERENCES };
    }

    const parsed = JSON.parse(raw) as Partial<UserPreferences>;

    const preferences: UserPreferences = { ...DEFAULT_PREFERENCES, ...parsed };

    return preferences;
  } catch {
    const preferences: UserPreferences = { ...DEFAULT_PREFERENCES };

    return preferences;
  }
}

export function writePreferences(prefs: UserPreferences, storage: Storage = localStorage): void {
  // Full or blocked storage only loses the preference, it must not fail a save that already happened
  try {
    storage.setItem(USER_PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch (err) {
    console.error('Failed to save preferences:', err);
  }
}

// Merges into a fresh read so one page's stale copy can't overwrite keys another page saved
export function mergePreferences(
  partial: Partial<UserPreferences>,
  storage: Storage = localStorage
): UserPreferences {
  const merged = { ...readPreferences(storage), ...partial };

  writePreferences(merged, storage);

  return merged;
}

export function clearPreferences(storage: Storage = localStorage): void {
  storage.removeItem(USER_PREFERENCES_STORAGE_KEY);
}
