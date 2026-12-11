import { useEffect, useMemo, useState } from 'react';
import { useLiveSessions } from '../../hooks/useLiveSessions';
import { useVehiclesAndLocations } from '../../hooks/useVehiclesAndLocations';
import { useUserPreferences } from '../../hooks/useUserPreferences';
import { useSettings } from '../../hooks/useSettings';
import { buildDashboardData } from '../../helpers/dashboardHelpers';
import type { SessionWithMetadata } from '../../helpers/sessionHelpers';
import type {
  ChargingSessionRecord,
  VehicleRecord,
  LocationRecord,
  SettingsRecord
} from '../../data/data-types';
import type { SessionStats, GasComparisonStats } from './dashboard-types';
import type { SessionFilter } from '../../types/shared-types';
import type { ChartData } from './chart-types';

type UseDashboardDataResult = {
  stats: SessionStats;
  recentSessions: SessionWithMetadata[];
  chartData: ChartData;
  vehicles: VehicleRecord[];
  locations: LocationRecord[];
  hasAnySessions: boolean;
  gasComparison: GasComparisonStats | null;
  filteredSessions: ChargingSessionRecord[];
  // Every live session, unfiltered
  sessions: ChargingSessionRecord[];
  settings: SettingsRecord | null;
  now: number;
  isLoading: boolean;
};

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

  const derived = useMemo(
    () =>
      buildDashboardData({
        sessions,
        vehicles,
        locations,
        settings: settings ?? null,
        filter,
        recentSessionsLimit: preferences.recentSessionsLimit,
        now
      }),
    [sessions, now, settings, filter, vehicles, locations, preferences.recentSessionsLimit]
  );

  return {
    ...derived,
    sessions,
    settings: settings ?? null,
    now,
    vehicles,
    locations,
    hasAnySessions: sessions.length > 0,
    isLoading: isLoadingSessions || settings === undefined
  };
}
