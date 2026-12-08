import { liveQuery, type Observable } from 'dexie';
import { generateId } from '../utilities/dataUtils';
import {
  DEFAULT_LOCATIONS,
  DEFAULT_SETTINGS,
  DEFAULT_SYSTEM_CONFIG,
  SETTINGS_KEY,
  SYSTEM_CONFIG_KEY
} from './constants';
import type {
  ActiveState,
  ChargingSessionRecord,
  EvChargTrackerDb,
  LocationRecord,
  VehiclesAndLocations,
  SettingsRecord,
  SystemConfigRecord
} from './data-types';

/******************************************************************************************
  Simple repository functions to abstract away direct db access from the rest of the app 
  These functions live outside of the standard hooks since they might be used outside of 
  the DatabaseProvider
 ******************************************************************************************/

export async function seedDefaultLocations(db: EvChargTrackerDb): Promise<void> {
  const existingCount = await db.locations.count();

  if (existingCount > 0) {
    return;
  }

  const now = Date.now();
  const locations: LocationRecord[] = DEFAULT_LOCATIONS.map(
    ({ name, color, icon, defaultRate, order }) => ({
      id: generateId(),
      name,
      icon,
      color,
      defaultRate,
      createdAt: now,
      isActive: 1 as ActiveState,
      order
    })
  ).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  await db.locations.bulkPut(locations);
}

export async function loadSystemConfig(db: EvChargTrackerDb): Promise<SystemConfigRecord> {
  const existing = await db.systemConfig.get(SYSTEM_CONFIG_KEY);

  if (existing) {
    return existing;
  }

  const defaultConfig = { ...DEFAULT_SYSTEM_CONFIG };
  await db.systemConfig.add(defaultConfig);

  return defaultConfig;
}

export async function loadSettings(db: EvChargTrackerDb): Promise<SettingsRecord> {
  const existingSettings = await db.settings.get(SETTINGS_KEY);

  if (existingSettings) {
    return existingSettings;
  }

  const defaultSettings = { ...DEFAULT_SETTINGS };
  await db.settings.add(defaultSettings);

  return defaultSettings;
}

// Emits on subscribe and again whenever either table changes
export function observeVehiclesAndLocations(
  db: EvChargTrackerDb
): Observable<VehiclesAndLocations> {
  return liveQuery(async () => {
    const [vehicles, locations] = await Promise.all([
      db.vehicles.orderBy('createdAt').toArray(),
      db.locations.toCollection().sortBy('order')
    ]);

    return { vehicles, locations };
  });
}

// Emits on subscribe and again whenever the sessions table changes
export function observeSessions(db: EvChargTrackerDb): Observable<ChargingSessionRecord[]> {
  return liveQuery(() => db.sessions.orderBy('chargedAt').reverse().toArray());
}
