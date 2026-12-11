import type { DashboardContext } from '../../shared/assistant-types';
import {
  MAX_NAME_CHARS,
  MAX_REFS,
  type AskStatsArgs,
  type Metric
} from '../../shared/assistant-tools';
import {
  ASSISTANT_METRIC_LABELS,
  ASSISTANT_NO_FILTERED_SESSIONS,
  ASSISTANT_NOT_ENOUGH_DATA,
  TIME_FILTER_OPTIONS
} from '../constants';
import type { LocationRecord, VehicleRecord } from '../data/data-types';
import type { GasComparisonStats, SessionStats } from '../pages/dashboard/dashboard-types';
import type { AnswerRow, AssistantMessage, StatsData } from '../types/assistant-types';
import type { SessionFilter } from '../types/shared-types';
import {
  formatMonthLabelWithYear,
  getMonthKey,
  timestampToDatetimeLocal
} from '../utilities/dateUtils';
import {
  formatCost,
  formatCostPerMile,
  formatEnergy,
  formatMiPerKwh,
  formatOdometer,
  formatRate
} from '../utilities/formatUtils';
import { clampText, createMessage } from './assistantHelpers';
import { computeGasComparison } from './gasComparisonHelpers';
import { createLocationMap, createVehicleMap, getVehicleDisplayName } from './sessionHelpers';
import { computeStats } from './statsHelpers';

type ContextInput = {
  vehicles: VehicleRecord[];
  locations: LocationRecord[];
  filter: SessionFilter;
};

type StatsSession = StatsData['filteredSessions'][number];

type Group = {
  key: string;
  label: string;
  stats: SessionStats;
  gasComparison: GasComparisonStats | null;
};

type MetricReader = {
  // Null when the data cannot support the number, such as savings without settings
  read: (group: Group) => number | null;
  format: (value: number) => string;
};

const GROUP_TITLE_SUFFIXES = {
  location: ' by location',
  vehicle: ' by vehicle',
  month: ' by month'
};

const UNKNOWN_LABEL = 'Unknown';

// Joins metric values in a row and the parts of the scope
const SEPARATOR = ' · ';

const MILES_METRICS = new Set<Metric>(['totalMiles', 'efficiency', 'costPerMile']);

const METRIC_READERS: Record<Metric, MetricReader> = {
  totalCost: { read: ({ stats }) => stats.totalCostCents, format: formatCost },
  totalEnergy: { read: ({ stats }) => stats.totalKwh, format: (value) => formatEnergy(value) },
  sessionCount: { read: ({ stats }) => stats.sessionCount, format: (value) => `${value}` },
  avgRate: {
    read: ({ stats }) => (stats.totalKwh > 0 ? stats.avgRatePerKwh : null),
    format: (value) => formatRate(value)
  },
  avgCostPerSession: {
    read: ({ stats }) => Math.round(stats.totalCostCents / stats.sessionCount),
    format: formatCost
  },
  totalMiles: {
    read: ({ stats }) => (stats.totalMiles > 0 ? Math.round(stats.totalMiles) : null),
    format: formatOdometer
  },
  efficiency: {
    read: ({ stats }) => (stats.avgMiPerKwh > 0 ? stats.avgMiPerKwh : null),
    format: formatMiPerKwh
  },
  // Kept as cents per mile, which formatCostPerMile turns into dollars for one mile
  costPerMile: {
    read: ({ stats }) => (stats.totalMiles > 0 ? stats.totalCostCents / stats.totalMiles : null),
    format: (value) => formatCostPerMile(value, 1)
  },
  gasSavings: {
    read: ({ gasComparison }) => gasComparison?.savingsCents ?? null,
    format: formatCost
  }
};

export function buildDashboardContext(
  data: ContextInput,
  now: number,
  timeZone: string
): DashboardContext {
  const { vehicles, locations, filter } = data;
  const vehicle = vehicles.find((item) => item.id === filter.vehicleId);
  const location = locations.find((item) => item.id === filter.locationId);
  const range = TIME_FILTER_OPTIONS.find((option) => option.value === filter.range)?.label;

  return {
    now: timestampToDatetimeLocal(now),
    timeZone,
    filter: {
      range: range ?? '',
      vehicle: vehicle ? clampText(getVehicleDisplayName(vehicle), MAX_NAME_CHARS) : null,
      location: location ? clampText(location.name, MAX_NAME_CHARS) : null
    },
    vehicles: vehicles
      .slice(0, MAX_REFS)
      .map((item) => clampText(getVehicleDisplayName(item), MAX_NAME_CHARS)),
    locations: locations.slice(0, MAX_REFS).map((item) => clampText(item.name, MAX_NAME_CHARS))
  };
}

export function buildAnswerScope(context: DashboardContext): string {
  const { range, vehicle, location } = context.filter;

  return [range, vehicle ?? 'All vehicles', location ?? 'All locations'].join(SEPARATOR);
}

export function resolveStatsQuestion(args: AskStatsArgs, data: StatsData): AssistantMessage {
  if (!data.filteredSessions.length) {
    return createMessage('assistant', ASSISTANT_NO_FILTERED_SESSIONS);
  }

  const groups = sortGroups(buildGroups(args, data), args);
  const title = buildTitle(args);
  const rows = args.groupBy ? buildGroupRows(groups, args) : buildMetricRows(groups[0], args);

  return createMessage('assistant', title, { answer: { args, title, rows, scope: data.scope } });
}

function buildGroups(args: AskStatsArgs, data: StatsData): Group[] {
  const locationMap = createLocationMap(data.locations);
  const vehicleMap = createVehicleMap(data.vehicles);

  const toGroup = (key: string, label: string, sessions: StatsSession[]): Group => {
    const { settings } = data;
    // Savings use the group's own vehicle, or the filtered vehicle when the groups are not vehicles
    const vehicle = args.groupBy === 'vehicle' ? vehicleMap.get(key) : data.selectedVehicle;

    return {
      key,
      label,
      stats: computeStats(sessions, locationMap, data.allSessions, vehicleMap, settings),
      gasComparison: settings ? computeGasComparison(sessions, vehicle, settings) : null
    };
  };

  if (!args.groupBy) {
    return [toGroup('', '', data.filteredSessions)];
  }

  const keyOf = {
    location: (session: StatsSession) => session.locationId,
    vehicle: (session: StatsSession) => session.vehicleId,
    month: (session: StatsSession) => getMonthKey(session.chargedAt)
  }[args.groupBy];

  const labelOf = {
    location: (key: string) => locationMap.get(key)?.name,
    vehicle: (key: string) => {
      const vehicle = vehicleMap.get(key);

      return vehicle && getVehicleDisplayName(vehicle);
    },
    month: (key: string) => formatMonthLabelWithYear(new Date(`${key}-01T00:00`))
  }[args.groupBy];

  const sessionsByKey = data.filteredSessions.reduce((groups, session) => {
    const key = keyOf(session);

    return groups.set(key, [...(groups.get(key) ?? []), session]);
  }, new Map<string, StatsSession[]>());

  return [...sessionsByKey].map(([key, sessions]) =>
    toGroup(key, labelOf(key) ?? UNKNOWN_LABEL, sessions)
  );
}

function sortGroups(groups: Group[], args: AskStatsArgs): Group[] {
  if (!args.sort) {
    // Months run oldest first by their sortable key; the rest read best alphabetically
    return [...groups].sort((a, b) =>
      args.groupBy === 'month' ? a.key.localeCompare(b.key) : a.label.localeCompare(b.label)
    );
  }

  const { read } = METRIC_READERS[args.metrics[0]];
  const direction = args.sort === 'highest' ? -1 : 1;

  return [...groups].sort((a, b) => {
    const [first, second] = [read(a), read(b)];

    // Groups without a number go last whichever way the rest are ordered
    if (first == null || second == null) {
      return +(first == null) - +(second == null);
    }

    return direction * (first - second);
  });
}

function buildMetricRows(group: Group, args: AskStatsArgs): AnswerRow[] {
  return args.metrics.map((metric) => ({
    label: ASSISTANT_METRIC_LABELS[metric],
    value: formatMetric(metric, group)
  }));
}

function buildGroupRows(groups: Group[], args: AskStatsArgs): AnswerRow[] {
  return groups.map((group) => ({
    label: group.label,
    value: args.metrics.map((metric) => formatMetric(metric, group)).join(SEPARATOR)
  }));
}

function buildTitle(args: AskStatsArgs): string {
  const labels = args.metrics.map((metric) => ASSISTANT_METRIC_LABELS[metric]).join(', ');

  return labels + (args.groupBy ? GROUP_TITLE_SUFFIXES[args.groupBy] : '');
}

function formatMetric(metric: Metric, group: Group): string {
  const { read, format } = METRIC_READERS[metric];
  const value = read(group);

  // != null because 0 is a real value, such as zero savings
  if (value == null) {
    return ASSISTANT_NOT_ENOUGH_DATA;
  }

  // Without odometer readings the page estimates miles, so the card says the same
  return MILES_METRICS.has(metric) && group.stats.milesIncludeEstimates
    ? `${format(value)} (est.)`
    : format(value);
}
