import type { ChargingSessionRecord, VehicleRecord, LocationRecord } from '../data/data-types';
import type { IconName, SessionFilter } from '../types/shared-types';
import { getDateGroupKey, getDateRangeForTimeFilter } from '../utilities/dateUtils';

export type SessionWithMetadata = {
  session: ChargingSessionRecord;
  vehicleName: string;
  locationName: string;
  locationIcon: IconName;
  locationColor: string;
};

export type SessionsByDate = [string, SessionWithMetadata[]][];

export function filterSessions(
  sessions: ChargingSessionRecord[],
  filter: SessionFilter,
  now: number
): ChargingSessionRecord[] {
  const dateRange = getDateRangeForTimeFilter(filter.range, now);

  const filtered = sessions.filter(
    (s) =>
      (!filter.vehicleId || s.vehicleId === filter.vehicleId) &&
      (!filter.locationId || s.locationId === filter.locationId) &&
      (!dateRange || (s.chargedAt >= dateRange.start && s.chargedAt <= dateRange.end))
  );

  return filtered;
}

export function createVehicleMap(vehicles: VehicleRecord[]): Map<string, VehicleRecord> {
  const vehicleMap = new Map<string, VehicleRecord>(vehicles.map((v) => [v.id, v]));

  return vehicleMap;
}

export function createLocationMap(locations: LocationRecord[]): Map<string, LocationRecord> {
  const locationMap = new Map<string, LocationRecord>(locations.map((l) => [l.id, l]));

  return locationMap;
}

export function getVehicleDisplayName(vehicle: VehicleRecord): string {
  return vehicle.name || `${vehicle.make} ${vehicle.model}`;
}

export function groupSessionsByDate(
  sessions: ChargingSessionRecord[],
  vehicleMap: Map<string, VehicleRecord>,
  locationMap: Map<string, LocationRecord>
): SessionsByDate {
  const grouped = new Map<string, SessionWithMetadata[]>();

  for (const session of sessions) {
    const vehicle = vehicleMap.get(session.vehicleId);
    const location = locationMap.get(session.locationId);

    if (!vehicle || !location) {
      continue;
    }

    const dateKey = getDateGroupKey(session.chargedAt);
    const sessionWithMetadata: SessionWithMetadata = {
      session,
      vehicleName: getVehicleDisplayName(vehicle),
      locationName: location.name,
      locationIcon: location.icon,
      locationColor: location.color
    };

    const existing = grouped.get(dateKey);
    if (existing) {
      existing.push(sessionWithMetadata);
    } else {
      grouped.set(dateKey, [sessionWithMetadata]);
    }
  }

  const sessionsByDate = Array.from(grouped.entries()).sort(([dateA], [dateB]) =>
    dateB.localeCompare(dateA)
  );

  return sessionsByDate;
}
