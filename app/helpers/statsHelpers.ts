import type {
  ChargingSessionRecord,
  VehicleRecord,
  LocationRecord,
  SettingsRecord
} from '../data/data-types';
import { getVehicleDisplayName } from './sessionHelpers';
import type { SessionWithMetadata } from './sessionHelpers';
import type { SessionStats, LocationStat } from '../pages/dashboard/dashboard-types';
import { LOCATION_COLOR_HEX, RECENT_SESSIONS_LIMIT } from '../constants';
import { getMiPerKwh } from './gasComparisonHelpers';

type MilesContribution = { miles: number; estimated: boolean };

export function computeStats(
  sessions: ChargingSessionRecord[],
  locationMap: Map<string, LocationRecord>,
  allSessions: ChargingSessionRecord[],
  vehicleMap: Map<string, VehicleRecord>,
  settings: SettingsRecord | null
): SessionStats {
  const totalKwh = sessions.reduce((sum, s) => sum + s.energyKwh, 0);
  const totalCostCents = sessions.reduce((sum, s) => sum + s.costCents, 0);
  // Avoid divide-by-zero when no sessions have energy recorded
  const avgRatePerKwh = totalKwh > 0 ? totalCostCents / 100 / totalKwh : 0;
  const byLocation = aggregateByLocation(sessions, locationMap);
  const { totalMiles, milesIncludeEstimates } = computeMilesTotals(
    sessions,
    allSessions,
    vehicleMap,
    settings
  );
  const avgMiPerKwh = totalKwh > 0 ? totalMiles / totalKwh : 0;

  const stats: SessionStats = {
    totalKwh,
    totalCostCents,
    avgRatePerKwh,
    avgMiPerKwh,
    sessionCount: sessions.length,
    totalMiles,
    milesIncludeEstimates,
    byLocation
  };

  return stats;
}

function aggregateByLocation(
  sessions: readonly ChargingSessionRecord[],
  locationMap: ReadonlyMap<string, LocationRecord>
): LocationStat[] {
  const grouped = sessions.reduce<Map<string, LocationStat>>((acc, session) => {
    const existing = acc.get(session.locationId);

    if (existing) {
      acc.set(session.locationId, {
        ...existing,
        totalKwh: existing.totalKwh + session.energyKwh,
        totalCostCents: existing.totalCostCents + session.costCents,
        sessionCount: existing.sessionCount + 1
      });
      return acc;
    }

    const location = locationMap.get(session.locationId);
    acc.set(session.locationId, {
      locationId: session.locationId,
      name: location?.name ?? 'Unknown',
      // 'Other' fallback color
      color: location?.color ?? LOCATION_COLOR_HEX.purple,
      totalKwh: session.energyKwh,
      totalCostCents: session.costCents,
      sessionCount: 1
    });
    return acc;
  }, new Map());

  const byLocation = Array.from(grouped.values());

  return byLocation;
}

function computeMilesTotals(
  filtered: readonly ChargingSessionRecord[],
  allSessions: readonly ChargingSessionRecord[],
  vehicleMap: ReadonlyMap<string, VehicleRecord>,
  settings: SettingsRecord | null
): { totalMiles: number; milesIncludeEstimates: boolean } {
  const priorOdometerById = buildPriorOdometerMap(allSessions);
  const absorbedIds = buildAbsorbedSessionIds(filtered, priorOdometerById);
  const defaultMiPerKwh = settings?.defaultMiPerKwh;

  const measured = filtered.map((session) =>
    attributeMiles(session, priorOdometerById, absorbedIds, vehicleMap, defaultMiPerKwh)
  );
  const backwardsVehicleIds = findBackwardsVehicleIds(filtered, measured);
  // An odometer that ends lower than it started is a typo, so that vehicle's readings can't be
  // trusted and its miles come from energy instead. Summing per vehicle lets a typo in the middle
  // of the range cancel out, since only the readings at its edges decide the total.
  const contributions = filtered.map((session, i) =>
    backwardsVehicleIds.has(session.vehicleId) && !measured[i].estimated
      ? estimateMiles(session, vehicleMap, defaultMiPerKwh)
      : measured[i]
  );

  const milesTotals: { totalMiles: number; milesIncludeEstimates: boolean } = {
    totalMiles: contributions.reduce((sum, c) => sum + c.miles, 0),
    milesIncludeEstimates: contributions.some((c) => c.estimated)
  };

  return milesTotals;
}

function attributeMiles(
  session: ChargingSessionRecord,
  priorOdometerById: ReadonlyMap<string, number>,
  absorbedIds: ReadonlySet<string>,
  vehicleMap: ReadonlyMap<string, VehicleRecord>,
  defaultMiPerKwh: number | undefined
): MilesContribution {
  // A no-odo session sitting between two odometer readings is already covered
  // by the next reading's delta, so it must contribute zero.
  if (absorbedIds.has(session.id)) {
    return { miles: 0, estimated: false };
  }

  const priorOdometer = priorOdometerById.get(session.id);

  // Use `!= null` so both null and undefined narrow out, while still accepting
  // 0 — odometer === 0 is a valid reading per the schema's min(0) constraint.
  if (session.odometer != null && priorOdometer != null) {
    return { miles: session.odometer - priorOdometer, estimated: false };
  }

  const contribution = estimateMiles(session, vehicleMap, defaultMiPerKwh);

  return contribution;
}

function estimateMiles(
  session: ChargingSessionRecord,
  vehicleMap: ReadonlyMap<string, VehicleRecord>,
  defaultMiPerKwh: number | undefined
): MilesContribution {
  const vehicle = vehicleMap.get(session.vehicleId) ?? null;
  const contribution: MilesContribution = {
    miles: session.energyKwh * getMiPerKwh(vehicle, defaultMiPerKwh),
    estimated: true
  };

  return contribution;
}

function findBackwardsVehicleIds(
  sessions: readonly ChargingSessionRecord[],
  contributions: readonly MilesContribution[]
): ReadonlySet<string> {
  const odometerMilesByVehicle = sessions.reduce<Map<string, number>>((acc, session, i) => {
    const { miles, estimated } = contributions[i];

    if (estimated) {
      return acc;
    }

    acc.set(session.vehicleId, (acc.get(session.vehicleId) ?? 0) + miles);
    return acc;
  }, new Map());

  const ids = Array.from(odometerMilesByVehicle.entries())
    .filter(([, miles]) => miles < 0)
    .map(([vehicleId]) => vehicleId);
  const backwardsVehicleIds = new Set(ids);

  return backwardsVehicleIds;
}

// Maps each session id to the most recent prior odometer reading for the same vehicle,
// looked up across ALL sessions so a filter window doesn't lose the immediately preceding reading.
function buildPriorOdometerMap(
  allSessions: readonly ChargingSessionRecord[]
): ReadonlyMap<string, number> {
  const entries = Array.from(groupByVehicle(allSessions).values()).flatMap((list) =>
    collectPriorOdometerEntries(sortByChargedAt(list))
  );
  const priorOdometerMap = new Map(entries);

  return priorOdometerMap;
}

function collectPriorOdometerEntries(
  sorted: readonly ChargingSessionRecord[]
): readonly (readonly [string, number])[] {
  type Acc = {
    lastOdometer: number | undefined;
    entries: readonly (readonly [string, number])[];
  };

  const seed: Acc = { lastOdometer: undefined, entries: [] };

  const result = sorted.reduce<Acc>((acc, session) => {
    const { lastOdometer, entries } = acc;
    const nextLastOdometer = session.odometer != null ? session.odometer : lastOdometer;

    if (lastOdometer == null) {
      return { lastOdometer: nextLastOdometer, entries };
    }

    const nextEntries: readonly (readonly [string, number])[] = [
      ...entries,
      [session.id, lastOdometer]
    ];
    const next = { lastOdometer: nextLastOdometer, entries: nextEntries };

    return next;
  }, seed);

  return result.entries;
}

function buildAbsorbedSessionIds(
  filtered: readonly ChargingSessionRecord[],
  priorOdometerById: ReadonlyMap<string, number>
): ReadonlySet<string> {
  const ids = Array.from(groupByVehicle(filtered).values()).flatMap((list) =>
    findAbsorbedIds(sortByChargedAt(list), priorOdometerById)
  );
  const absorbedSessionIds = new Set(ids);

  return absorbedSessionIds;
}

function findAbsorbedIds(
  sorted: readonly ChargingSessionRecord[],
  priorOdometerById: ReadonlyMap<string, number>
): readonly string[] {
  type Acc = { hasFutureOdo: boolean; ids: readonly string[] };

  const seed: Acc = { hasFutureOdo: false, ids: [] };

  const result = sorted.reduceRight<Acc>((acc, session) => {
    const { hasFutureOdo, ids } = acc;
    const sessionHasOdometer = session.odometer != null;
    const isAbsorbed = !sessionHasOdometer && hasFutureOdo && priorOdometerById.has(session.id);
    const nextHasFutureOdo = hasFutureOdo || sessionHasOdometer;
    const nextIds = isAbsorbed ? [session.id, ...ids] : ids;

    const next = { hasFutureOdo: nextHasFutureOdo, ids: nextIds };

    return next;
  }, seed);

  return result.ids;
}

function groupByVehicle(
  sessions: readonly ChargingSessionRecord[]
): ReadonlyMap<string, readonly ChargingSessionRecord[]> {
  const seed = new Map<string, ChargingSessionRecord[]>();

  const grouped = sessions.reduce<Map<string, ChargingSessionRecord[]>>((acc, session) => {
    const existing = acc.get(session.vehicleId) ?? [];
    const next = [...existing, session];
    acc.set(session.vehicleId, next);
    return acc;
  }, seed);

  return grouped;
}

function sortByChargedAt(
  sessions: readonly ChargingSessionRecord[]
): readonly ChargingSessionRecord[] {
  const copy = [...sessions];
  const sorted = copy.sort((a, b) => a.chargedAt - b.chargedAt);
  return sorted;
}

export function buildRecentSessions(
  sessions: ChargingSessionRecord[],
  vehicleMap: Map<string, VehicleRecord>,
  locationMap: Map<string, LocationRecord>,
  limit: number = RECENT_SESSIONS_LIMIT
): SessionWithMetadata[] {
  const recentSessions = sessions
    .filter((s) => vehicleMap.has(s.vehicleId) && locationMap.has(s.locationId))
    .slice(0, limit)
    .map((session) => {
      const vehicle = vehicleMap.get(session.vehicleId)!;
      const location = locationMap.get(session.locationId)!;

      const recentSession = {
        session,
        vehicleName: getVehicleDisplayName(vehicle),
        locationName: location.name,
        locationIcon: location.icon,
        locationColor: location.color
      };

      return recentSession;
    });

  return recentSessions;
}
