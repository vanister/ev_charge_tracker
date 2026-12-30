import type { LocationRecord } from '../../data/data-types';
import { LOCATION_COLOR_HEX } from '../../constants';
import type { IconName } from '../../types/shared-types';

export const DEFAULT_LOCATION_FORM_DATA = {
  name: '',
  icon: '',
  color: '',
  defaultRate: ''
};

export type LocationFormData = typeof DEFAULT_LOCATION_FORM_DATA;

export function toLocationForm(location: LocationRecord): LocationFormData {
  const form = {
    name: location.name,
    icon: location.icon,
    color: migrateColorToHex(location.color),
    defaultRate: `${location.defaultRate}`
  };

  return form;
}

export function toLocationInput(form: LocationFormData) {
  const input = {
    name: form.name.trim(),
    icon: form.icon as IconName,
    color: migrateColorToHex(form.color),
    defaultRate: +form.defaultRate
  };

  return input;
}

// @deprecated Named colors are no longer used; this map exists only to migrate legacy data on save.
// The retired 'teal' name maps to the current blue, since teal is no longer part of the palette.
const DEPRECATED_NAMED_COLORS: Record<string, string> = {
  teal: LOCATION_COLOR_HEX.blue,
  blue: LOCATION_COLOR_HEX.blue,
  slate: LOCATION_COLOR_HEX.slate,
  purple: LOCATION_COLOR_HEX.purple,
  orange: LOCATION_COLOR_HEX.orange
};

export function migrateColorToHex(color: string): string {
  return DEPRECATED_NAMED_COLORS[color] ?? color;
}
