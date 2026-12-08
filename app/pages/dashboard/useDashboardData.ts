import { useEffect, useMemo, useState } from 'react';
import { useLiveSessions } from '../../hooks/useLiveSessions';
import { useVehiclesAndLocations } from '../../hooks/useVehiclesAndLocations';
import { useUserPreferences } from '../../hooks/useUserPreferences';
import { useSettings } from '../../hooks/useSettings';
import { createVehicleMap, createLocationMap, filterSessions } from '../../helpers/sessionHelpers';
import type { SessionWithMetadata } from '../../helpers/sessionHelpers';
import type {
  ChargingSessionRecord,
  VehicleRecord,
  LocationRecord,
  SettingsRecord
} from '../../data/data-types';
import type { SessionStats, GasComparisonStats } from './dashboard-types';
import type { SessionFilter } from '../../types/shared-types';
import { computeStats, buildRecentSessions } from '../../helpers/statsHelpers';
import {
  buildChartData,
  buildMonthlyChartData,
  getChartNumDays,
  getChartNumMonths
} from '../../helpers/chartHelpers';
import { computeGasComparison } from '../../helpers/gasComparisonHelpers';
import type { ChartData } from './chart-types';

type UseDashboardDataResult = {
  stats: SessionStats;
  recentSessions: SessionWithMetadata[];
  chartData: ChartData;
  vehicles: VehicleRecord[];
  locations: LocationRecord[];
  hasAnySessions: boolean;
  gasComparison: GasComparisonStats | null;
  // Not read by the Dashboard yet; the Dashboard assistant will answer questions from it
  filteredSessions: ChargingSessionRecord[];
  isLoading: boolean;
};

const MONTHLY_TIME_RANGES = new Set(['3m', '6m', '12m', 'all']);

export function useDashboardData(filter: SessionFilter): UseDashboardDataResult {
  const { sessions, isLoading: isLoadingSessions, loadedAt: now } = useLiveSessions();
  const { activeVehicles: vehicles, activeLocations: locations } = useVehiclesAndLocations();
  const { preferences } = useUserPreferences();
  const { getSettings } = useSettings();
  // Undefined until the first read; null when the read failed or no settings record exists
  const [settings, setSettings] = useState<SettingsRecord | null>();

  useEffect(() => {
    const loadSettings = async () => {
      const result = await getSettings();
      setSettings(result.success ? (result.data ?? null) : null);
    };

    loadSettings();
  }, [getSettings]);

  const derived = useMemo(() => {
    const vehicleMap = createVehicleMap(vehicles);
    const locationMap = createLocationMap(locations);
    const filteredSessions = filterSessions(sessions, filter, now);

    const selectedVehicle = filter.vehicleId
      ? (vehicles.find((v) => v.id === filter.vehicleId) ?? null)
      : null;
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

    return {
      filteredSessions,
      stats: computeStats(filteredSessions, locationMap, sessions, vehicleMap, settings ?? null),
      gasComparison: settings
        ? computeGasComparison(filteredSessions, selectedVehicle, settings)
        : null,
      chartData,
      // Recent sessions ignore the filter on purpose
      recentSessions: buildRecentSessions(
        sessions,
        vehicleMap,
        locationMap,
        preferences.recentSessionsLimit
      )
    };
  }, [sessions, now, settings, filter, vehicles, locations, preferences.recentSessionsLimit]);

  return {
    ...derived,
    vehicles,
    locations,
    hasAnySessions: sessions.length > 0,
    isLoading: isLoadingSessions || settings === undefined
  };
}
