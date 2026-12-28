import {
  MAX_CONTEXT_SESSIONS,
  sessionResponseSchema,
  type FindSessions,
  type ProposeSession,
  type SessionResponse
} from '../../shared/assistant-tools';
import type { Lookup, SessionsRequest } from '../../shared/assistant-types';
import { DEFAULT_GAS_PRICE_CENTS, DEFAULT_PREFERENCES } from '../../app/constants';
import { DEFAULT_LOCATIONS } from '../../app/data/constants';
import type {
  ChargingSessionRecord,
  LocationRecord,
  VehicleRecord
} from '../../app/data/data-types';
import {
  buildAssistantRequest,
  createMessage,
  toHistory
} from '../../app/helpers/assistantHelpers';
import {
  buildSessionContext,
  resolveProposal,
  toShortId
} from '../../app/helpers/sessionAssistantHelpers';
import { findSessions, resolveLookup } from '../../app/helpers/sessionLookupHelpers';
import type { AssistantData, AssistantMessage, CardState } from '../../app/types/assistant-types';
import { EVAL_TIME_ZONE } from '../evalTimeZone';
import { BACKUP_LOCATIONS, BACKUP_NOW, BACKUP_SESSIONS, BACKUP_VEHICLES } from './backupFixture';

// Saturday 2026-11-28 09:30 in Los Angeles; case dates are relative to it
const NOW = Date.parse('2026-11-28T09:30:00-08:00');

const CREATED_AT = Date.parse('2026-01-10T12:00:00-08:00');

// Fixed ids keep the prompt the same on every run. Their first 5 characters, the short ids the
// model sees, are distinct and spell nothing
const VEHICLE_ID = '7c1e9a42-5b3d-4f8e-9a61-0d2c8b4e7f13';
const LOCATION_IDS: Record<string, string> = {
  Home: 'a94f2c17-6e0b-4d3a-8c52-e1b7f9d04a68',
  'DC Fast Charger': '3b8e6d51-9f2a-4c7e-b0d3-5a1c8e6f2b97',
  Other: 'e2d07f9c-4b1a-4e6d-a3f8-7c0b2d5e9a14',
  Work: '58c1b3a6-0d7e-4f29-9b4c-6e3a1f8d2c05'
};

const VEHICLES: VehicleRecord[] = [
  {
    id: VEHICLE_ID,
    name: 'Daily Driver',
    make: 'Tesla',
    model: 'Model 3',
    year: 2023,
    trim: 'Long Range',
    batteryCapacity: 82,
    range: 341,
    notes: 'Bought used in 2025',
    icon: '🚗',
    createdAt: CREATED_AT,
    isActive: 1
  }
];

// Built from the app's defaults, so the suite follows them if they change
const LOCATIONS: LocationRecord[] = DEFAULT_LOCATIONS.map((location) => ({
  ...location,
  id: LOCATION_IDS[location.name],
  createdAt: CREATED_AT,
  isActive: 1
}));

// By name, so reordered defaults cannot point a case at the wrong location
const HOME = findLocation('Home');
const DC_FAST = findLocation('DC Fast Charger');
const OTHER = findLocation('Other');
const WORK = findLocation('Work');

// Newest first, as the sessions list shows them
const SESSIONS: ChargingSessionRecord[] = [
  createSession('f61a8e2d-3c7b-4a19-8e05-b2d4f6a9c381', HOME, 42.5, '2026-11-26T19:15'),
  createSession('0d9c4b73-8a2e-4f61-b5d0-9e7c3a1f6b28', WORK, 18, '2026-11-24T12:40'),
  createSession('b47e1f08-2d6c-4b9a-a7e3-0f5d8c2b4e96', DC_FAST, 35.2, '2026-11-21T08:05'),
  createSession('92a3d6c5-7f0e-4c8b-9d21-4b6e0a3f7c58', HOME, 40, '2026-11-18T20:30'),
  createSession('4e8b0a1f-5c9d-4e3b-8f76-1a2c7d9e0b43', OTHER, 22.4, '2026-11-15T13:10')
];

// Not in the list on screen, so only a lookup finds them
const OLDER_SESSIONS: ChargingSessionRecord[] = [
  createSession('c2a7e5d1-4f83-4b60-9a1e-7d2c8f0b3e65', WORK, 14.5, '2026-09-22T12:15'),
  createSession('1f5d8b3a-9c42-4e17-b6a8-0e4f7a2d9c51', HOME, 31.5, '2026-09-12T21:00'),
  createSession('d9b36c80-2a5e-4d94-8f17-c3a0e6b1d728', WORK, 26, '2026-06-09T12:30'),
  createSession('847ac1e9-6b0d-4a32-95c4-1f8e3d7a0b26', DC_FAST, 44, '2025-03-14T10:20')
];

// A user who has logged sessions before, so the app has a vehicle and location to fill in
const DATA: AssistantData = {
  vehicles: VEHICLES,
  locations: LOCATIONS,
  sessions: SESSIONS,
  preferences: { ...DEFAULT_PREFERENCES, lastVehicleId: VEHICLE_ID, lastLocationId: HOME.id },
  defaultGasPriceCents: DEFAULT_GAS_PRICE_CENTS
};

// Nothing used yet, so only the single vehicle has a default and the app asks for the location
const FIRST_USE_DATA: AssistantData = { ...DATA, preferences: DEFAULT_PREFERENCES };

// A long real history, with the app's defaults taken from its newest session
const BACKUP_DATA: AssistantData = {
  vehicles: BACKUP_VEHICLES,
  locations: BACKUP_LOCATIONS,
  sessions: BACKUP_SESSIONS,
  preferences: {
    ...DEFAULT_PREFERENCES,
    lastVehicleId: BACKUP_SESSIONS[0].vehicleId,
    lastLocationId: BACKUP_SESSIONS[0].locationId
  },
  defaultGasPriceCents: DEFAULT_GAS_PRICE_CENTS
};

// The session an approved card saved, so it is on screen as well as in the chat
const APPROVED_SESSION: ChargingSessionRecord = {
  ...createSession('6d3f9b20-1e8a-4c57-b9d4-8f2a0c7e5b16', HOME, 30, '2026-11-27T17:00'),
  odometer: 44_000,
  notes: 'Test Bed'
};
const APPROVED_DATA: AssistantData = { ...DATA, sessions: [APPROVED_SESSION, ...SESSIONS] };

// The short ids the model sees, for expected arguments
export const SHORT_IDS = {
  vehicle: toShortId(VEHICLE_ID),
  home: toShortId(HOME.id),
  work: toShortId(WORK.id),
  dcFast: toShortId(DC_FAST.id),
  workSession: toShortId(SESSIONS[1].id),
  approvedSession: toShortId(APPROVED_SESSION.id)
};

export function buildRequest(message: string, history: AssistantMessage[] = []): SessionsRequest {
  const request = toRequest(message, history, DATA);

  return request;
}

export function buildFirstUseRequest(message: string): SessionsRequest {
  const firstUseRequest = toRequest(message, [], FIRST_USE_DATA);

  return firstUseRequest;
}

// The same question as the made up data, asked after a discarded lookup of the backup's year
export function buildBackupDiscardedRequest(message: string): SessionsRequest {
  const history = withDiscardedLookup(
    'how much have I charged this year?',
    { from: '2026-01-01' },
    BACKUP_DATA
  );
  const backupRequest = toRequest(message, history, BACKUP_DATA, BACKUP_NOW);

  return backupRequest;
}

// More sessions than the context holds, so the list on screen is cut off
export function buildLongListRequest(message: string): SessionsRequest {
  const sessions = [...SESSIONS, ...buildOctoberSessions()];
  const longListRequest = toRequest(message, [], { ...DATA, sessions });

  return longListRequest;
}

// The follow-up the app sends once the user approves a lookup, while the context still lists only
// the sessions on screen
export function buildFoundRequest(message: string, args: FindSessions): SessionsRequest {
  const foundRequest = buildAssistantRequest(
    message,
    [],
    buildSessionContext(DATA, NOW, EVAL_TIME_ZONE),
    findAll(args)
  );

  return foundRequest;
}

// The user approved a card, then says something about the session it saved
export function buildApprovedRequest(message: string): SessionsRequest {
  const approvedRequest = toRequest(message, buildApprovedHistory(), APPROVED_DATA);

  return approvedRequest;
}

// The user also changed the saved session and approved that, then moves on to something new
export function buildEditedRequest(message: string): SessionsRequest {
  const chargedAt = '2026-11-27T16:00';
  const edited = { ...APPROVED_SESSION, chargedAt: Date.parse(`${chargedAt}:00-08:00`) };
  const history = [
    ...buildApprovedHistory(),
    ...withCard(
      'actually it was 4pm',
      { type: 'update', session: { id: toShortId(APPROVED_SESSION.id), chargedAt } },
      'approved',
      APPROVED_DATA
    )
  ];
  const editedRequest = toRequest(message, history, {
    ...APPROVED_DATA,
    sessions: [edited, ...SESSIONS]
  });

  return editedRequest;
}

function buildApprovedHistory(): AssistantMessage[] {
  const history = withCard(
    'Add 30kwh to home yesterday at 5pm around 44kmi note Test Bed',
    {
      type: 'add',
      session: {
        locationId: toShortId(HOME.id),
        energyKwh: 30,
        chargedAt: '2026-11-27T17:00',
        odometer: 44_000,
        notes: 'Test Bed'
      }
    },
    'approved'
  );

  return history;
}

// A user message and the question the model asked back
export function withQuestion(userText: string, question: string): AssistantMessage[] {
  const reply: SessionResponse = { type: 'question', text: question };
  const messages = [
    createMessage('user', userText),
    createMessage('assistant', question, { reply })
  ];

  return messages;
}

// A user message, the lookup the user approved for it and the answer it led to
export function withLookup(
  userText: string,
  args: FindSessions,
  answer: string
): AssistantMessage[] {
  const lookup = resolveLookup(args, DATA);
  const messages: AssistantMessage[] = [
    createMessage('user', userText),
    {
      ...lookup,
      card: {
        type: 'lookup',
        state: 'approved',
        findSessions: args,
        matched: findAll(args).matched
      },
      reply: { type: 'lookup', findSessions: args }
    },
    createMessage('assistant', answer, { reply: { type: 'answer', text: answer } })
  ];

  return messages;
}

// A user message and the lookup the user discarded, so it never ran
export function withDiscardedLookup(
  userText: string,
  args: FindSessions,
  data: AssistantData = DATA
): AssistantMessage[] {
  const lookup = resolveLookup(args, data);
  const messages: AssistantMessage[] = [
    createMessage('user', userText),
    {
      ...lookup,
      card: { type: 'lookup', state: 'discarded', findSessions: args },
      reply: { type: 'lookup', findSessions: args }
    }
  ];

  return messages;
}

// A user message and the card the app made from the model's proposal, as the panel holds them
export function withCard(
  userText: string,
  proposeSession: ProposeSession,
  cardState: CardState,
  data: AssistantData = DATA
): AssistantMessage[] {
  const card = resolveProposal(proposeSession, data, NOW);
  const modelReply: SessionResponse = { type: 'proposal', text: null, proposeSession };
  // Parsed like the Worker parses the model's reply, so the history replays the fields in the
  // schema's order as the app does, not in the order a case wrote them
  const reply = sessionResponseSchema.parse(modelReply);

  const messages: AssistantMessage[] = [
    createMessage('user', userText),
    { ...card, card: card.card && { ...card.card, state: cardState }, reply }
  ];

  return messages;
}

// One a day, newest first like the list
function buildOctoberSessions(): ChargingSessionRecord[] {
  const sessions = Array.from({ length: MAX_CONTEXT_SESSIONS }, (_, index) => {
    const day = `${MAX_CONTEXT_SESSIONS - index}`.padStart(2, '0');
    const id = `e${day}00000-0000-4000-8000-000000000000`;

    return createSession(id, HOME, 20, `2026-10-${day}T19:00`);
  });

  return sessions;
}

function findAll(args: FindSessions): Lookup {
  const lookup = findSessions(args, DATA, [...SESSIONS, ...OLDER_SESSIONS]);

  return lookup;
}

function toRequest(
  message: string,
  history: AssistantMessage[],
  data: AssistantData,
  now = NOW
): SessionsRequest {
  const request = buildAssistantRequest(
    message,
    toHistory(history),
    buildSessionContext(data, now, EVAL_TIME_ZONE)
  );

  return request;
}

// Fails the run at load, since every case built on a missing location would be scored wrong
function findLocation(name: string): LocationRecord {
  const location = LOCATIONS.find((candidate) => candidate.name === name);

  if (!location?.id) {
    throw new Error(`The app's default locations no longer include ${name}; update the fixtures`);
  }

  return location;
}

function createSession(
  id: string,
  location: LocationRecord,
  energyKwh: number,
  chargedAt: string
): ChargingSessionRecord {
  const ratePerKwh = location.defaultRate;

  const session: ChargingSessionRecord = {
    id,
    vehicleId: VEHICLE_ID,
    locationId: location.id,
    energyKwh,
    ratePerKwh,
    costCents: Math.round(energyKwh * ratePerKwh * 100),
    // Local time in the pinned zone, so each date gets its own UTC offset
    chargedAt: Date.parse(`${chargedAt}:00`)
  };

  return session;
}
