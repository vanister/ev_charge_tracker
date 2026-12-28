import type { Lookup } from '../../shared/assistant-types';
import { MAX_FOUND_SESSIONS, type FindSessions } from '../../shared/assistant-tools';
import type { ChargingSessionRecord } from '../data/data-types';
import type { AssistantData, AssistantMessage } from '../types/assistant-types';
import { dateInputToTimestamp, formatDate, getDateGroupKey } from '../utilities/dateUtils';
import { createMessage } from './assistantHelpers';
import { askWhich, findByShortId, toContextSession } from './sessionAssistantHelpers';
import { getVehicleDisplayName } from './sessionHelpers';

// Turns the model's lookup into the question the user approves, or asks which vehicle or location
// it meant when an id matches none
export function resolveLookup(args: FindSessions, data: AssistantData): AssistantMessage {
  const vehicle = args.vehicleId ? findByShortId(data.vehicles, args.vehicleId) : undefined;

  if (args.vehicleId && !vehicle) {
    return askWhich('vehicle', data.vehicles.map(getVehicleDisplayName));
  }

  const location = args.locationId ? findByShortId(data.locations, args.locationId) : undefined;

  if (args.locationId && !location) {
    return askWhich(
      'location',
      data.locations.map((candidate) => candidate.name)
    );
  }

  const toDisplayDate = (date: string) =>
    formatDate(dateInputToTimestamp(date), data.dateTimePrefs);
  const filters = [
    vehicle && ` for ${getVehicleDisplayName(vehicle)}`,
    location && ` at ${location.name}`,
    args.from && ` from ${toDisplayDate(args.from)}`,
    args.to && ` to ${toDisplayDate(args.to)}`
  ];
  const question = `Look through your sessions${filters.filter(Boolean).join('')}?`;

  const lookupMessage = createMessage('assistant', question, {
    card: { type: 'lookup', state: 'pending', findSessions: args }
  });

  return lookupMessage;
}

// Runs an approved lookup over every saved session, keeping only those the sessions list could show
export function findSessions(
  args: FindSessions,
  data: AssistantData,
  sessions: ChargingSessionRecord[]
): Lookup {
  const vehicles = filterById(data.vehicles, args.vehicleId);
  const locations = filterById(data.locations, args.locationId);
  const direction = args.order === 'asc' ? 1 : -1;
  const matches = sessions
    .filter((session) => {
      // Days compare as YYYY-MM-DD strings, so both ends are included whatever the time
      const day = getDateGroupKey(session.chargedAt);

      return (
        vehicles.has(session.vehicleId) &&
        locations.has(session.locationId) &&
        (!args.from || day >= args.from) &&
        (!args.to || day <= args.to)
      );
    })
    .sort((a, b) => (a.chargedAt - b.chargedAt) * direction);

  const totalKwh = matches.reduce((sum, session) => sum + session.energyKwh, 0);
  const totalCostCents = matches.reduce((sum, session) => sum + session.costCents, 0);

  const lookup: Lookup = {
    findSessions: args,
    matched: matches.length,
    // Rounded so float sums such as 230.09999999999997 reach the model as 230.1
    totalKwh: Math.round(totalKwh * 1000) / 1000,
    totalCost: totalCostCents / 100,
    sessions: matches
      .slice(0, Math.min(args.limit ?? MAX_FOUND_SESSIONS, MAX_FOUND_SESSIONS))
      .map(toContextSession)
  };

  return lookup;
}

// The ids of the records a lookup covers, all of them when it names none
function filterById(records: { id: string }[], shortId?: string): Set<string> {
  const match = shortId ? findByShortId(records, shortId) : undefined;
  const covered = shortId ? (match ? [match] : []) : records;
  const ids = new Set(covered.map(({ id }) => id));

  return ids;
}
