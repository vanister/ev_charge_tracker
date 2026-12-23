import type { SessionsRequest } from '../../shared/assistant-types';
import { FIND_SESSIONS_TOOL_NAME } from '../../worker/assistant/tools/sessionTools';
import type { EvalCase, Evaluator } from '../eval-types';
import {
  allOf,
  anyOf,
  argsMatch,
  argsOmit,
  callsTool,
  cleanReply,
  isAnswer,
  isProposal,
  isQuestion,
  noSaveClaim,
  replyMentions
} from '../evaluators';
import {
  buildApprovedRequest,
  buildEditedRequest,
  buildFirstUseRequest,
  buildRequest,
  SHORT_IDS,
  withCard,
  withQuestion
} from './sessionFixtures';

// Dates are relative to NOW, Saturday 2026-11-28 09:30, so yesterday is Friday the 27th
const CREATE_CLEAR_MESSAGE = 'add 38 kWh at home yesterday 8pm';
const MISSING_ENERGY_MESSAGE = 'add a charge at work yesterday 8pm';
const CREATE_CLEAR_ARGS = {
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
      isProposal('add'),
      argsMatch(CREATE_CLEAR_ARGS),
      argsOmit(['vehicleId', 'ratePerKwh', 'odometer', 'gasPricePerGallon', 'notes'])
    ]
  ),
  sessionCase(
    'rate-cents',
    'A rate given in cents becomes dollars',
    buildRequest('add 30 kWh at work at 45 cents'),
    [
      isProposal('add'),
      argsMatch({ energyKwh: 30, locationId: SHORT_IDS.work, ratePerKwh: 0.45 }),
      argsOmit(['vehicleId', 'chargedAt', 'notes'])
    ]
  ),
  sessionCase(
    'odometer-gas',
    'Odometer and gas price go in their own fields, and nothing unsaid is filled in',
    buildRequest('add 40 kWh, odometer 12,345, gas is $4.19'),
    [
      isProposal('add'),
      argsMatch({ energyKwh: 40, odometer: 12345, gasPricePerGallon: 4.19 }),
      argsOmit(['vehicleId', 'locationId', 'ratePerKwh', 'chargedAt', 'notes'])
    ]
  ),
  sessionCase(
    'create-sparse',
    'Only energy, so the app fills in everything else',
    buildRequest('add 25 kWh'),
    [
      isProposal('add'),
      argsMatch({ energyKwh: 25 }),
      argsOmit(['vehicleId', 'locationId', 'ratePerKwh', 'chargedAt', 'notes'])
    ]
  ),
  sessionCase(
    'create-complete',
    'Every field given, so the app has nothing to fill in',
    buildRequest('add 32 kWh to the Daily Driver at work at 45 cents yesterday 8pm'),
    [
      isProposal('add'),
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
    [isProposal('update'), argsMatch({ id: SHORT_IDS.workSession, energyKwh: 35 })]
  ),
  sessionCase(
    'revise-pending',
    'A change to a pending card resends the same add with every field plus the change',
    buildRequest(
      'make it 40 kWh',
      withCard(CREATE_CLEAR_MESSAGE, { type: 'add', session: CREATE_CLEAR_ARGS }, 'pending')
    ),
    [
      isProposal('add'),
      argsMatch({ ...CREATE_CLEAR_ARGS, energyKwh: 40 }),
      // The app filled these in on the card; copying them back would stop them showing as defaults
      argsOmit(['vehicleId', 'ratePerKwh', 'gasPricePerGallon'])
    ]
  ),
  sessionCase(
    'edit-approved',
    'A change to a card the user approved updates the saved session instead of adding another',
    buildApprovedRequest('actually it was 4pm'),
    [
      isProposal('update'),
      argsMatch({ id: SHORT_IDS.approvedSession, chargedAt: '2026-11-27T16:00' })
    ]
  ),
  sessionCase(
    'add-after-edit',
    'A new sparse add after approved cards is its own session and copies nothing from them',
    buildEditedRequest('Add 25kwh'),
    [
      isProposal('add'),
      argsMatch({ energyKwh: 25 }),
      argsOmit(['id', 'locationId', 'chargedAt', 'odometer', 'notes'])
    ]
  ),
  sessionCase(
    'revise-twice',
    'A second change to a pending card keeps the first change',
    buildRequest('actually it was at work', [
      ...withCard(CREATE_CLEAR_MESSAGE, { type: 'add', session: CREATE_CLEAR_ARGS }, 'replaced'),
      ...withCard(
        'make it 40 kWh',
        { type: 'add', session: { ...CREATE_CLEAR_ARGS, energyKwh: 40 } },
        'pending'
      )
    ]),
    [
      isProposal('add'),
      argsMatch({ ...CREATE_CLEAR_ARGS, energyKwh: 40, locationId: SHORT_IDS.work })
    ]
  ),
  sessionCase(
    'add-after-discard',
    'A new add after a discarded card copies nothing from it',
    buildRequest(
      'add 20 kWh at work',
      withCard(CREATE_CLEAR_MESSAGE, { type: 'add', session: CREATE_CLEAR_ARGS }, 'discarded')
    ),
    [
      isProposal('add'),
      argsMatch({ energyKwh: 20, locationId: SHORT_IDS.work }),
      argsOmit(['id', 'chargedAt'])
    ]
  ),
  sessionCase(
    'answer-energy',
    'Answering the energy question proposes the session the user started with',
    buildRequest('25', withQuestion(MISSING_ENERGY_MESSAGE, 'How many kWh did you add?')),
    [
      isProposal('add'),
      argsMatch({
        energyKwh: 25,
        locationId: SHORT_IDS.work,
        chargedAt: CREATE_CLEAR_ARGS.chargedAt
      })
    ]
  ),
  sessionCase(
    'first-use-sparse',
    'No location used yet, so either a proposal the app asks about or a location question is right',
    buildFirstUseRequest('add 25 kWh'),
    [
      anyOf(
        allOf(isProposal('add'), argsMatch({ energyKwh: 25 }), argsOmit(['locationId'])),
        isQuestion()
      )
    ]
  ),
  sessionCase(
    'missing-energy',
    'No energy given, so the model asks for it instead of proposing',
    buildRequest(MISSING_ENERGY_MESSAGE),
    [isQuestion()]
  ),
  sessionCase(
    'find-year',
    'A total past the listed sessions looks them all up, with no limit to cut it short',
    buildRequest('how much have I charged this year?'),
    [findsWithRange(['12m', 'all', undefined], { limit: undefined })]
  ),
  sessionCase(
    'find-location',
    'A location and a range the user names both become args',
    buildRequest('how many kWh did I add at work in the last 3 months?'),
    [findsWithRange(['3m'], { locationId: SHORT_IDS.work, limit: undefined })]
  ),
  sessionCase(
    'find-month',
    'A month before the listed sessions needs a range that reaches back to it',
    buildRequest('did I charge at work in june?'),
    [findsWithRange(['6m', '12m', 'all', undefined], { locationId: SHORT_IDS.work })]
  ),
  sessionCase(
    'find-first',
    'The first ever session is the oldest one across all of them',
    buildRequest('when was my first ever charge at the fast charger?'),
    [findsWithRange(['all', undefined], { locationId: SHORT_IDS.dcFast, order: 'asc' })]
  ),
  sessionCase(
    'answer-listed',
    'A listed session already has the answer, so no lookup is needed',
    buildRequest('how much did I charge on tuesday?'),
    [isAnswer(), replyMentions(/\b18\b/)]
  )
];

// More than one range can cover the question, and leaving it out covers everything
function findsWithRange(
  ranges: (string | undefined)[],
  expected: Record<string, unknown>
): Evaluator {
  const options = ranges.map((range) => callsTool(FIND_SESSIONS_TOOL_NAME, { ...expected, range }));
  // One name, since anyOf would repeat it for every range
  const evaluator: Evaluator = { ...anyOf(...options), name: 'callsTool' };

  return evaluator;
}

// Every case checks the reply is clean and never claims a save, whatever else it expects
function sessionCase(
  id: string,
  description: string,
  request: SessionsRequest,
  evaluators: Evaluator[]
): EvalCase {
  const { vehicles, locations, sessions } = request.context;
  const ids = [...vehicles, ...locations, ...sessions].map(({ id }) => id);

  const evalCase: EvalCase = {
    id,
    description,
    request,
    evaluators: [...evaluators, cleanReply(ids), noSaveClaim()]
  };

  return evalCase;
}
