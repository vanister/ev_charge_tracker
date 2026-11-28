import type { Handle, Ref, SessionContext } from '../../../shared/assistant-contracts';
import {
  MAX_NAME_CHARS,
  MAX_NOTES_CHARS,
  MAX_REFS,
  type SessionSummary
} from '../../../shared/assistant-tools';
import type { ChargingSessionRecord, LocationRecord, VehicleRecord } from '../../data/data-types';
import { getVehicleDisplayName } from '../../helpers/sessionHelpers';
import { timestampToDatetimeLocal } from '../../utilities/dateUtils';
import type { HandleKind, HandleMap, NamedEntity, SessionContextInput } from './session-types';

const HANDLE_PREFIXES: Record<HandleKind, string> = { vehicle: 'v', location: 'l', session: 's' };
const UNKNOWN_VEHICLE = 'Unknown vehicle';
const UNKNOWN_LOCATION = 'Unknown location';

export function issueHandle(
  handles: HandleMap,
  kind: HandleKind,
  id: string
): { handle: Handle; handles: HandleMap } {
  const existing = [...handles].find(([, target]) => target.kind === kind && target.id === id);

  if (existing) {
    return { handle: existing[0], handles };
  }

  // Handles are never removed, so the count is always the last number issued
  const issuedCount = [...handles.values()].filter((target) => target.kind === kind).length;
  const handle = `${HANDLE_PREFIXES[kind]}${issuedCount + 1}`;

  return { handle, handles: new Map(handles).set(handle, { kind, id }) };
}

export function buildSessionContext(
  input: SessionContextInput,
  now: number,
  timeZone: string
): { context: SessionContext; handles: HandleMap } {
  // Only the first MAX_REFS are offered, since the Worker rejects longer lists
  const vehicles = toVehicleEntities(input.vehicles).slice(0, MAX_REFS);
  const locations = toLocationEntities(input.locations).slice(0, MAX_REFS);
  const vehicleRefs = issueRefs(input.handles, 'vehicle', vehicles);
  const locationRefs = issueRefs(vehicleRefs.handles, 'location', locations);
  const editing = input.editing
    ? issueHandle(locationRefs.handles, 'session', input.editing.id)
    : undefined;

  const context: SessionContext = {
    now: timestampToDatetimeLocal(now),
    timeZone,
    // The list adds new sessions, so the model sees it as add mode
    mode: input.mode === 'edit' ? 'edit' : 'add',
    vehicles: vehicleRefs.refs,
    locations: locationRefs.refs,
    editing:
      input.editing && editing
        ? toSessionSummary(input.editing, editing.handle, vehicles, locations)
        : undefined
  };

  return { context, handles: editing?.handles ?? locationRefs.handles };
}

export function toVehicleEntities(vehicles: VehicleRecord[]): NamedEntity[] {
  return vehicles.map((vehicle) => ({ id: vehicle.id, name: getVehicleDisplayName(vehicle) }));
}

export function toLocationEntities(locations: LocationRecord[]): NamedEntity[] {
  return locations.map((location) => ({ id: location.id, name: location.name }));
}

export function findName(entities: NamedEntity[], id: string, fallback: string): string {
  return entities.find((entity) => entity.id === id)?.name ?? fallback;
}

function issueRefs(handles: HandleMap, kind: HandleKind, entities: NamedEntity[]) {
  return entities.reduce(
    (acc, entity) => {
      const issued = issueHandle(acc.handles, kind, entity.id);

      return {
        handles: issued.handles,
        refs: [...acc.refs, { handle: issued.handle, name: clampText(entity.name, MAX_NAME_CHARS) }]
      };
    },
    { handles, refs: [] as Ref[] }
  );
}

function toSessionSummary(
  session: ChargingSessionRecord,
  handle: Handle,
  vehicles: NamedEntity[],
  locations: NamedEntity[]
): SessionSummary {
  return {
    handle,
    vehicle: clampText(findName(vehicles, session.vehicleId, UNKNOWN_VEHICLE), MAX_NAME_CHARS),
    location: clampText(findName(locations, session.locationId, UNKNOWN_LOCATION), MAX_NAME_CHARS),
    energyKwh: session.energyKwh,
    ratePerKwh: session.ratePerKwh,
    chargedAt: timestampToDatetimeLocal(session.chargedAt),
    notes: session.notes ? clampText(session.notes, MAX_NOTES_CHARS) : undefined
  };
}

// The Worker rejects oversize fields, and stored names and notes have no length cap
function clampText(text: string, max: number): string {
  return text.slice(0, max);
}
