import { liveQuery, type Observable } from 'dexie';
import type { ChargingSessionRecord, EvChargTrackerDb, VehiclesAndLocations } from './data-types';

// Emits on subscribe and again whenever either table changes
export function observeVehiclesAndLocations(
  db: EvChargTrackerDb
): Observable<VehiclesAndLocations> {
  const observable = liveQuery(async () => {
    const [vehicles, locations] = await Promise.all([
      db.vehicles.orderBy('createdAt').toArray(),
      db.locations.toCollection().sortBy('order')
    ]);

    const referenceData = { vehicles, locations };

    return referenceData;
  });

  return observable;
}

// Emits on subscribe and again whenever the sessions table changes
export function observeSessions(db: EvChargTrackerDb): Observable<ChargingSessionRecord[]> {
  const observable = liveQuery(() => db.sessions.orderBy('chargedAt').reverse().toArray());

  return observable;
}
