import { useState, useCallback } from 'react';
import type { UserPreferences } from '../types/preference-types';
import { DEFAULT_PREFERENCES } from '../constants';
import { readPreferences, mergePreferences, clearPreferences } from '../helpers/preferenceHelpers';

export function useUserPreferences(storage: Storage = localStorage) {
  const [preferences, setPreferences] = useState<UserPreferences>(() => readPreferences(storage));

  const updatePreferences = useCallback(
    (partial: Partial<UserPreferences>) => {
      setPreferences(mergePreferences(partial, storage));
    },
    [storage]
  );

  const resetPreferences = useCallback(() => {
    clearPreferences(storage);
    setPreferences({ ...DEFAULT_PREFERENCES });
  }, [storage]);

  const userPreferences = { preferences, updatePreferences, resetPreferences };

  return userPreferences;
}
