import { expect, test } from '@playwright/test';
import type { ChargingSessionRecord } from '../app/data/data-types';
import { seedData, TEST_VEHICLE_ID } from './e2eFixtures';

const SESSION: ChargingSessionRecord = {
  id: 'session-1',
  vehicleId: TEST_VEHICLE_ID,
  locationId: 'loc-home',
  energyKwh: 40.125,
  ratePerKwh: 0.1255,
  costCents: 504,
  chargedAt: new Date(2026, 0, 15, 12).getTime()
};

// Rounding the rate or energy to load the form would change the cost of a session on any save
test('saving an edit keeps the rate and energy as they were stored', async ({ page }) => {
  await seedData(page, [SESSION]);
  await page.goto(`/sessions/${SESSION.id}/edit`);

  await expect(page.getByLabel('Rate ($/kWh)')).toHaveValue('0.1255');
  await page.getByLabel('Notes (optional)').fill('Edited');
  await page.getByRole('button', { name: 'Update Session' }).click();
  await expect(page).toHaveURL(/\/sessions$/);

  const saved = await page.evaluate(async (id) => {
    const { db } = await import('/app/data/db.ts');
    const session = await db.sessions.get(id);

    return session;
  }, SESSION.id);

  expect(saved).toMatchObject({ ...SESSION, notes: 'Edited' });
});
