import { describe, expect, it } from 'vitest';
import {
  DASHBOARD_FILTER_CONFIG,
  DEFAULT_PREFERENCES,
  MAINTENANCE_FILTER_CONFIG
} from '../../app/constants';
import {
  resolvePageFilter,
  toFilterSearch,
  toPreferenceUpdate
} from '../../app/helpers/filterParamHelpers';
import type { UserPreferences } from '../../app/types/preference-types';

const VALID = { vehicleIds: ['v1', 'v2'], locationIds: ['l1'] };

const makePrefs = (overrides: Partial<UserPreferences> = {}): UserPreferences => ({
  ...DEFAULT_PREFERENCES,
  ...overrides
});

describe('resolvePageFilter', () => {
  it('uses the URL over saved preferences', () => {
    const prefs = makePrefs({ dashboardFilterVehicleId: 'v1', dashboardFilterTimeRange: '6m' });
    const search = new URLSearchParams('vehicleId=v2&range=7d');

    expect(resolvePageFilter(search, prefs, DASHBOARD_FILTER_CONFIG, VALID)).toEqual({
      filter: { vehicleId: 'v2', locationId: undefined, range: '7d' },
      shouldSeedUrl: false
    });
  });

  it('treats a missing range in a filtered URL as all', () => {
    const prefs = makePrefs({ dashboardFilterTimeRange: '6m' });
    const search = new URLSearchParams('vehicleId=v1');

    expect(resolvePageFilter(search, prefs, DASHBOARD_FILTER_CONFIG, VALID).filter.range).toBe(
      'all'
    );
  });

  it('seeds an empty URL from saved preferences', () => {
    const prefs = makePrefs({
      dashboardFilterLocationId: 'l1',
      dashboardFilterTimeRange: '3m'
    });

    expect(resolvePageFilter(new URLSearchParams(), prefs, DASHBOARD_FILTER_CONFIG, VALID)).toEqual(
      {
        filter: { vehicleId: undefined, locationId: 'l1', range: '3m' },
        shouldSeedUrl: true
      }
    );
  });

  it('falls back to the default range when preferences have none', () => {
    const prefs = makePrefs({ dashboardFilterTimeRange: undefined });
    const result = resolvePageFilter(new URLSearchParams(), prefs, DASHBOARD_FILTER_CONFIG, VALID);

    expect(result.filter.range).toBe('31d');
  });

  it('does not seed a page with nothing saved and no range', () => {
    expect(
      resolvePageFilter(new URLSearchParams(), makePrefs(), MAINTENANCE_FILTER_CONFIG, VALID)
    ).toEqual({
      filter: { vehicleId: undefined, locationId: undefined, range: undefined },
      shouldSeedUrl: false
    });
  });

  it('drops inactive ids and bad ranges', () => {
    const search = new URLSearchParams('vehicleId=gone&locationId=gone&range=2y');

    expect(resolvePageFilter(search, makePrefs(), DASHBOARD_FILTER_CONFIG, VALID).filter).toEqual({
      vehicleId: undefined,
      locationId: undefined,
      range: 'all'
    });
  });

  it('ignores keys the page does not support', () => {
    const search = new URLSearchParams('vehicleId=v1&locationId=l1&range=7d');
    const { filter } = resolvePageFilter(search, makePrefs(), MAINTENANCE_FILTER_CONFIG, VALID);

    expect(filter).toEqual({ vehicleId: 'v1', locationId: undefined, range: undefined });
  });

  it('does not seed again once the seeded URL is read back', () => {
    const prefs = makePrefs({ dashboardFilterVehicleId: 'v1' });
    const seeded = resolvePageFilter(new URLSearchParams(), prefs, DASHBOARD_FILTER_CONFIG, VALID);
    const search = toFilterSearch(seeded.filter, DASHBOARD_FILTER_CONFIG.keys);
    const again = resolvePageFilter(search, prefs, DASHBOARD_FILTER_CONFIG, VALID);

    expect(again.shouldSeedUrl).toBe(false);
    expect(again.filter).toEqual(seeded.filter);
  });
});

describe('toFilterSearch', () => {
  it('writes only set values in a fixed order', () => {
    const search = toFilterSearch(
      { range: '3m', locationId: 'l1', vehicleId: undefined },
      DASHBOARD_FILTER_CONFIG.keys
    );

    expect(search.toString()).toBe('locationId=l1&range=3m');
  });

  it('writes only the keys the page supports', () => {
    const search = toFilterSearch({ vehicleId: 'v1', range: '3m' }, MAINTENANCE_FILTER_CONFIG.keys);

    expect(search.toString()).toBe('vehicleId=v1');
  });
});

describe('toPreferenceUpdate', () => {
  it('maps the filter to the page preference keys and clears unset ones', () => {
    expect(toPreferenceUpdate({ vehicleId: 'v1', range: '7d' }, DASHBOARD_FILTER_CONFIG)).toEqual({
      dashboardFilterVehicleId: 'v1',
      dashboardFilterLocationId: undefined,
      dashboardFilterTimeRange: '7d'
    });
  });
});
