import { useState, useEffect } from 'react';
import { useSessions } from '../../hooks/useSessions';
import { useVehiclesAndLocations } from '../../hooks/useVehiclesAndLocations';
import { useUserPreferences } from '../../hooks/useUserPreferences';
import { useSettings } from '../../hooks/useSettings';
import { createVehicleMap, createLocationMap } from '../../helpers/sessionHelpers';
import type { SessionWithMetadata } from '../../helpers/sessionHelpers';
import type { VehicleRecord, LocationRecord } from '../../data/data-types';
import type { SessionStats, DashboardFilter, GasComparisonStats } from './dashboard-types';
import { computeStats, buildRecentSessions } from '../../helpers/statsHelpers';
import {
  buildChartData,
  buildMonthlyChartData,
  getChartNumDays,
  getChartNumMonths
} from '../../helpers/chartHelpers';
import { getDateRangeForTimeFilter } from '../../utilities/dateUtils';
import { computeGasComparison } from '../../helpers/gasComparisonHelpers';
import type { ChartData } from './chart-types';

type UseDashboardDataResult = {
  stats: SessionStats | null;
  recentSessions: SessionWithMetadata[];
  chartData: ChartData | null;
  vehicles: VehicleRecord[];
  locations: LocationRecord[];
  hasAnySessions: boolean;
  gasComparison: GasComparisonStats | null;
  isLoading: boolean;
  error: string | null;
};

const MONTHLY_TIME_RANGES = new Set(['3m', '6m', '12m', 'all']);

export function useDashboardData(filter: DashboardFilter): UseDashboardDataResult {
  const [stats, setStats] = useState<SessionStats | null>(null);
  const [recentSessions, setRecentSessions] = useState<SessionWithMetadata[]>([]);
  const [chartData, setChartData] = useState<ChartData | null>(null);
  const [hasAnySessions, setHasAnySessions] = useState(false);
  const [gasComparison, setGasComparison] = useState<GasComparisonStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const { getSessionList } = useSessions();
  const { activeVehicles: vehicles, locations } = useVehiclesAndLocations();
  const { preferences } = useUserPreferences();
  const { getSettings } = useSettings();

  useEffect(() => {
    const loadData = async () => {
      const [sessionResult, settingsResult] = await Promise.all([getSessionList(), getSettings()]);

      if (!sessionResult.success) {
        setError('Failed to load dashboard data');
        setIsLoading(false);
        return;
      }

      const allSessions = sessionResult.data;
      setHasAnySessions(allSessions.length > 0);
      const vehicleMap = createVehicleMap(vehicles);
      const locationMap = createLocationMap(locations);

      // Capture once so filter and chart use the same reference instant
      const now = Date.now();

      // Filter sessions in-memory so recentSessions can use the unfiltered list
      const dateRange = getDateRangeForTimeFilter(filter.timeRange, now);
      const filtered = allSessions.filter((s) => {
        if (filter.vehicleId && s.vehicleId !== filter.vehicleId) {
          return false;
        }
        if (filter.locationId && s.locationId !== filter.locationId) {
          return false;
        }
        if (dateRange && (s.chargedAt < dateRange.start || s.chargedAt > dateRange.end)) {
          return false;
        }
        return true;
      });

      const settings = settingsResult.success ? (settingsResult.data ?? null) : null;
      const computedStats = computeStats(filtered, locationMap, allSessions, vehicleMap, settings);

      const selectedVehicle = filter.vehicleId
        ? (vehicles.find((v) => v.id === filter.vehicleId) ?? null)
        : null;
      const computedGasComparison =
        settingsResult.success && settingsResult.data
          ? computeGasComparison(filtered, selectedVehicle, settingsResult.data)
          : null;

      // When filtering by location, only show that location in the chart
      const locationsForChart = filter.locationId
        ? locations.filter((l) => l.id === filter.locationId)
        : locations;

      const isMonthly = MONTHLY_TIME_RANGES.has(filter.timeRange);
      const computedChartData = isMonthly
        ? buildMonthlyChartData(
            filtered,
            locationsForChart,
            getChartNumMonths(filter.timeRange, filtered)
          )
        : buildChartData(filtered, locationsForChart, getChartNumDays(filter.timeRange), now);

      const computedRecentSessions = buildRecentSessions(
        allSessions,
        vehicleMap,
        locationMap,
        preferences.recentSessionsLimit
      );

      setStats(computedStats);
      setChartData(computedChartData);
      setRecentSessions(computedRecentSessions);
      setGasComparison(computedGasComparison);
      setIsLoading(false);
    };

    loadData();
  }, [
    getSessionList,
    vehicles,
    locations,
    getSettings,
    filter.timeRange,
    filter.vehicleId,
    filter.locationId,
    preferences.recentSessionsLimit
  ]);

  return {
    stats,
    recentSessions,
    chartData,
    vehicles,
    locations,
    hasAnySessions,
    gasComparison,
    isLoading,
    error
  };
}
