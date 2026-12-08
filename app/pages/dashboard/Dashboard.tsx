import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { usePageConfig } from '../../hooks/usePageConfig';
import { useUserPreferences } from '../../hooks/useUserPreferences';
import { useVehiclesAndLocations } from '../../hooks/useVehiclesAndLocations';
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat';
import { useImmerState } from '../../hooks/useImmerState';
import { useDashboardData } from './useDashboardData';
import { EmptyState } from '../../components/EmptyState';
import { Section } from '../../components/Section';
import { FilterPanel } from '../../components/FilterPanel';
import { ChargeStats } from './ChargeStats';
import { ChargeSessionsCharts } from './charts/ChargeSessionsCharts';
import { DashboardRecentSessions } from './DashboardRecentSessions';
import { MaintenanceSummary } from './MaintenanceSummary';
import type { SessionFilter, TimeFilterValue } from '../../types/shared-types';

export function Dashboard() {
  usePageConfig('Dashboard');

  const navigate = useNavigate();
  const { preferences, updatePreferences } = useUserPreferences();
  const { prefs: dateTimePrefs } = useDateTimeFormat();
  const [filtersIsOpen, setFiltersIsOpen] = useState(preferences.dashboardFilterIsOpen ?? true);

  const { activeVehicles, activeLocations } = useVehiclesAndLocations();
  // A saved filter whose vehicle or location was deleted falls back to all
  const [filter, setFilter] = useImmerState<SessionFilter>(() => ({
    range: (preferences.dashboardFilterTimeRange as TimeFilterValue) ?? '31d',
    vehicleId: activeVehicles.find((v) => v.id === preferences.dashboardFilterVehicleId)?.id,
    locationId: activeLocations.find((l) => l.id === preferences.dashboardFilterLocationId)?.id
  }));

  const {
    stats,
    recentSessions,
    chartData,
    vehicles,
    locations,
    hasAnySessions,
    gasComparison,
    isLoading
  } = useDashboardData(filter);

  const handleTimeRangeChange = (value: TimeFilterValue) => {
    setFilter((draft) => {
      draft.range = value;
    });
    updatePreferences({ dashboardFilterTimeRange: value });
  };

  const handleVehicleChange = (id: string | undefined) => {
    setFilter((draft) => {
      draft.vehicleId = id;
    });
    updatePreferences({ dashboardFilterVehicleId: id });
  };

  const handleLocationChange = (id: string | undefined) => {
    setFilter((draft) => {
      draft.locationId = id;
    });
    updatePreferences({ dashboardFilterLocationId: id });
  };

  const handleClearFilters = () => {
    setFilter((draft) => {
      draft.vehicleId = undefined;
      draft.locationId = undefined;
    });
    updatePreferences({
      dashboardFilterVehicleId: undefined,
      dashboardFilterLocationId: undefined
    });
  };

  const handleFilterToggle = () => {
    setFiltersIsOpen(!filtersIsOpen);
    updatePreferences({ dashboardFilterIsOpen: !filtersIsOpen });
  };

  if (!isLoading && !hasAnySessions) {
    return (
      <div className="bg-background flex flex-1 flex-col py-6">
        <EmptyState
          icon="zap"
          title="No charging sessions yet"
          message="Add your first session to start tracking your EV charging stats."
          actionLabel="Add Session"
          onAction={() => navigate('/sessions/add')}
        />
      </div>
    );
  }

  if (isLoading) {
    return null;
  }

  const activeVehicleId = filter.vehicleId ?? preferences.lastVehicleId ?? vehicles[0]?.id;

  return (
    <div className="bg-background px-4 py-6">
      <div className="mx-auto max-w-2xl space-y-8">
        <Section title="Charge Stats" noCard>
          {/* todo - clean the da up by wrapping SessionFilter in a DashboardSessionFilter component */}
          <FilterPanel
            vehicles={vehicles}
            locations={locations}
            selectedVehicleId={filter.vehicleId}
            selectedLocationId={filter.locationId}
            selectedTimeRange={filter.range}
            onVehicleChange={handleVehicleChange}
            onLocationChange={handleLocationChange}
            onTimeRangeChange={handleTimeRangeChange}
            onClearFilters={handleClearFilters}
            isOpen={filtersIsOpen}
            onToggle={handleFilterToggle}
            className="mb-4"
          />
          <div className="space-y-4">
            <ChargeSessionsCharts data={chartData} stats={stats} />
            <ChargeStats stats={stats} gasComparison={gasComparison} />
          </div>
        </Section>

        {activeVehicleId && (
          <Section
            title="Service"
            action={
              <Link to="/maintenance" className="text-primary text-sm font-medium">
                View all
              </Link>
            }
            noCard
          >
            <MaintenanceSummary dateTimeFormatPrefs={dateTimePrefs} />
          </Section>
        )}

        {recentSessions.length > 0 && (
          <Section
            title="Recent Sessions"
            action={
              <Link to="/sessions" className="text-primary text-sm font-medium">
                View all
              </Link>
            }
            noCard
          >
            <DashboardRecentSessions
              sessions={recentSessions}
              dateTimeFormatPrefs={dateTimePrefs}
            />
          </Section>
        )}
      </div>
    </div>
  );
}
