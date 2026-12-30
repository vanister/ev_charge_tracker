import type { ContextSession, SessionContext, ShortId } from '../../shared/assistant-types';
import {
  LOCAL_DATE_TIME_PATTERN,
  MAX_CONTEXT_SESSIONS,
  MAX_NAME_CHARS,
  MAX_NOTES_CHARS,
  MAX_REFS,
  SHORT_ID_LENGTH,
  type ProposeSession
} from '../../shared/assistant-tools';
import type {
  ChargingSessionRecord,
  LocationRecord,
  VehicleRecord,
  CreateSessionInput
} from '../data/data-types';
import type {
  ProposalRow,
  AssistantData,
  AssistantMessage,
  SessionField
} from '../types/assistant-types';
import { formatDateTime, formatWeekday, timestampToDatetimeLocal } from '../utilities/dateUtils';
import { formatEnergy, formatGasPrice, formatOdometer, formatRate } from '../utilities/formatUtils';
import { clampText, createMessage } from './assistantHelpers';
import { getVehicleDisplayName } from './sessionHelpers';

// Fields the assistant filled in on its own rather than taking from the user
type Defaulted = Partial<Record<SessionField, boolean>>;

const APPROVAL_PROMPT = 'Here is what I have. Review it, then approve.';
const ENERGY_QUESTION = 'How many kWh did you add?';
const DATE_QUESTION = 'I could not read that date. When was it?';
const SESSION_QUESTION = 'Which session? I can only change sessions shown in your list.';
const HIDDEN_SESSION_QUESTION = `Which session? I can only change the newest ${MAX_CONTEXT_SESSIONS} sessions in your list, so narrow the filters to find an older one.`;

// The filled-in fields a card's callout names, in card order. Gas price is left out, since it
// always comes from Settings rather than a guess
const CALLOUT_FIELDS: [SessionField, string][] = [
  ['vehicleId', 'vehicle'],
  ['locationId', 'location'],
  ['ratePerKwh', 'rate'],
  ['chargedAt', 'date']
];

export function toShortId(id: string): ShortId {
  const shortId = id.slice(0, SHORT_ID_LENGTH);

  return shortId;
}

export function buildSessionContext(
  data: AssistantData,
  now: number,
  timeZone: string
): SessionContext {
  const defaultVehicle = preferOrOnly(data.vehicles, data.preferences.lastVehicleId);
  const defaultLocation = preferOrOnly(data.locations, data.preferences.lastLocationId);

  const sessionContext: SessionContext = {
    now: timestampToDatetimeLocal(now),
    dayOfWeek: formatWeekday(now),
    timeZone,
    vehicles: data.vehicles.slice(0, MAX_REFS).map((vehicle) => ({
      id: toShortId(vehicle.id),
      name: clampText(getVehicleDisplayName(vehicle), MAX_NAME_CHARS)
    })),
    locations: data.locations.slice(0, MAX_REFS).map((location) => ({
      id: toShortId(location.id),
      name: clampText(location.name, MAX_NAME_CHARS)
    })),
    // The same defaults the resolver fills in, so the model and the card agree
    defaults: {
      vehicleId: defaultVehicle && toShortId(defaultVehicle.id),
      locationId: defaultLocation && toShortId(defaultLocation.id)
    },
    sessions: data.sessions.slice(0, MAX_CONTEXT_SESSIONS).map(toContextSession),
    hasMoreSessions: hasMoreSessions(data)
  };

  return sessionContext;
}

// An add fills gaps from preferences and defaults, an update keeps the stored value for any field
// the model left out
export function resolveProposal(
  proposal: ProposeSession,
  data: AssistantData,
  now: number
): AssistantMessage {
  const args = proposal.session ?? {};
  const isUpdate = proposal.type === 'update';
  // Only the sessions the model was shown can be changed
  const existing =
    isUpdate && args.id
      ? findByShortId(data.sessions.slice(0, MAX_CONTEXT_SESSIONS), args.id)
      : undefined;

  if (isUpdate && !existing) {
    return ask(hasMoreSessions(data) ? HIDDEN_SESSION_QUESTION : SESSION_QUESTION);
  }

  const energyKwh = args.energyKwh ?? existing?.energyKwh;

  // == null because a stored session can hold 0 kWh
  if (energyKwh == null) {
    return ask(ENERGY_QUESTION);
  }

  const vehicleId = args.vehicleId
    ? findByShortId(data.vehicles, args.vehicleId)?.id
    : (existing?.vehicleId ?? preferOrOnly(data.vehicles, data.preferences.lastVehicleId)?.id);

  if (!vehicleId) {
    return askWhich('vehicle', data.vehicles.map(getVehicleDisplayName));
  }

  const locationId = args.locationId
    ? findByShortId(data.locations, args.locationId)?.id
    : (existing?.locationId ?? preferOrOnly(data.locations, data.preferences.lastLocationId)?.id);

  if (!locationId) {
    return askWhich(
      'location',
      data.locations.map((candidate) => candidate.name)
    );
  }

  const chargedAt = args.chargedAt
    ? parseLocalDateTime(args.chargedAt)
    : (existing?.chargedAt ?? now);

  // == null because a timestamp of 0 is a valid date
  if (chargedAt == null) {
    return ask(DATE_QUESTION);
  }

  const location = data.locations.find((candidate) => candidate.id === locationId);
  const session: CreateSessionInput = {
    vehicleId,
    locationId,
    energyKwh,
    // A create always has a listed location, so the 0 only satisfies the type
    ratePerKwh: args.ratePerKwh ?? existing?.ratePerKwh ?? location?.defaultRate ?? 0,
    chargedAt,
    odometer: args.odometer ?? existing?.odometer,
    gasPriceCents: toGasPriceCents(args.gasPricePerGallon, existing, data),
    notes: args.notes ?? existing?.notes
  };

  const defaulted: Defaulted = existing
    ? {}
    : {
        vehicleId: !args.vehicleId,
        locationId: !args.locationId,
        // == null because a rate of 0 (free charging) is a real value
        ratePerKwh: args.ratePerKwh == null,
        chargedAt: !args.chargedAt,
        // == null because a gas price of 0 is a real value
        gasPriceCents: args.gasPricePerGallon == null
      };

  const cardMessage = toCardMessage(existing?.id, session, defaulted, data);

  return cardMessage;
}

export function toContextSession(session: ChargingSessionRecord): ContextSession {
  const contextSession: ContextSession = {
    id: toShortId(session.id),
    vehicleId: toShortId(session.vehicleId),
    locationId: toShortId(session.locationId),
    energyKwh: session.energyKwh,
    ratePerKwh: session.ratePerKwh,
    chargedAt: timestampToDatetimeLocal(session.chargedAt),
    dayOfWeek: formatWeekday(session.chargedAt),
    notes: session.notes ? clampText(session.notes, MAX_NOTES_CHARS) : undefined
  };

  return contextSession;
}

// A truncated id becomes a question instead of picking whichever record starts with it, while a full
// id the model echoes still matches. Short ids can collide in theory; the first match wins until that
// is a real problem
export function findByShortId<T extends { id: string }>(
  records: T[],
  shortId: string
): T | undefined {
  const wanted = shortId.trim().toLowerCase();

  if (wanted.length < SHORT_ID_LENGTH) {
    return undefined;
  }

  const match = records.find((record) => record.id.toLowerCase().startsWith(wanted));

  return match;
}

export function askWhich(label: string, names: string[]): AssistantMessage {
  const question =
    names.length > 0
      ? ask(`Which ${label}: ${names.join(', ')}?`)
      : ask(`Add a ${label} in Settings first.`);

  return question;
}

function toCardMessage(
  sessionId: string | undefined,
  session: CreateSessionInput,
  defaulted: Defaulted,
  data: AssistantData
): AssistantMessage {
  const vehicle = data.vehicles.find((candidate) => candidate.id === session.vehicleId);
  const location = data.locations.find((candidate) => candidate.id === session.locationId);
  const rows: ProposalRow[] = [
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
    { label: 'Energy', value: formatEnergy(session.energyKwh), isDefaulted: false },
    {
      label: 'Rate',
      value: formatRate(session.ratePerKwh, rateDecimals(session.ratePerKwh)),
      isDefaulted: !!defaulted.ratePerKwh
    },
    {
      label: 'When',
      value: formatDateTime(session.chargedAt, data.dateTimePrefs),
      isDefaulted: !!defaulted.chargedAt
    },
    {
      label: 'Odometer',
      // != null because a reading of 0 is valid
      value: session.odometer != null ? formatOdometer(session.odometer) : '',
      isDefaulted: false
    },
    {
      label: 'Gas price',
      // != null because a gas price of 0 is a real value
      value: session.gasPriceCents != null ? formatGasPrice(session.gasPriceCents) : '',
      isDefaulted: !!defaulted.gasPriceCents
    },
    { label: 'Notes', value: session.notes ?? '', isDefaulted: false }
  ];

  const callout = describeDefaults(defaulted);

  const cardMessage = createMessage('assistant', callout ?? APPROVAL_PROMPT, {
    card: {
      type: 'proposal',
      state: 'pending',
      proposal: { sessionId, session, rows: rows.filter((row) => !!row.value), callout }
    }
  });

  return cardMessage;
}

// Built from what the resolver filled in, since the model cannot know it and guesses wrong when
// asked to say it
function describeDefaults(defaulted: Defaulted): string | undefined {
  const names = CALLOUT_FIELDS.filter(([field]) => defaulted[field]).map(([, name]) => name);

  if (!names.length) {
    return undefined;
  }

  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  const pronoun = names.length > 1 ? 'those' : 'it';

  return `I filled in the ${list}, so check ${pronoun} before you approve.`;
}

// A create starts from the default gas price like the form does, while an update keeps what is stored
function toGasPriceCents(
  gasPricePerGallon: number | undefined,
  existing: ChargingSessionRecord | undefined,
  data: AssistantData
): number | undefined {
  // == null because a gas price of 0 is a real value
  if (gasPricePerGallon == null) {
    return existing ? existing.gasPriceCents : data.defaultGasPriceCents;
  }

  const cents = Math.round(gasPricePerGallon * 100);

  return cents;
}

function hasMoreSessions(data: AssistantData): boolean {
  return data.sessions.length > MAX_CONTEXT_SESSIONS;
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

function ask(text: string): AssistantMessage {
  const question = createMessage('assistant', text);

  return question;
}

function parseLocalDateTime(text: string): number | undefined {
  if (!LOCAL_DATE_TIME_PATTERN.test(text)) {
    return undefined;
  }

  const timestamp = new Date(text).getTime();

  // A date that does not exist, such as Feb 30, rolls over and no longer matches the input
  return timestampToDatetimeLocal(timestamp) === text ? timestamp : undefined;
}

// Rates can be entered to a tenth of a cent, so a third decimal shows only when the rate has one
function rateDecimals(rate: number): number {
  return Math.round(rate * 1000) % 10 ? 3 : 2;
}
