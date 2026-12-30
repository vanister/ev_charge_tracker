import type { SettingsRecord } from '../data/data-types';
import type { UserPreferences } from './preference-types';

export type ThemeMode = 'light' | 'dark' | 'system';

export type DateRange = {
  start: number;
  end: number;
};

export const ALL_ICONS = [
  'home',
  'building',
  'map-pin',
  'zap',
  'car',
  'menu',
  'x',
  'plus',
  'chevron-left',
  'settings',
  'sun',
  'moon',
  'monitor',
  'edit',
  'trash-2',
  'calendar',
  'filter',
  'chevron-down',
  'dollar-sign',
  'trending-up',
  'activity',
  'check-circle',
  'x-circle',
  'alert-triangle',
  'info',
  'bell',
  'wrench',
  'sparkles',
  'send',
  'maximize-2',
  'minimize-2'
] as const;

export type IconName = (typeof ALL_ICONS)[number];

export type LocationColorOption = { value: string; label: string; bgClass: string };

export type TimeFilterValue = '7d' | '14d' | '31d' | '3m' | '6m' | '12m' | 'all';
export type TimeFilterOption = { label: string; value: TimeFilterValue };
export type SessionFilter = { vehicleId?: string; locationId?: string; range: TimeFilterValue };

export type FilterKey = 'vehicleId' | 'locationId' | 'range';
export type FilterParams = { vehicleId?: string; locationId?: string; range?: TimeFilterValue };
export type PageFilterConfig = {
  keys: FilterKey[];
  defaultRange?: TimeFilterValue;
  prefKeys: Partial<Record<FilterKey, keyof UserPreferences>>;
};

export type DateFormatValue = NonNullable<SettingsRecord['dateFormat']>;
export type TimeFormatValue = NonNullable<SettingsRecord['timeFormat']>;

export type DateTimeFormatPrefs = {
  dateFormat?: DateFormatValue;
  timeFormat?: TimeFormatValue;
};
