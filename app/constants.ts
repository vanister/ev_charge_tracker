import type { IconName, LocationColorOption, PageFilterConfig } from './types/shared-types';
import type { UserPreferences } from './types/preference-types';
import type { ErrorCode, Metric } from '../shared/assistant-tools';
import type { AssistantArea } from '../shared/assistant-types';

// Storage keys
export const THEME_STORAGE_KEY = 'ev-charge-tracker-theme';
export const USER_PREFERENCES_STORAGE_KEY = 'ev-charge-tracker-preferences';

// UI
export const PAGE_TRANSITION_DURATION = 150; // ms
export const TOAST_MAX_COUNT = 4;
export const TOAST_DEFAULT_DURATION = 3500;

// Sessions
export const RECENT_SESSIONS_LIMIT = 10;

export const TIME_FILTER_OPTIONS = [
  { label: 'Last 7 Days', value: '7d' },
  { label: 'Last 14 Days', value: '14d' },
  { label: 'Last 31 Days', value: '31d' },
  { label: 'Last 3 Months', value: '3m' },
  { label: 'Last 6 Months', value: '6m' },
  { label: 'Last 12 Months', value: '12m' },
  { label: 'All', value: 'all' }
] as const;

// Preferences
export const DEFAULT_PREFERENCES: UserPreferences = {
  recentSessionsLimit: RECENT_SESSIONS_LIMIT,
  assistantIsEnabled: true,
  sessionsFilterTimeRange: '31d',
  sessionsFilterIsOpen: false,
  dashboardFilterTimeRange: '31d',
  dashboardFilterIsOpen: false
};

// One filter config per filtered page, kept as module constants so hooks see a stable value
export const DASHBOARD_FILTER_CONFIG: PageFilterConfig = {
  keys: ['vehicleId', 'locationId', 'range'],
  defaultRange: '31d',
  prefKeys: {
    vehicleId: 'dashboardFilterVehicleId',
    locationId: 'dashboardFilterLocationId',
    range: 'dashboardFilterTimeRange'
  }
};

export const SESSIONS_FILTER_CONFIG: PageFilterConfig = {
  keys: ['vehicleId', 'locationId', 'range'],
  defaultRange: '31d',
  prefKeys: {
    vehicleId: 'sessionsFilterVehicleId',
    locationId: 'sessionsFilterLocationId',
    range: 'sessionsFilterTimeRange'
  }
};

export const MAINTENANCE_FILTER_CONFIG: PageFilterConfig = {
  keys: ['vehicleId'],
  prefKeys: { vehicleId: 'maintenanceFilterVehicleId' }
};

// Locations
export const LOCATION_ICON_OPTIONS: IconName[] = ['home', 'building', 'map-pin', 'zap', 'car'];

// Hex values matching the CSS custom properties in index.css
export const LOCATION_COLOR_HEX = {
  blue: '#3b82f6', // blue-500
  slate: '#64748b', // slate-500
  purple: '#c084fc', // purple-400
  orange: '#fb923c' // orange-400
} as const;

export const LOCATION_COLOR_OPTIONS: LocationColorOption[] = [
  { value: LOCATION_COLOR_HEX.blue, label: 'Blue', bgClass: 'bg-blue-500' },
  { value: LOCATION_COLOR_HEX.slate, label: 'Slate', bgClass: 'bg-slate-500' },
  { value: LOCATION_COLOR_HEX.purple, label: 'Purple', bgClass: 'bg-purple-400' },
  { value: LOCATION_COLOR_HEX.orange, label: 'Orange', bgClass: 'bg-orange-400' }
];

// Date & time format
export const DATE_FORMAT_OPTIONS = [
  { label: 'Default', value: 'medium' },
  { label: 'US', value: 'us-short' },
  { label: 'EU', value: 'eu-short' },
  { label: 'ISO', value: 'iso' }
] as const;

export const TIME_FORMAT_OPTIONS = [
  { label: 'Default', value: 'auto' },
  { label: '12h', value: '12h' },
  { label: '24h', value: '24h' },
  { label: '24h:ss', value: '24h-seconds' }
] as const;

// Maintenance
export const DATE_INPUT_FORMAT = 'yyyy-MM-dd';

export const MAINTENANCE_TYPES = [
  'tire_rotation',
  'tire_replacement',
  'brake_service',
  'battery_service',
  'software_update',
  'inspection',
  'cabin_filter',
  'wiper_replacement',
  'coolant_service',
  'other'
] as const;

export type MaintenanceType = (typeof MAINTENANCE_TYPES)[number];

// Gas Comparison
// EPA standard: 1 gallon of gasoline = 33.7 kWh of energy
export const KWH_PER_GALLON = 33.7;
export const DEFAULT_GAS_PRICE_CENTS = 350; // $3.50/gal
export const DEFAULT_COMPARISON_MPG = 40;
export const DEFAULT_MI_PER_KWH = 2.7;
// Default fraction of the gas-equivalent cost below which the "gas would be
// cheaper" indicator stays hidden. Overridable per-user via
// SettingsRecord.gasSavingsThreshold (no UI yet — internal-only for now).
export const DEFAULT_GAS_SAVINGS_THRESHOLD = 0.05;

// Backup
export const BACKUP_REMINDER_INTERVALS = ['1d', '3d', '7d', '14d', '30d'] as const;
export type BackupReminderInterval = (typeof BACKUP_REMINDER_INTERVALS)[number];

const DAY_MS = 86_400_000;
export const BACKUP_REMINDER_INTERVAL_MS: Record<BackupReminderInterval, number> = {
  '1d': DAY_MS,
  '3d': 3 * DAY_MS,
  '7d': 7 * DAY_MS,
  '14d': 14 * DAY_MS,
  '30d': 30 * DAY_MS
};

// OAuth
export const OAUTH_PROVIDERS = {
  google: {
    authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenEndpoint: 'https://oauth2.googleapis.com/token',
    scope: 'https://www.googleapis.com/auth/drive.appdata'
  }
} as const;

// Assistant
// Off while the assistant tools are redesigned; flip to true to bring the Dashboard assistant back
export const DASHBOARD_ASSISTANT_ENABLED = false;

export const ASSISTANT_DEFAULT_ERROR_NOTICE = 'Something went wrong. Try again.';

// Any other error shows the default notice, and a disabled assistant just hides
export const ASSISTANT_ERROR_NOTICES: Partial<Record<ErrorCode, string>> = {
  rate_limited: 'Too many messages. Try again in a minute.',
  quota_exhausted: 'The assistant is resting until the daily reset.'
};

export const ASSISTANT_EMPTY_STATES: Record<AssistantArea, { intro: string; examples: string[] }> =
  {
    sessions: {
      intro: 'I can add a charging session, or change one shown in your sessions list.',
      examples: ['Charged 30 kWh at home last night', 'Make the Nov 14 session 40 kWh']
    },
    dashboard: {
      intro: 'I can answer questions about the charging your dashboard filters show.',
      examples: ['How much did I spend at each location?', "What's my cost per mile?"]
    }
  };

export const ASSISTANT_METRIC_LABELS: Record<Metric, string> = {
  totalCost: 'Total cost',
  totalEnergy: 'Energy',
  sessionCount: 'Sessions',
  avgRate: 'Average rate',
  avgCostPerSession: 'Average cost per session',
  totalMiles: 'Miles',
  efficiency: 'Efficiency',
  costPerMile: 'Cost per mile',
  gasSavings: 'Savings vs gas'
};

// Replayed as the tool result for an answer card, which needs no outcome from the user
export const ASSISTANT_ANSWER_SHOWN_RESULT = 'The app showed the answer to the user.';
export const ASSISTANT_NO_FILTERED_SESSIONS = 'No sessions match your current filters.';
export const ASSISTANT_NOT_ENOUGH_DATA = 'Not enough data';

export const ASSISTANT_THINKING_INTERVAL_MS = 2500;

export const ASSISTANT_THINKING_WORDS = [
  'Thinking',
  'Pondering',
  'Mulling it over',
  'Crunching numbers',
  'Charging up',
  'Considering',
  'Working on it',
  'Figuring it out',
  'Reckoning',
  'Calculating',
  'Deliberating',
  'Sorting it out',
  'Connecting the dots',
  'Checking the meter',
  'Topping up',
  'Plugging in',
  'Weighing it up',
  'Processing',
  'Musing',
  'Tallying',
  'Looking into it',
  'Putting it together',
  'Brewing',
  'Contemplating',
  'Doing the math'
] as const;

// dvh follows the software keyboard when the viewport is set to resize with it; full height stops under the app header
export const ASSISTANT_PANEL_HEIGHT_CLASS = {
  half: 'h-[50dvh]',
  full: 'h-[calc(100dvh-3.5rem)]'
} as const;
