import type {
  ChargingSessionRecord,
  LocationRecord,
  SettingsRecord,
  VehicleRecord
} from '../data/data-types';
import type { SessionWithMetadata } from './sessionHelpers';
import type { ChartData } from '../pages/dashboard/chart-types';
import type { GasComparisonStats, SessionStats } from '../pages/dashboard/dashboard-types';
import type { SessionFilter } from '../types/shared-types';
import {
  buildChartData,
  buildMonthlyChartData,
  getChartNumDays,
  getChartNumMonths
} from './chartHelpers';
import { computeGasComparison } from './gasComparisonHelpers';
import { createLocationMap, createVehicleMap, filterSessions } from './sessionHelpers';
import { buildRecentSessions, computeStats } from './statsHelpers';

export type DashboardDataInput = {
  sessions: ChargingSessionRecord[];
  vehicles: VehicleRecord[];
  locations: LocationRecord[];
  settings: SettingsRecord | null;
  filter: SessionFilter;
  recentSessionsLimit: number;
  now: number;
};

export type DashboardData = {
  filteredSessions: ChargingSessionRecord[];
  stats: SessionStats;
  gasComparison: GasComparisonStats | null;
  chartData: ChartData;
  recentSessions: SessionWithMetadata[];
};

const MONTHLY_TIME_RANGES = new Set(['3m', '6m', '12m', 'all']);

export function buildDashboardData(input: DashboardDataInput): DashboardData {
  const { sessions, vehicles, locations, settings, filter, recentSessionsLimit, now } = input;
  const vehicleMap = createVehicleMap(vehicles);
  const locationMap = createLocationMap(locations);
  const filteredSessions = filterSessions(sessions, filter, now);

  const selectedVehicle = filter.vehicleId ? (vehicleMap.get(filter.vehicleId) ?? null) : null;
  // When filtering by location, only show that location in the chart
  const locationsForChart = filter.locationId
    ? locations.filter((l) => l.id === filter.locationId)
    : locations;

  const chartData = MONTHLY_TIME_RANGES.has(filter.range)
    ? buildMonthlyChartData(
        filteredSessions,
        locationsForChart,
        getChartNumMonths(filter.range, filteredSessions)
      )
    : buildChartData(filteredSessions, locationsForChart, getChartNumDays(filter.range), now);

  const dashboardData: DashboardData = {
    filteredSessions,
    stats: computeStats(filteredSessions, locationMap, sessions, vehicleMap, settings),
    gasComparison: settings
      ? computeGasComparison(filteredSessions, selectedVehicle, settings)
      : null,
    chartData,
    // Recent sessions ignore the filter on purpose
    recentSessions: buildRecentSessions(sessions, vehicleMap, locationMap, recentSessionsLimit)
  };

  return dashboardData;
}
