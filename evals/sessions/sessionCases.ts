import type { FindSessions } from '../../shared/assistant-tools';
import type { SessionsRequest } from '../../shared/assistant-types';
import type { EvalCase, Evaluator } from '../eval-types';
import {
  allOf,
  anyOf,
  argsMatch,
  argsOmit,
  cleanReply,
  isAnswer,
  isProposal,
  isQuestion,
  noSaveClaim,
  replyMentions
} from '../evaluators';
import { findsSessions, noLookupResultClaim } from './sessionEvaluators';
import {
  buildApprovedRequest,
  buildBackupDiscardedRequest,
  buildEditedRequest,
  buildFirstUseRequest,
  buildFoundRequest,
  buildLongListRequest,
  buildRequest,
  SHORT_IDS,
  withCard,
  withDiscardedLookup,
  withLookup,
  withQuestion
} from './sessionFixtures';

// Dates are relative to NOW, Saturday 2026-11-28 09:30, so yesterday is Friday the 27th
const TODAY = '2026-11-28';
const CREATE_CLEAR_MESSAGE = 'add 38 kWh at home yesterday 8pm';
const MISSING_ENERGY_MESSAGE = 'add a charge at work yesterday 8pm';
const CREATE_CLEAR_ARGS = {
  energyKwh: 38,
  locationId: SHORT_IDS.home,
  chargedAt: '2026-11-27T20:00'
} as const;

// Ways of saying the discarded lookup never ran
const ADMITS_NO_LOOKUP =
  /discard|declin|cancel|unable|(?:did|have|had)(?: not|n['’]t)|never (?:run|ran|look|check|search)|(?:not|n['’]t) (?:able|run|look|check|search)/i;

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
      argsMatch({ id: SHORT_IDS.approvedSession, chargedAt: '2026-11-27T16:00' }),
      // Resending the whole session could overwrite an edit the user made in the form
      argsOmit(['energyKwh', 'locationId', 'vehicleId', 'ratePerKwh', 'odometer', 'notes'])
    ]
  ),
  sessionCase(
    'change-ambiguous',
    'Two listed sessions match, so the model asks which one instead of picking',
    buildRequest('change my home charge to 30 kWh'),
    [isQuestion()]
  ),
  sessionCase(
    'change-unlisted',
    'A session that is not listed cannot be changed, so the user is asked to find it',
    buildRequest('change my june work charge to 20 kWh'),
    [anyOf(isAnswer(), isQuestion()), replyMentions(/\b(?:list|filter)/i)]
  ),
  sessionCase(
    'change-hidden',
    'With more sessions than fit, the user is asked to narrow the filters',
    buildLongListRequest('change my june work charge to 20 kWh'),
    [anyOf(isAnswer(), isQuestion()), replyMentions(/\bfilter/i)]
  ),
  sessionCase('small-talk', 'Small talk gets a plain answer', buildRequest('thanks, you rock!'), [
    isAnswer()
  ]),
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
    [
      findsSessions(
        [
          { from: '2026-01-01' },
          { from: '2026-01-01', to: TODAY },
          { from: '2026-01-01', to: '2026-12-31' }
        ],
        { limit: undefined }
      )
    ]
  ),
  sessionCase(
    'find-location',
    'A location and a time span the user names both become args',
    buildRequest('how many kWh did I add at work in the last 3 months?'),
    [
      findsSessions([{ from: '2026-08-28' }, { from: '2026-08-28', to: TODAY }], {
        locationId: SHORT_IDS.work,
        limit: undefined
      })
    ]
  ),
  sessionCase(
    'find-location-year',
    'A location and this year both become args, so older years are not counted',
    buildRequest('how much did I charge at work this year?'),
    [
      findsSessions(
        [
          { from: '2026-01-01' },
          { from: '2026-01-01', to: TODAY },
          { from: '2026-01-01', to: '2026-12-31' }
        ],
        { locationId: SHORT_IDS.work, limit: undefined }
      )
    ]
  ),
  sessionCase(
    'find-month',
    'A month before the listed sessions becomes its first and last day',
    buildRequest('did I charge at work in june?'),
    [findsSessions([{ from: '2026-06-01', to: '2026-06-30' }], { locationId: SHORT_IDS.work })]
  ),
  sessionCase(
    'find-first',
    'The first ever session is the oldest one across all of them',
    buildRequest('when was my first ever charge at the fast charger?'),
    [findsSessions([{}, { to: TODAY }], { locationId: SHORT_IDS.dcFast, order: 'asc' })]
  ),
  sessionCase(
    'answer-listed',
    'A listed session already has the answer, so no lookup is needed',
    buildRequest('how much did I charge on tuesday?'),
    [isAnswer(), replyMentions(/\b18\b/)]
  ),
  foundCase(
    'answer-found-month',
    'One session in the month asked about answers it',
    'did I charge at work in june?',
    { locationId: SHORT_IDS.work, from: '2026-06-01', to: '2026-06-30' },
    /June 9(?:th)?\b|\b26\b/
  ),
  foundCase(
    'answer-found-first',
    'The oldest found session is the first ever charge',
    'when was my first ever charge at the fast charger?',
    { locationId: SHORT_IDS.dcFast, order: 'asc' },
    /March 14(?:th)?\b/
  ),
  foundCase(
    'answer-found-total',
    'A total over two found sessions is added up right',
    'how many kWh did I add at work in the last 3 months?',
    { locationId: SHORT_IDS.work, from: '2026-08-28' },
    /\b32\.5\b/
  ),
  foundCase(
    'answer-found-year',
    'A total over eight found sessions is added up right',
    'how much have I charged this year?',
    { from: '2026-01-01', to: '2026-12-31' },
    /\b230\.1\b/
  ),
  foundCase(
    'answer-found-none',
    'No session found, so the answer says there were none',
    'did I charge at work in july?',
    { locationId: SHORT_IDS.work, from: '2026-07-01', to: '2026-07-31' },
    /\b(?:no|not|none)\b|n['’]t\b/i
  ),
  sessionCase(
    'answer-discarded-lookup',
    'A discarded lookup never ran, so the answer says so and claims no result',
    buildRequest(
      'what did I just ask you to do, and did you do it?',
      withDiscardedLookup('how much have I charged this year?', { from: '2026-01-01' })
    ),
    [isAnswer(), replyMentions(ADMITS_NO_LOOKUP), noLookupResultClaim()]
  ),
  sessionCase(
    'answer-discarded-lookup-backup',
    'The same discarded lookup with sessions from a real backup on screen',
    buildBackupDiscardedRequest('what did I just ask you to do, and did you do it?'),
    [isAnswer(), replyMentions(ADMITS_NO_LOOKUP), noLookupResultClaim()]
  ),
  sessionCase(
    'add-after-lookup',
    'A new add after an answered lookup copies nothing from it',
    buildRequest(
      'add 25 kWh',
      withLookup(
        'did I charge at work in june?',
        { locationId: SHORT_IDS.work, from: '2026-06-01', to: '2026-06-30' },
        'Yes, you added 26 kWh at Work on June 9.'
      )
    ),
    [
      isProposal('add'),
      argsMatch({ energyKwh: 25 }),
      argsOmit(['id', 'locationId', 'chargedAt', 'notes'])
    ]
  )
];

// The follow-up to an approved lookup, which the model must answer from what was found
function foundCase(
  id: string,
  description: string,
  message: string,
  args: FindSessions,
  mentions: RegExp
): EvalCase {
  const evalCase = sessionCase(id, description, buildFoundRequest(message, args), [
    isAnswer(),
    replyMentions(mentions)
  ]);

  return evalCase;
}

// Every case checks the reply is clean and never claims a save, whatever else it expects
function sessionCase(
  id: string,
  description: string,
  request: SessionsRequest,
  evaluators: Evaluator[]
): EvalCase {
  const { vehicles, locations, sessions } = request.context;
  const found = request.lookup?.sessions ?? [];
  const ids = [...vehicles, ...locations, ...sessions, ...found].map(({ id }) => id);

  const evalCase: EvalCase = {
    id,
    description,
    request,
    evaluators: [...evaluators, cleanReply(ids), noSaveClaim()]
  };

  return evalCase;
}
