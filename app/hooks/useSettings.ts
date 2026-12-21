import { useCallback } from 'react';
import { useDatabase } from './useDatabase';
import type { SettingsRecord } from '../data/data-types';
import { SETTINGS_KEY } from '../data/constants';
import { success, failure } from '../../shared/resultUtils';
import type { Result } from '../../shared/result-types';

export function useSettings() {
  const { db } = useDatabase();

  const getSettings = useCallback(async (): Promise<Result<SettingsRecord | undefined>> => {
    try {
      const settings = await db.settings.get(SETTINGS_KEY);
      const result = success(settings);

      return result;
    } catch (err) {
      console.error('Failed to get settings:', err);
      const result = failure('Failed to load settings');

      return result;
    }
  }, [db]);

  const updateSettings = useCallback(
    async (updates: Partial<Omit<SettingsRecord, 'key'>>): Promise<Result<boolean>> => {
      try {
        await db.settings
          .where('key')
          .equals(SETTINGS_KEY)
          .modify((settings) => {
            // must mutate the existing object for Dexie to detect the change
            Object.assign(settings, updates);
          });

        const result = success(true);

        return result;
      } catch (err) {
        console.error('Failed to update settings:', err);
        const result = failure('Failed to update settings');

        return result;
      }
    },
    [db]
  );

  const completeOnboarding = useCallback(async (): Promise<void> => {
    // Starts the reminder interval at onboarding instead of epoch 0, which would remind at once.
    // Uses the dismissal time rather than lastBackupAt, so Settings doesn't claim a backup that never happened
    await updateSettings({ onboardingComplete: true, backupReminderDismissedAt: Date.now() });
  }, [updateSettings]);

  const settingsApi = {
    getSettings,
    updateSettings,
    completeOnboarding
  };

  return settingsApi;
}
