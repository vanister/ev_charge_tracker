import { expect, test, type Page } from '@playwright/test';
import type {
  ChargingSessionRecord,
  LocationRecord,
  MaintenanceRecord,
  SettingsRecord,
  VehicleRecord
} from '../app/data/data-types';
import { seedData, TEST_VEHICLE_ID } from './e2eFixtures';

type RecordsByStore = {
  vehicles: VehicleRecord;
  locations: LocationRecord;
  sessions: ChargingSessionRecord;
  maintenanceRecords: MaintenanceRecord;
  settings: SettingsRecord;
};

// The forms convert what was typed before saving, so these check the stored records and not only
// what the screen shows
test.describe('record forms', () => {
  test('adds a vehicle and saves an edit to one field', async ({ page }) => {
    await seedData(page, []);
    await page.goto('/settings/vehicles/add');
    await page.getByLabel('Year').fill('2024');
    await page.getByLabel('Make').fill('Ford');
    await page.getByLabel('Model').fill('Mach-E');
    await page.getByLabel('Trim').fill('Premium');
    await page.getByLabel('Battery Capacity (kWh)').fill('91');
    await page.getByLabel('Range (mi)').fill('290');
    await page.getByRole('button', { name: 'Add Vehicle' }).click();
    await expect(page).toHaveURL(/\/settings#vehicles$/);

    const added = (await readRecords(page, 'vehicles')).find((v) => v.model === 'Mach-E');

    expect(added).toMatchObject({ year: 2024, batteryCapacity: 91, range: 290, trim: 'Premium' });

    await page.goto(`/settings/vehicles/${added!.id}/edit`);
    await page.getByLabel('Range (mi)').fill('300');
    await page.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page).toHaveURL(/\/settings#vehicles$/);

    const edited = (await readRecords(page, 'vehicles')).find((v) => v.id === added!.id);

    expect(edited).toEqual({ ...added, range: 300 });
  });

  test('saves a location rate without rounding it', async ({ page }) => {
    await seedData(page, []);
    const original = (await readRecords(page, 'locations')).find((l) => l.id === 'loc-home');

    await page.goto('/settings/locations/loc-home/edit');
    await page.getByLabel('Default Rate ($/kWh)').fill('0.125');
    await page.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page).toHaveURL(/\/settings$/);

    const saved = (await readRecords(page, 'locations')).find((l) => l.id === 'loc-home');

    expect(saved).toEqual({ ...original, defaultRate: 0.125 });
  });

  test('saves the gas price typed in dollars as cents', async ({ page }) => {
    await seedData(page, []);
    await page.goto('/settings/gas-comparison/edit');
    await page.getByLabel('Average Gas Price ($/gal)').fill('3.99');
    await page.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page).toHaveURL(/\/settings$/);

    const [settings] = await readRecords(page, 'settings');

    expect(settings).toMatchObject({ gasPriceCents: 399 });
  });

  test('adds a maintenance record and saves an edit to its cost', async ({ page }) => {
    await seedData(page, []);
    await page.goto('/maintenance/add');
    await page.getByLabel('Vehicle').selectOption(TEST_VEHICLE_ID);
    await page.getByLabel('Service Type').selectOption('inspection');
    await page.getByLabel('Cost (optional)').fill('45.50');
    await page.getByLabel('Mileage (optional)', { exact: true }).fill('12000');
    await page.getByRole('button', { name: 'Add Record' }).click();
    await expect(page).toHaveURL(/\/maintenance(\?|$)/);

    const [added] = await readRecords(page, 'maintenanceRecords');

    expect(added).toMatchObject({ type: 'inspection', costCents: 4550, mileage: 12000 });

    await page.goto(`/maintenance/${added.id}/edit`);
    await page.getByLabel('Cost (optional)').fill('50');
    await page.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page).toHaveURL(/\/maintenance(\?|$)/);

    const [edited] = await readRecords(page, 'maintenanceRecords');

    expect(edited).toMatchObject({ costCents: 5000, mileage: 12000 });
  });

  test('adds a session with the typed rate and the default gas price', async ({ page }) => {
    await seedData(page, []);
    const home = (await readRecords(page, 'locations')).find((l) => l.id === 'loc-home');

    await page.goto('/sessions/add');
    await page.getByLabel('Vehicle').selectOption(TEST_VEHICLE_ID);
    await page.getByLabel('Location').selectOption('loc-home');

    await expect(page.getByLabel('Rate ($/kWh)')).toHaveValue(`${home!.defaultRate}`);
    await page.getByLabel('Rate ($/kWh)').fill('0.125');
    await page.getByLabel('Energy (kWh)').fill('40');
    await page.getByRole('button', { name: 'Add Session' }).click();
    await expect(page).toHaveURL(/\/sessions$/);

    const [saved] = await readRecords(page, 'sessions');

    expect(saved).toMatchObject({ costCents: 500, gasPriceCents: 350 });
  });

  test('keeps the battery capacity typed during onboarding', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Get Started' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByLabel('Year').fill('2024');
    await page.getByLabel('Make').fill('Ford');
    await page.getByLabel('Model').fill('Mach-E');
    await page.getByLabel('Battery Capacity (kWh)').fill('91');
    await page.getByRole('button', { name: 'Create Vehicle' }).click();
    await page.getByRole('button', { name: 'Finish' }).click();
    await expect(page).toHaveURL(/:\d+\/(\?|$)/);

    const [vehicle] = await readRecords(page, 'vehicles');

    expect(vehicle).toMatchObject({ model: 'Mach-E', batteryCapacity: 91 });
  });
});

async function readRecords<TStore extends keyof RecordsByStore>(
  page: Page,
  store: TStore
): Promise<RecordsByStore[TStore][]> {
  const records = await page.evaluate(async (name) => {
    const { db } = await import('/app/data/db.ts');
    const rows = await db.table(name).toArray();

    return rows;
  }, store);

  return records;
}
