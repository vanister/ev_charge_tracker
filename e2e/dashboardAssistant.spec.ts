import { expect, test, type Page } from '@playwright/test';
import type { ChargingSessionRecord } from '../app/data/data-types';
import { DASHBOARD_ASSISTANT_ENABLED } from '../app/constants';
import { mockAssistant, seedData, TEST_VEHICLE_ID } from './e2eFixtures';

const DAY_MS = 24 * 60 * 60 * 1000;

const COST_BY_LOCATION_RESPONSE = {
  type: 'tool_call',
  call: { tool: 'askStats', args: { metrics: ['totalCost'], groupBy: 'location' } }
} as const;

test.beforeEach(async ({ page }) => {
  await seedData(page, createSessions());
});

test('the Dashboard offers no assistant while it is turned off', async ({ page }) => {
  test.skip(DASHBOARD_ASSISTANT_ENABLED, 'The Dashboard assistant is turned on');

  await page.goto('/');

  await expect(page.getByText('Charge Stats')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open assistant' })).toHaveCount(0);
});

test.describe('with the Dashboard assistant on', () => {
  test.skip(!DASHBOARD_ASSISTANT_ENABLED, 'The Dashboard assistant is turned off');

  test('an answer card shows the numbers and the filters they cover', async ({ page }) => {
    await page.goto('/?range=all');
    await mockAssistant(page, COST_BY_LOCATION_RESPONSE);
    await sendMessage(page, 'How much did I spend at each location?');

    const card = page.locator('.answer-card');

    await expect(card.getByText('Total cost by location')).toBeVisible();
    await expect(card.getByText('Home')).toBeVisible();
    await expect(card.getByText('$1.80')).toBeVisible();
    await expect(card.getByText('Work')).toBeVisible();
    await expect(card.getByText('$1.36')).toBeVisible();
    await expect(card.getByText('All · All vehicles · All locations')).toBeVisible();
  });

  test('a filter that matches nothing is answered in words', async ({ page }) => {
    // The seeded sessions are all at Home and Work, not the fast charger
    await page.goto('/?locationId=loc-dc&range=all');
    await mockAssistant(page, COST_BY_LOCATION_RESPONSE);
    await sendMessage(page, 'How much did I spend at each location?');

    await expect(page.getByText('No sessions match your current filters.')).toBeVisible();
    await expect(page.locator('.answer-card')).toHaveCount(0);
  });

  test('going back from Sessions to the Dashboard opens on the Dashboard conversation', async ({
    page
  }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Sessions' }).click();
    await page.getByRole('button', { name: 'Open assistant' }).click();
    await expect(page.getByText('I can add a charging session')).toBeVisible();

    // The open panel covers the tab bar, so Back is how the user leaves
    await page.goBack();

    await expect(page.getByRole('dialog', { name: 'Assistant' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Open assistant' }).click();

    await expect(page.getByText('I can answer questions about the charging')).toBeVisible();
  });
});

async function sendMessage(page: Page, text: string) {
  const input = page.getByLabel('Message the assistant');

  if (!(await input.isVisible())) {
    await page.getByRole('button', { name: 'Open assistant' }).click();
  }

  await input.fill(text);
  await page.getByRole('button', { name: 'Send message' }).click();
}

function createSessions(): ChargingSessionRecord[] {
  const now = Date.now();

  return [
    {
      id: 'ses-1',
      vehicleId: TEST_VEHICLE_ID,
      locationId: 'loc-home',
      energyKwh: 12,
      ratePerKwh: 0.15,
      costCents: 180,
      chargedAt: now - 3 * DAY_MS
    },
    {
      id: 'ses-2',
      vehicleId: TEST_VEHICLE_ID,
      locationId: 'loc-work',
      energyKwh: 8,
      ratePerKwh: 0.17,
      costCents: 136,
      chargedAt: now - 5 * DAY_MS
    }
  ];
}
