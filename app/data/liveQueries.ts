import { liveQuery, type Observable } from 'dexie';
import type { ChargingSessionRecord, EvChargTrackerDb, VehiclesAndLocations } from './data-types';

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
