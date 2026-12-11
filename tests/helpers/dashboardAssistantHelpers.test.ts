import { describe, expect, it } from 'vitest';
import type {
  ChargingSessionRecord,
  LocationRecord,
  VehicleRecord
} from '../../app/data/data-types';
import {
  buildAnswerScope,
  buildDashboardContext,
  resolveStatsQuestion
} from '../../app/helpers/dashboardAssistantHelpers';
import type { StatsData } from '../../app/types/assistant-types';

const makeVehicle = (overrides: Partial<VehicleRecord>): VehicleRecord => ({
  id: 'v1',
  make: 'Tesla',
  model: 'Model 3',
  year: 2022,
  icon: '🚗',
  createdAt: 0,
  isActive: 1,
  ...overrides
});

const makeLocation = (overrides: Partial<LocationRecord>): LocationRecord => ({
  id: 'l1',
  name: 'Home',
  icon: 'home',
  color: '#aaa',
  defaultRate: 0.15,
  createdAt: 0,
  isActive: 1,
  ...overrides
});

const makeSession = (overrides: Partial<ChargingSessionRecord>): ChargingSessionRecord => ({
  id: 's1',
  vehicleId: 'v1',
  locationId: 'l1',
  energyKwh: 10,
  ratePerKwh: 0.1,
  costCents: 1000,
  chargedAt: new Date(2026, 9, 15, 12).getTime(),
  ...overrides
});

const VEHICLES = [makeVehicle({ id: 'v1', name: 'Daily' }), makeVehicle({ id: 'v2' })];
const LOCATIONS = [
  makeLocation({ id: 'l1', name: 'Home' }),
  makeLocation({ id: 'l2', name: 'Work' })
];

// Home in October and November, Work in November
const SESSIONS = [
  makeSession({ id: 's1' }),
  makeSession({
    id: 's2',
    energyKwh: 5,
    costCents: 500,
    chargedAt: new Date(2026, 10, 15, 12).getTime()
  }),
  makeSession({
    id: 's3',
    vehicleId: 'v2',
    locationId: 'l2',
    energyKwh: 20,
    costCents: 2000,
    chargedAt: new Date(2026, 10, 16, 12).getTime()
  })
];

const DATA: StatsData = {
  filteredSessions: SESSIONS,
  allSessions: SESSIONS,
  vehicles: VEHICLES,
  locations: LOCATIONS,
  settings: null,
  selectedVehicle: null,
  scope: 'All · All vehicles · All locations'
};

function answerOf(args: Parameters<typeof resolveStatsQuestion>[0], data: StatsData = DATA) {
  return resolveStatsQuestion(args, data).answer;
}

describe('buildDashboardContext', () => {
  it('names the filters and leaves unset ones null', () => {
    const context = buildDashboardContext(
      { vehicles: VEHICLES, locations: LOCATIONS, filter: { range: '3m', vehicleId: 'v2' } },
      new Date(2026, 10, 28, 9, 30).getTime(),
      'UTC'
    );

    expect(context).toEqual({
      now: '2026-11-28T09:30',
      timeZone: 'UTC',
      filter: { range: 'Last 3 Months', vehicle: 'Tesla Model 3', location: null },
      vehicles: ['Daily', 'Tesla Model 3'],
      locations: ['Home', 'Work']
    });
    expect(buildAnswerScope(context)).toBe('Last 3 Months · Tesla Model 3 · All locations');
  });
});

describe('resolveStatsQuestion', () => {
  it('says so when the filters match no sessions', () => {
    const message = resolveStatsQuestion(
      { metrics: ['totalCost'] },
      { ...DATA, filteredSessions: [] }
    );

    expect(message.text).toBe('No sessions match your current filters.');
    expect(message.answer).toBeUndefined();
  });

  it('answers one metric as one formatted row', () => {
    expect(answerOf({ metrics: ['totalCost'] })).toMatchObject({
      title: 'Total cost',
      rows: [{ label: 'Total cost', value: '$35.00' }],
      scope: DATA.scope
    });
  });

  it('gives one row per location, sorted by name', () => {
    expect(answerOf({ metrics: ['totalCost'], groupBy: 'location' })).toMatchObject({
      title: 'Total cost by location',
      rows: [
        { label: 'Home', value: '$15.00' },
        { label: 'Work', value: '$20.00' }
      ]
    });
  });

  it('orders months oldest first', () => {
    const rows = answerOf({ metrics: ['sessionCount'], groupBy: 'month' })?.rows;

    expect(rows).toEqual([
      { label: "Oct '26", value: '1' },
      { label: "Nov '26", value: '2' }
    ]);
  });

  it('sorts groups by the first metric', () => {
    const labels = (sort: 'highest' | 'lowest') =>
      answerOf({ metrics: ['totalCost'], groupBy: 'location', sort })?.rows.map((r) => r.label);

    expect(labels('highest')).toEqual(['Work', 'Home']);
    expect(labels('lowest')).toEqual(['Home', 'Work']);
  });

  it('labels a vehicle group by its display name', () => {
    const rows = answerOf({ metrics: ['totalEnergy'], groupBy: 'vehicle' })?.rows;

    expect(rows).toEqual([
      { label: 'Daily', value: '15.0 kWh' },
      { label: 'Tesla Model 3', value: '20.0 kWh' }
    ]);
  });

  it('labels a deleted location as Unknown', () => {
    const rows = answerOf(
      { metrics: ['sessionCount'], groupBy: 'location' },
      { ...DATA, locations: [LOCATIONS[0]] }
    )?.rows;

    expect(rows?.map((row) => row.label)).toEqual(['Home', 'Unknown']);
  });

  it('shows not enough data for savings without settings', () => {
    expect(answerOf({ metrics: ['gasSavings'] })?.rows).toEqual([
      { label: 'Savings vs gas', value: 'Not enough data' }
    ]);
  });

  it('joins several metrics in a group row', () => {
    const rows = answerOf({
      metrics: ['totalCost', 'totalEnergy', 'sessionCount'],
      groupBy: 'location'
    })?.rows;

    expect(rows?.[0]).toEqual({ label: 'Home', value: '$15.00 · 15.0 kWh · 2' });
  });

  it('formats rate, average cost and cost per mile', () => {
    const rows = answerOf({ metrics: ['avgRate', 'avgCostPerSession', 'costPerMile'] })?.rows;

    expect(rows?.[0].value).toBe('$1.00/kWh');
    expect(rows?.[1].value).toBe('$11.67');
    expect(rows?.[2].value).toMatch(/^\$\d+\.\d{2}\/mi/);
  });

  it('marks miles estimated from energy', () => {
    expect(answerOf({ metrics: ['totalMiles'] })?.rows[0].value).toMatch(/ mi \(est\.\)$/);
  });
});
