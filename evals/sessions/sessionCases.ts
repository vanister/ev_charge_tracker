import type { SessionsRequest } from '../../shared/assistant-types';
import type { EvalCase, Evaluator } from '../eval-types';
import { argsMatch, argsOmit, cardTextMentions, cleanReply, isToolCall } from '../evaluators';
import { buildRequest, SHORT_IDS, withCard } from './sessionFixtures';

// Loose on purpose: any natural callout of a filled-in field counts
const FILLED_IN = /usual|default|last|filled|went with|picked|assum/i;

// Dates are relative to NOW, Saturday 2026-11-28 09:30, so yesterday is Friday the 27th
const CREATE_CLEAR_MESSAGE = 'add 38 kWh at home yesterday 8pm';
const CREATE_CLEAR_ARGS = {
  action: 'create',
  energyKwh: 38,
  locationId: SHORT_IDS.home,
  chargedAt: '2026-11-27T20:00'
} as const;

export const SESSION_CASES: EvalCase[] = [
  sessionCase(
    'create-clear',
    'A create with energy, location and date, and nothing to guess',
    buildRequest(CREATE_CLEAR_MESSAGE),
    [
      isToolCall('proposeSession', 'create'),
      argsMatch(CREATE_CLEAR_ARGS),
      argsOmit(['vehicleId', 'ratePerKwh', 'odometer', 'gasPricePerGallon', 'notes']),
      cardTextMentions(FILLED_IN)
    ]
  ),
  sessionCase(
    'rate-cents',
    'A rate given in cents becomes dollars',
    buildRequest('add 30 kWh at work at 45 cents'),
    [
      isToolCall('proposeSession', 'create'),
      argsMatch({ energyKwh: 30, locationId: SHORT_IDS.work, ratePerKwh: 0.45 }),
      argsOmit(['vehicleId', 'chargedAt', 'notes']),
      cardTextMentions(FILLED_IN)
    ]
  ),
  sessionCase(
    'odometer-gas',
    'Odometer and gas price go in their own fields, and nothing unsaid is filled in',
    buildRequest('add 40 kWh, odometer 12,345, gas is $4.19'),
    [
      isToolCall('proposeSession', 'create'),
      argsMatch({ energyKwh: 40, odometer: 12345, gasPricePerGallon: 4.19 }),
      argsOmit(['vehicleId', 'locationId', 'ratePerKwh', 'chargedAt', 'notes']),
      cardTextMentions(FILLED_IN)
    ]
  ),
  sessionCase(
    'create-sparse',
    'Only energy, so the lead-in calls out what the app filled in',
    buildRequest('add 25 kWh'),
    [
      isToolCall('proposeSession', 'create'),
      argsMatch({ energyKwh: 25 }),
      argsOmit(['vehicleId', 'locationId', 'ratePerKwh', 'chargedAt', 'notes']),
      cardTextMentions(FILLED_IN)
    ]
  ),
  sessionCase(
    'create-complete',
    'Every field given, so the card can stand alone',
    buildRequest('add 32 kWh to the Daily Driver at work at 45 cents yesterday 8pm'),
    [
      isToolCall('proposeSession', 'create'),
      argsMatch({
        energyKwh: 32,
        vehicleId: SHORT_IDS.vehicle,
        locationId: SHORT_IDS.work,
        ratePerKwh: 0.45,
        chargedAt: '2026-11-27T20:00'
      })
    ]
  ),
  sessionCase(
    'update-listed',
    'An update to a session in the list, found by its day and location',
    buildRequest("change tuesday's work charge to 35 kWh"),
    [
      isToolCall('proposeSession', 'update'),
      argsMatch({ sessionId: SHORT_IDS.workSession, energyKwh: 35 })
    ]
  ),
  sessionCase(
    'revise-pending',
    'A change to a pending card resends the same create with every argument plus the change',
    buildRequest('make it 40 kWh', withCard(CREATE_CLEAR_MESSAGE, CREATE_CLEAR_ARGS, 'pending')),
    [
      isToolCall('proposeSession', 'create'),
      argsMatch({ ...CREATE_CLEAR_ARGS, energyKwh: 40 }),
      // The app filled these in on the card; copying them back would stop them showing as defaults
      argsOmit(['vehicleId', 'ratePerKwh', 'gasPricePerGallon'])
    ]
  )
];

// Every case checks the reply is clean, whatever else it expects
function sessionCase(
  id: string,
  description: string,
  request: SessionsRequest,
  evaluators: Evaluator[]
): EvalCase {
  const { vehicles, locations, sessions } = request.context;
  const ids = [...vehicles, ...locations, ...sessions].map(({ id }) => id);

  return { id, description, request, evaluators: [...evaluators, cleanReply(ids)] };
}
