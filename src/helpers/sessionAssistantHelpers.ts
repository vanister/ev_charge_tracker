import type { ContextSession, SessionContext, ShortId } from '../../shared/assistant-types';
import {
  LOCAL_DATE_TIME_PATTERN,
  MAX_CONTEXT_SESSIONS,
  MAX_NAME_CHARS,
  MAX_NOTES_CHARS,
  MAX_REFS,
  SHORT_ID_LENGTH,
  type ProposeSessionArgs
} from '../../shared/assistant-tools';
import type { ChargingSessionRecord, LocationRecord, VehicleRecord } from '../data/data-types';
import type { CreateSessionInput } from '../pages/sessions/session-types';
import type {
  ApprovalRow,
  AssistantData,
  AssistantMessage,
  ResolvedSession,
  SessionField
} from '../types/assistant-types';
import { formatDateTime, timestampToDatetimeLocal } from '../utilities/dateUtils';
import { formatEnergy, formatRate } from '../utilities/formatUtils';
import { createMessage } from './assistantHelpers';
import { getVehicleDisplayName } from './sessionHelpers';

// Fields the assistant filled in on its own rather than taking from the user
type Defaulted = Partial<Record<SessionField, boolean>>;

const APPROVAL_PROMPT = 'Here is what I have. Review it, then approve.';
const ENERGY_QUESTION = 'How many kWh did you add?';
const DATE_QUESTION = 'I could not read that date. When was it?';
const SESSION_QUESTION = 'Which session? I can only change sessions shown in your list.';

export function toShortId(id: string): ShortId {
  return id.slice(0, SHORT_ID_LENGTH);
}

export function buildSessionContext(
  data: AssistantData,
  now: number,
  timeZone: string
): SessionContext {
  return {
    now: timestampToDatetimeLocal(now),
    timeZone,
    vehicles: data.vehicles.slice(0, MAX_REFS).map((vehicle) => ({
      id: toShortId(vehicle.id),
      name: clampText(getVehicleDisplayName(vehicle), MAX_NAME_CHARS)
    })),
    locations: data.locations.slice(0, MAX_REFS).map((location) => ({
      id: toShortId(location.id),
      name: clampText(location.name, MAX_NAME_CHARS)
    })),
    sessions: data.sessions.slice(0, MAX_CONTEXT_SESSIONS).map(toContextSession)
  };
}

export function resolveProposal(
  args: ProposeSessionArgs,
  data: AssistantData,
  now: number
): AssistantMessage {
  return args.action === 'update' ? resolveUpdate(args, data) : resolveCreate(args, data, now);
}

export function toSessionInput(session: ResolvedSession): CreateSessionInput {
  return {
    vehicleId: session.vehicleId,
    locationId: session.locationId,
    energyKwh: session.energyKwh,
    ratePerKwh: session.ratePerKwh,
    chargedAt: session.chargedAt,
    notes: session.notes
  };
}

function resolveCreate(
  args: ProposeSessionArgs,
  data: AssistantData,
  now: number
): AssistantMessage {
  if (!args.energyKwh) {
    return ask(ENERGY_QUESTION);
  }

  const vehicle = args.vehicleId
    ? findByShortId(data.vehicles, args.vehicleId)
    : preferOrOnly(data.vehicles, data.preferences.lastVehicleId);

  if (!vehicle) {
    return askWhich('vehicle', data.vehicles.map(getVehicleDisplayName));
  }

  const location = args.locationId
    ? findByShortId(data.locations, args.locationId)
    : preferOrOnly(data.locations, data.preferences.lastLocationId);

  if (!location) {
    return askWhich(
      'location',
      data.locations.map((candidate) => candidate.name)
    );
  }

  const chargedAt = args.chargedAt ? parseLocalDateTime(args.chargedAt) : now;

  // == null because a timestamp of 0 is a valid date
  if (chargedAt == null) {
    return ask(DATE_QUESTION);
  }

  const session: ResolvedSession = {
    vehicleId: vehicle.id,
    locationId: location.id,
    energyKwh: args.energyKwh,
    ratePerKwh: args.ratePerKwh ?? location.defaultRate,
    chargedAt,
    notes: args.notes
  };

  const defaulted: Defaulted = {
    vehicleId: !args.vehicleId,
    locationId: !args.locationId,
    // == null because a rate of 0 (free charging) is a real value
    ratePerKwh: args.ratePerKwh == null,
    chargedAt: !args.chargedAt
  };

  return toCardMessage('create', session, defaulted, data);
}

// Only the fields the model gave change; everything else keeps the stored value
function resolveUpdate(args: ProposeSessionArgs, data: AssistantData): AssistantMessage {
  const existing = args.sessionId ? findByShortId(data.sessions, args.sessionId) : undefined;

  if (!existing) {
    return ask(SESSION_QUESTION);
  }

  const vehicleId = args.vehicleId
    ? findByShortId(data.vehicles, args.vehicleId)?.id
    : existing.vehicleId;

  if (!vehicleId) {
    return askWhich('vehicle', data.vehicles.map(getVehicleDisplayName));
  }

  const locationId = args.locationId
    ? findByShortId(data.locations, args.locationId)?.id
    : existing.locationId;

  if (!locationId) {
    return askWhich(
      'location',
      data.locations.map((candidate) => candidate.name)
    );
  }

  const chargedAt = args.chargedAt ? parseLocalDateTime(args.chargedAt) : existing.chargedAt;

  // == null because a timestamp of 0 is a valid date
  if (chargedAt == null) {
    return ask(DATE_QUESTION);
  }

  const session: ResolvedSession = {
    sessionId: existing.id,
    vehicleId,
    locationId,
    energyKwh: args.energyKwh ?? existing.energyKwh,
    ratePerKwh: args.ratePerKwh ?? existing.ratePerKwh,
    chargedAt,
    notes: args.notes ?? existing.notes
  };

  return toCardMessage('update', session, {}, data);
}

function toCardMessage(
  action: 'create' | 'update',
  session: ResolvedSession,
  defaulted: Defaulted,
  data: AssistantData
): AssistantMessage {
  const vehicle = data.vehicles.find((candidate) => candidate.id === session.vehicleId);
  const location = data.locations.find((candidate) => candidate.id === session.locationId);
  const rows: ApprovalRow[] = [
    {
      label: 'Vehicle',
      value: vehicle ? getVehicleDisplayName(vehicle) : 'Unknown vehicle',
      isDefaulted: !!defaulted.vehicleId
    },
    {
      label: 'Location',
      value: location?.name ?? 'Unknown location',
      isDefaulted: !!defaulted.locationId
    },
    { label: 'Energy', value: formatEnergy(session.energyKwh, 2), isDefaulted: false },
    {
      label: 'Rate',
      value: formatRate(session.ratePerKwh, 3),
      isDefaulted: !!defaulted.ratePerKwh
    },
    {
      label: 'When',
      value: formatDateTime(session.chargedAt, data.dateTimePrefs),
      isDefaulted: !!defaulted.chargedAt
    },
    { label: 'Notes', value: session.notes ?? '', isDefaulted: false }
  ];

  return createMessage('assistant', APPROVAL_PROMPT, {
    card: { action, session, rows: rows.filter((row) => !!row.value) },
    cardState: 'pending'
  });
}

function toContextSession(session: ChargingSessionRecord): ContextSession {
  return {
    id: toShortId(session.id),
    vehicleId: toShortId(session.vehicleId),
    locationId: toShortId(session.locationId),
    energyKwh: session.energyKwh,
    ratePerKwh: session.ratePerKwh,
    chargedAt: timestampToDatetimeLocal(session.chargedAt),
    notes: session.notes ? clampText(session.notes, MAX_NOTES_CHARS) : undefined
  };
}

// Short ids can collide in theory; the first match wins until that is a real problem
function findByShortId<T extends { id: string }>(records: T[], shortId: string): T | undefined {
  const prefix = shortId.trim().toLowerCase();

  return records.find((record) => record.id.toLowerCase().startsWith(prefix));
}

function preferOrOnly<T extends VehicleRecord | LocationRecord>(
  records: T[],
  preferredId?: string
): T | undefined {
  return (
    records.find((record) => record.id === preferredId) ??
    (records.length === 1 ? records[0] : undefined)
  );
}

function askWhich(label: string, names: string[]): AssistantMessage {
  return names.length > 0
    ? ask(`Which ${label}: ${names.join(', ')}?`)
    : ask(`Add a ${label} in Settings first.`);
}

function ask(text: string): AssistantMessage {
  return createMessage('assistant', text);
}

function parseLocalDateTime(text: string): number | undefined {
  if (!LOCAL_DATE_TIME_PATTERN.test(text)) {
    return undefined;
  }

  const timestamp = new Date(text).getTime();

  // A date that does not exist, such as Feb 30, rolls over and no longer matches the input
  return timestampToDatetimeLocal(timestamp) === text ? timestamp : undefined;
}

// The Worker rejects oversize fields, and stored names and notes have no length cap
function clampText(text: string, max: number): string {
  return text.slice(0, max);
}
