import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { usePageConfig } from '../../hooks/usePageConfig';
import { useUserPreferences } from '../../hooks/useUserPreferences';
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat';
import { usePageFilters } from '../../hooks/usePageFilters';
import { useDashboardData } from './useDashboardData';
import { useDashboardAssistantArea } from './useDashboardAssistantArea';
import { Assistant } from '../../components/assistant/Assistant';
import { EmptyState } from '../../components/EmptyState';
import { Section } from '../../components/Section';
import { FilterPanel } from '../../components/FilterPanel';
import { ChargeStats } from './ChargeStats';
import { ChargeSessionsCharts } from './charts/ChargeSessionsCharts';
import { DashboardRecentSessions } from './DashboardRecentSessions';
import { MaintenanceSummary } from './MaintenanceSummary';
import { DASHBOARD_ASSISTANT_ENABLED, DASHBOARD_FILTER_CONFIG } from '../../constants';
import type { SessionFilter, TimeFilterValue } from '../../types/shared-types';

export function Dashboard() {
  usePageConfig('Dashboard');

  const navigate = useNavigate();
  const { preferences, updatePreferences } = useUserPreferences();
  const { prefs: dateTimePrefs } = useDateTimeFormat();
  const [filtersIsOpen, setFiltersIsOpen] = useState(preferences.dashboardFilterIsOpen ?? true);

  const { filter: urlFilter, setFilter, clearFilters } = usePageFilters(DASHBOARD_FILTER_CONFIG);
  // Stable between renders so the dashboard data only recomputes when the filter changes
  const filter = useMemo<SessionFilter>(
    () => ({
      vehicleId: urlFilter.vehicleId,
      locationId: urlFilter.locationId,
      range: urlFilter.range ?? 'all'
    }),
    [urlFilter.vehicleId, urlFilter.locationId, urlFilter.range]
  );

  const {
    stats,
    recentSessions,
    chartData,
    vehicles,
    locations,
    hasAnySessions,
    gasComparison,
    filteredSessions,
    sessions,
    settings,
    isLoading
  } = useDashboardData(filter);

  const assistantArea = useDashboardAssistantArea({
    filter,
    filteredSessions,
    sessions,
    vehicles,
    locations,
    settings
  });

  const handleTimeRangeChange = (range: TimeFilterValue) => setFilter({ range });

  const handleVehicleChange = (vehicleId: string | undefined) => setFilter({ vehicleId });

  const handleLocationChange = (locationId: string | undefined) => setFilter({ locationId });

  const handleFilterToggle = () => {
    setFiltersIsOpen(!filtersIsOpen);
    updatePreferences({ dashboardFilterIsOpen: !filtersIsOpen });
  };

  if (isLoading) {
    return null;
  }

  if (!hasAnySessions) {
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

  const activeVehicleId = filter.vehicleId ?? preferences.lastVehicleId ?? vehicles[0]?.id;

  return (
    <div className="bg-background px-4 py-6">
      <div className="mx-auto max-w-2xl space-y-8">
        <Section title="Charge Stats" noCard>
          {/* todo - clean the da up by wrapping SessionFilter in a DashboardSessionFilter component */}
          <FilterPanel
            vehicles={vehicles}
            locations={locations}
            filter={filter}
            onVehicleChange={handleVehicleChange}
            onLocationChange={handleLocationChange}
            onTimeRangeChange={handleTimeRangeChange}
            onClearFilters={clearFilters}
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
      {DASHBOARD_ASSISTANT_ENABLED && <Assistant assistantArea={assistantArea} />}
    </div>
  );
}
