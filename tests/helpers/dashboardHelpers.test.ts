import { describe, it, expect } from 'vitest';
import type {
  ChargingSessionRecord,
  LocationRecord,
  SettingsRecord,
  VehicleRecord
} from '../../app/data/data-types';
import { buildDashboardData } from '../../app/helpers/dashboardHelpers';
import type { DashboardDataInput } from '../../app/helpers/dashboardHelpers';

const NOW = new Date(2026, 5, 15, 12, 0, 0).getTime();
const DAY = 24 * 60 * 60 * 1000;

const vehicles: VehicleRecord[] = [
  { id: 'v1', make: 'Tesla', model: 'Model 3', year: 2022, icon: '🚗', createdAt: 0, isActive: 1 },
  { id: 'v2', make: 'Ford', model: 'Mach-E', year: 2023, icon: '🚗', createdAt: 1, isActive: 1 }
];

const locations: LocationRecord[] = [
  { id: 'l1', name: 'Home', icon: 'home', color: 'blue', order: 0, isActive: 1 },
  { id: 'l2', name: 'Work', icon: 'briefcase', color: 'green', order: 1, isActive: 1 }
] as LocationRecord[];

const settings: SettingsRecord = {
  key: 'app-settings',
  onboardingComplete: true,
  backupReminderInterval: '3d',
  gasPriceCents: 350,
  comparisonMpg: 30
} as SettingsRecord;

const makeSession = (
  id: string,
  vehicleId: string,
  locationId: string,
  chargedAt: number
): ChargingSessionRecord => ({
  id,
  vehicleId,
  locationId,
  chargedAt,
  energyKwh: 10,
  ratePerKwh: 0.2,
  costCents: 200,
  gasPriceCents: 350
});

const sessions = [
  makeSession('a', 'v1', 'l1', NOW - DAY),
  makeSession('b', 'v1', 'l2', NOW - 2 * DAY),
  makeSession('c', 'v2', 'l1', NOW - 3 * DAY),
  makeSession('d', 'v2', 'l2', NOW - 400 * DAY)
];

const makeInput = (overrides: Partial<DashboardDataInput> = {}): DashboardDataInput => ({
  sessions,
  vehicles,
  locations,
  settings: null,
  filter: { range: 'all' },
  recentSessionsLimit: 5,
  now: NOW,
  ...overrides
});

describe('buildDashboardData', () => {
  it('filters sessions and counts only those in stats', () => {
    const result = buildDashboardData(makeInput({ filter: { vehicleId: 'v1', range: 'all' } }));

    expect(result.filteredSessions.map((s) => s.id)).toEqual(['a', 'b']);
    expect(result.stats.sessionCount).toBe(2);
  });

  it('keeps recent sessions unfiltered and capped by the limit', () => {
    const result = buildDashboardData(
      makeInput({ filter: { vehicleId: 'v1', range: '7d' }, recentSessionsLimit: 3 })
    );

    expect(result.recentSessions).toHaveLength(3);
  });

  it('returns no gas comparison without settings', () => {
    expect(buildDashboardData(makeInput()).gasComparison).toBeNull();
  });

  it('computes a gas comparison when settings exist', () => {
    expect(buildDashboardData(makeInput({ settings })).gasComparison).not.toBeNull();
  });

  it('builds a daily chart for day ranges and a monthly chart for month ranges', () => {
    const daily = buildDashboardData(makeInput({ filter: { range: '7d' } }));
    const monthly = buildDashboardData(makeInput({ filter: { range: '3m' } }));

    expect(daily.chartData.bars).toHaveLength(7);
    expect(monthly.chartData.bars.length).toBeLessThanOrEqual(3);
  });

  it('narrows the chart to the filtered location', () => {
    const result = buildDashboardData(makeInput({ filter: { locationId: 'l1', range: '7d' } }));

    expect(result.chartData.locationConfigs.map((l) => l.locationId)).toEqual(['l1']);
  });
});
