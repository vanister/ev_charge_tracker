import type { Page } from '@playwright/test';
import type { AssistantResponse } from '../shared/assistant-types';
import { DEFAULT_LOCATIONS } from '../app/data/constants';
import type { ChargingSessionRecord } from '../app/data/data-types';

export const TEST_VEHICLE_ID = 'veh-1';

export async function seedData(page: Page, sessions: ChargingSessionRecord[]) {
  await page.goto('/');

  // Runs in the page so the seed goes through the app's own Dexie instance and schema
  await page.evaluate(
    async ({ sessions, locations, vehicleId }) => {
      const { db } = await import('/app/data/db.ts');
      const now = Date.now();

      // The app seeds its own defaults on first load, so wait for that to finish to avoid clashing
      // with it
      // Default locations are the last thing it seeds
      while ((await db.settings.count()) === 0 || (await db.locations.count()) === 0) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }

      await db.transaction(
        'rw',
        [db.settings, db.vehicles, db.locations, db.sessions],
        async () => {
          await Promise.all([
            db.settings.clear(),
            db.vehicles.clear(),
            db.locations.clear(),
            db.sessions.clear()
          ]);

          await db.settings.put({
            key: 'app-settings',
            onboardingComplete: true,
            backupReminderInterval: '3d',
            backupReminderDismissedAt: now
          });
          await db.vehicles.put({
            id: vehicleId,
            name: 'Daily Driver',
            make: 'Test',
            model: 'EV',
            year: 2024,
            icon: '🚗',
            createdAt: now,
            isActive: 1
          });
          await db.locations.bulkPut(
            locations.map((location, index) => ({
              ...location,
              id: ['loc-home', 'loc-dc', 'loc-other', 'loc-work'][index],
              createdAt: now,
              isActive: 1 as const
            }))
          );
          await db.sessions.bulkPut(sessions);
        }
      );
    },
    { sessions, locations: DEFAULT_LOCATIONS, vehicleId: TEST_VEHICLE_ID }
  );

  await page.reload();
}

// The real model is never called, so runs are free and repeatable
export async function mockAssistant(page: Page, response: AssistantResponse) {
  await page.route('**/api/assistant', (route) => route.fulfill({ json: response }));
}
