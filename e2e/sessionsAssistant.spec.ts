import { expect, test, type Page } from '@playwright/test';
import type { ChargingSessionRecord } from '../app/data/data-types';
import type { AssistantResponse } from '../shared/assistant-types';
import { mockAssistant, seedData, TEST_VEHICLE_ID } from './e2eFixtures';

const DAY_MS = 24 * 60 * 60 * 1000;

// The assistant refers to records by the first five characters of their id
const HOME_SHORT_ID = 'loc-h';

const ADD_RESPONSE = proposalAdding(30);

test.beforeEach(async ({ page }) => {
  await seedData(page, createSessions());
  await page.goto('/sessions');
});

test('approving a proposal adds the session to the list', async ({ page }) => {
  await mockAssistant(page, ADD_RESPONSE);
  await sendMessage(page, 'Charged 30 kWh at home');

  await expect(page.getByText('New session')).toBeVisible();
  await page.getByRole('button', { name: 'Approve' }).click();

  await expect(page.getByText('Approved')).toBeVisible();
  // Scoped to the page, since the transcript and the card also mention the energy
  await expect(page.getByRole('main').getByText('30.0 kWh')).toBeVisible();
});

test('discarding a proposal leaves the list alone', async ({ page }) => {
  await mockAssistant(page, ADD_RESPONSE);
  await sendMessage(page, 'Charged 30 kWh at home');

  await page.getByRole('button', { name: 'Discard' }).click();

  await expect(page.getByText('Discarded')).toBeVisible();
  await expect(page.getByRole('main').getByText('30.0 kWh')).toHaveCount(0);
});

test('a revision replaces the earlier proposal', async ({ page }) => {
  await mockAssistant(page, ADD_RESPONSE);
  await sendMessage(page, 'Charged 30 kWh at home');
  await expect(page.getByRole('button', { name: 'Approve' })).toBeVisible();

  await mockAssistant(page, proposalAdding(35));
  await sendMessage(page, 'Make it 35 kWh');

  await expect(page.getByText('Replaced by a newer proposal')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toHaveCount(1);
});

function proposalAdding(energyKwh: number): AssistantResponse {
  return {
    type: 'final',
    reply: {
      type: 'proposal',
      text: null,
      proposeSession: { type: 'add', session: { energyKwh, locationId: HOME_SHORT_ID } }
    }
  };
}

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

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  // Focus alone also happens with a hardware keyboard, where the panel should keep its size
  test('the panel grows only once the software keyboard takes space', async ({ page }) => {
    await page.getByRole('button', { name: 'Open assistant' }).click();
    const panel = page.getByRole('dialog', { name: 'Assistant' });
    const getHeight = async () => (await panel.boundingBox())?.height;

    await page.getByRole('textbox', { name: 'Message the assistant' }).focus();
    await expect.poll(getHeight).toBe(422);

    // Shrinking the viewport is what the software keyboard does
    await page.setViewportSize({ width: 390, height: 500 });
    await expect.poll(getHeight).toBe(444);
  });
});
