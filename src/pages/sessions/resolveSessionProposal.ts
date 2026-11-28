import {
  LOCAL_DATE_TIME_PATTERN,
  handleSchema,
  type ProposeSessionArgs
} from '../../../shared/assistant-tools';
import type {
  ApprovalCard,
  ProposalOutcome,
  ResolvedSession,
  SessionField
} from '../../types/assistant-types';
import { formatDateTime, timestampToDatetimeLocal } from '../../utilities/dateUtils';
import { formatEnergy, formatRate } from '../../utilities/formatUtils';
import type { HandleKind, NamedEntity, Resolution, ResolveContext } from './session-types';
import { datetimeLocalToTimestamp } from './sessionFormHelpers';
import { findName, toLocationEntities, toVehicleEntities } from './sessionAssistantContext';

type Unresolved = Exclude<Resolution, { kind: 'resolved' }>;
type Found = { kind: 'found'; id: string };

const ENERGY_QUESTION = 'How many kWh did you add?';
const DATE_QUESTION = 'I could not read that date. When was it?';
const BAD_RATE = 'That rate does not look right.';
const APPLIED_SUMMARY = 'I filled in the form. Review it, then save.';

export function resolveSessionProposal(args: ProposeSessionArgs, ctx: ResolveContext): Resolution {
  return args.action === 'update' ? resolveUpdate(args, ctx) : resolveCreate(args, ctx);
}

export function toProposalOutcome(resolution: Resolution, ctx: ResolveContext): ProposalOutcome {
  if (resolution.kind !== 'resolved') {
    return resolution;
  }

  // Form pages patch the open form, so nothing needs approving in the panel
  if (ctx.mode !== 'list') {
    return { kind: 'applied', summary: APPLIED_SUMMARY };
  }

  return { kind: 'awaiting_approval', card: buildApprovalCard(resolution, ctx) };
}

function resolveCreate(args: ProposeSessionArgs, ctx: ResolveContext): Resolution {
  if (ctx.mode === 'edit') {
    return reject('You are editing a session. Add a new one from the sessions list.');
  }

  if (!isPositiveNumber(args.energyKwh)) {
    return clarify(ENERGY_QUESTION);
  }

  // != null because a rate of 0 (free charging) is valid
  if (args.ratePerKwh != null && !isValidRate(args.ratePerKwh)) {
    return reject(BAD_RATE);
  }

  const vehicles = toVehicleEntities(ctx.vehicles);
  const locations = toLocationEntities(ctx.locations);
  const vehicle = args.vehicle
    ? resolveEntity('vehicle', 'vehicle', args.vehicle, vehicles, ctx)
    : defaultEntity('vehicle', ctx.preferences.lastVehicleId, vehicles);

  if (vehicle.kind !== 'found') {
    return vehicle;
  }

  const location = args.location
    ? resolveEntity('location', 'location', args.location, locations, ctx)
    : defaultEntity('location', ctx.preferences.lastLocationId, locations);

  if (location.kind !== 'found') {
    return location;
  }

  const chargedAt = args.chargedAt ? parseLocalDateTime(args.chargedAt) : ctx.now;

  // == null because a timestamp of 0 is a valid date
  if (chargedAt == null) {
    return clarify(DATE_QUESTION);
  }

  const defaultRate =
    ctx.locations.find((candidate) => candidate.id === location.id)?.defaultRate ?? 0;

  return {
    kind: 'resolved',
    action: 'create',
    session: {
      vehicleId: vehicle.id,
      locationId: location.id,
      energyKwh: args.energyKwh,
      ratePerKwh: args.ratePerKwh ?? defaultRate,
      chargedAt,
      notes: args.notes
    },
    provided: providedFields(args),
    defaulted: fieldsWhere({
      vehicleId: !args.vehicle,
      locationId: !args.location,
      // == null because a rate of 0 was given and is not a default
      ratePerKwh: args.ratePerKwh == null,
      chargedAt: !args.chargedAt
    })
  };
}

// Without a session lookup tool, the only session v1 can change is the one open in the form
function resolveUpdate(args: ProposeSessionArgs, ctx: ResolveContext): Resolution {
  if (ctx.mode !== 'edit' || !ctx.editing) {
    return reject('Open the session from the list to change it.');
  }

  const provided = providedFields(args);

  if (provided.length === 0) {
    return clarify('What would you like to change?');
  }

  // != null so a given 0 is reported as invalid instead of treated as absent
  if (args.energyKwh != null && !isPositiveNumber(args.energyKwh)) {
    return clarify(ENERGY_QUESTION);
  }

  // != null because a rate of 0 (free charging) is valid
  if (args.ratePerKwh != null && !isValidRate(args.ratePerKwh)) {
    return reject(BAD_RATE);
  }

  const vehicle = args.vehicle
    ? resolveEntity('vehicle', 'vehicle', args.vehicle, toVehicleEntities(ctx.vehicles), ctx)
    : found(ctx.editing.vehicleId);

  if (vehicle.kind !== 'found') {
    return vehicle;
  }

  const location = args.location
    ? resolveEntity('location', 'location', args.location, toLocationEntities(ctx.locations), ctx)
    : found(ctx.editing.locationId);

  if (location.kind !== 'found') {
    return location;
  }

  const chargedAt = args.chargedAt ? parseLocalDateTime(args.chargedAt) : ctx.editing.chargedAt;

  // == null because a timestamp of 0 is a valid date
  if (chargedAt == null) {
    return clarify(DATE_QUESTION);
  }

  return {
    kind: 'resolved',
    action: 'update',
    session: {
      sessionId: ctx.editing.id,
      vehicleId: vehicle.id,
      locationId: location.id,
      energyKwh: args.energyKwh ?? ctx.editing.energyKwh,
      ratePerKwh: args.ratePerKwh ?? ctx.editing.ratePerKwh,
      chargedAt,
      notes: args.notes ?? ctx.editing.notes
    },
    provided,
    defaulted: []
  };
}

function resolveEntity(
  label: string,
  kind: HandleKind,
  input: string,
  entities: NamedEntity[],
  ctx: ResolveContext
): Found | Unresolved {
  if (!handleSchema.safeParse(input).success) {
    return matchByText(label, input, entities);
  }

  const target = ctx.handles.get(input);

  // Only handles the client issued are trusted, and only for the right kind of record
  return target?.kind === kind && entities.some((entity) => entity.id === target.id)
    ? found(target.id)
    : reject(`I could not find that ${label}.`);
}

// Exact name first, then a partial match; anything other than one match asks which one
function matchByText(label: string, text: string, entities: NamedEntity[]): Found | Unresolved {
  const needle = text.trim().toLowerCase();
  const exact = entities.filter((entity) => entity.name.toLowerCase() === needle);
  const matches =
    exact.length > 0
      ? exact
      : entities.filter((entity) => entity.name.toLowerCase().includes(needle));

  return matches.length === 1
    ? found(matches[0].id)
    : askWhich(label, matches.length > 0 ? matches : entities);
}

function defaultEntity(
  label: string,
  preferredId: string | undefined,
  entities: NamedEntity[]
): Found | Unresolved {
  const chosen =
    entities.find((entity) => entity.id === preferredId) ??
    (entities.length === 1 ? entities[0] : undefined);

  return chosen ? found(chosen.id) : askWhich(label, entities);
}

function askWhich(label: string, entities: NamedEntity[]): Unresolved {
  if (entities.length === 0) {
    return reject(`Add a ${label} in Settings first.`);
  }

  return clarify(`Which ${label}: ${entities.map((entity) => entity.name).join(', ')}?`);
}

function buildApprovalCard(
  resolution: Extract<Resolution, { kind: 'resolved' }>,
  ctx: ResolveContext
): ApprovalCard {
  const { session } = resolution;

  return {
    action: resolution.action,
    session,
    display: {
      vehicleId: findName(toVehicleEntities(ctx.vehicles), session.vehicleId, 'Unknown vehicle'),
      locationId: findName(
        toLocationEntities(ctx.locations),
        session.locationId,
        'Unknown location'
      ),
      energyKwh: formatEnergy(session.energyKwh, 2),
      ratePerKwh: formatRate(session.ratePerKwh, 3),
      chargedAt: formatDateTime(session.chargedAt, ctx.dateTimePrefs),
      notes: session.notes
    },
    defaulted: resolution.defaulted
  };
}

function providedFields(args: ProposeSessionArgs): SessionField[] {
  return fieldsWhere({
    vehicleId: !!args.vehicle,
    locationId: !!args.location,
    // != null so a given 0 counts as provided and is reported on by validation
    energyKwh: args.energyKwh != null,
    // != null because a rate of 0 (free charging) is a real value
    ratePerKwh: args.ratePerKwh != null,
    chargedAt: !!args.chargedAt,
    notes: !!args.notes
  });
}

function fieldsWhere(flags: Partial<Record<keyof ResolvedSession, boolean>>): SessionField[] {
  return Object.entries(flags)
    .filter(([, isOn]) => isOn)
    .map(([field]) => field as SessionField);
}

function parseLocalDateTime(text: string): number | undefined {
  if (!LOCAL_DATE_TIME_PATTERN.test(text)) {
    return undefined;
  }

  const timestamp = datetimeLocalToTimestamp(text);

  // A date that does not exist, such as Feb 30, rolls over and no longer matches the input
  return timestampToDatetimeLocal(timestamp) === text ? timestamp : undefined;
}

function isPositiveNumber(value: number | undefined): value is number {
  return !!value && Number.isFinite(value) && value > 0;
}

function isValidRate(value: number): boolean {
  return Number.isFinite(value) && value >= 0;
}

function found(id: string): Found {
  return { kind: 'found', id };
}

function reject(reason: string): Unresolved {
  return { kind: 'rejected', reason };
}

function clarify(question: string): Unresolved {
  return { kind: 'needs_clarification', question };
}
