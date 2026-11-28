import { z } from 'zod';
import type { Handle, Ref, SessionContext } from '../../../shared/assistant-contracts';
import {
  LOCAL_DATE_TIME_PATTERN,
  MAX_FIND_SESSIONS_RESULTS,
  MAX_NAME_CHARS,
  MAX_NOTES_CHARS,
  MAX_REFS,
  handleSchema,
  type FindSessionsArgs,
  type ProposeSessionArgs,
  type SessionSummary
} from '../../../shared/assistant-tools';
import type { ChargingSessionRecord, LocationRecord, VehicleRecord } from '../../data/data-types';
import { getVehicleDisplayName } from '../../helpers/sessionHelpers';
import type { SessionFilters } from '../../hooks/useSessions';
import type {
  ApprovalCard,
  AssistantScope,
  ProposalOutcome,
  ResolvedSession
} from '../../types/assistant-types';
import type { UserPreferences } from '../../types/preference-types';
import type { DateRange, DateTimeFormatPrefs, Result } from '../../types/shared-types';
import { formatDateTime, timestampToDatetimeLocal } from '../../utilities/dateUtils';
import { formatEnergy, formatRate } from '../../utilities/formatUtils';
import { failure, success } from '../../utilities/resultUtils';
import type { SessionFormData } from './session-types';
import { datetimeLocalToTimestamp } from './sessionFormHelpers';

export type HandleKind = 'vehicle' | 'location' | 'session';
export type HandleTarget = { kind: HandleKind; id: string };
export type HandleMap = ReadonlyMap<Handle, HandleTarget>;

type IssuedHandle = { handle: Handle; handles: HandleMap };
type Entity = { id: string; name: string };
type SessionField = keyof ResolvedSession;

export type SessionContextInput = {
  mode: AssistantScope['mode'];
  vehicles: VehicleRecord[];
  locations: LocationRecord[];
  editing?: ChargingSessionRecord;
  handles: HandleMap;
};

export type ResolveContext = {
  mode: AssistantScope['mode'];
  handles: HandleMap;
  vehicles: VehicleRecord[];
  locations: LocationRecord[];
  preferences: UserPreferences;
  editing?: ChargingSessionRecord;
  sessions: ReadonlyMap<string, ChargingSessionRecord>;
  now: number;
  dateTimePrefs?: DateTimeFormatPrefs;
};

export type Resolution =
  | {
      kind: 'resolved';
      action: 'create' | 'update';
      session: ResolvedSession;
      // Fields the model gave, as opposed to the ones filled in from defaults
      provided: SessionField[];
      defaulted: SessionField[];
    }
  | { kind: 'needs_clarification'; question: string }
  | { kind: 'rejected'; reason: string };

type Unresolved = Exclude<Resolution, { kind: 'resolved' }>;
type Found<T> = { kind: 'found'; value: T };

export type FindSessionsDeps = {
  getSessionList: (filters?: SessionFilters) => Promise<Result<ChargingSessionRecord[]>>;
  handles: HandleMap;
  vehicles: VehicleRecord[];
  locations: LocationRecord[];
};

export type FindSessionsResult = {
  summaries: SessionSummary[];
  sessions: ChargingSessionRecord[];
  handles: HandleMap;
};

const HANDLE_PREFIXES: Record<HandleKind, string> = { vehicle: 'v', location: 'l', session: 's' };
const ENERGY_QUESTION = 'How many kWh did you add?';
const DATE_QUESTION = 'I could not read that date. When was it?';
const UNKNOWN_VEHICLE = 'Unknown vehicle';
const UNKNOWN_LOCATION = 'Unknown location';

export function issueHandle(handles: HandleMap, kind: HandleKind, id: string): IssuedHandle {
  const existing = [...handles].find(([, target]) => target.kind === kind && target.id === id);

  if (existing) {
    return { handle: existing[0], handles };
  }

  // Handles are never removed, so the count is always the last number issued
  const issuedCount = [...handles.values()].filter((target) => target.kind === kind).length;
  const handle = `${HANDLE_PREFIXES[kind]}${issuedCount + 1}`;

  return { handle, handles: new Map(handles).set(handle, { kind, id }) };
}

function issueRefs(handles: HandleMap, kind: HandleKind, entities: Entity[]) {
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

function toVehicleEntities(vehicles: VehicleRecord[]): Entity[] {
  return vehicles.map((vehicle) => ({ id: vehicle.id, name: getVehicleDisplayName(vehicle) }));
}

function toLocationEntities(locations: LocationRecord[]): Entity[] {
  return locations.map((location) => ({ id: location.id, name: location.name }));
}

// The Worker rejects oversize fields, and stored names and notes have no length cap
function clampText(text: string, max: number): string {
  return text.slice(0, max);
}

function findName(entities: Entity[], id: string, fallback: string): string {
  return entities.find((entity) => entity.id === id)?.name ?? fallback;
}

function toSessionSummary(
  session: ChargingSessionRecord,
  handle: Handle,
  vehicles: Entity[],
  locations: Entity[]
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
  const editingHandle = input.editing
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
      input.editing && editingHandle
        ? toSessionSummary(input.editing, editingHandle.handle, vehicles, locations)
        : undefined
  };

  return { context, handles: editingHandle?.handles ?? locationRefs.handles };
}

function unresolved(reason: string): Unresolved {
  return { kind: 'rejected', reason };
}

function clarify(question: string): Unresolved {
  return { kind: 'needs_clarification', question };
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

function describeOptions(label: string, entities: Entity[]): Unresolved {
  return clarify(`Which ${label}: ${entities.map((entity) => entity.name).join(', ')}?`);
}

function matchByText(label: string, text: string, entities: Entity[]): Found<string> | Unresolved {
  const needle = text.trim().toLowerCase();
  const exact = entities.filter((entity) => entity.name.toLowerCase() === needle);
  const matches =
    exact.length > 0
      ? exact
      : entities.filter((entity) => entity.name.toLowerCase().includes(needle));

  return matches.length === 1
    ? { kind: 'found', value: matches[0].id }
    : describeOptions(label, matches.length > 0 ? matches : entities);
}

function resolveEntity(
  label: string,
  kind: HandleKind,
  input: string,
  entities: Entity[],
  handles: HandleMap
): Found<string> | Unresolved {
  if (!handleSchema.safeParse(input).success) {
    return matchByText(label, input, entities);
  }

  const target = handles.get(input);

  // The client only trusts handles it issued itself, and only for the right kind of record
  return target?.kind === kind && entities.some((entity) => entity.id === target.id)
    ? { kind: 'found', value: target.id }
    : unresolved(`I could not find that ${label}.`);
}

function defaultEntity(
  label: string,
  preferredId: string | undefined,
  entities: Entity[]
): Found<string> | Unresolved {
  const chosen =
    entities.find((entity) => entity.id === preferredId) ??
    (entities.length === 1 ? entities[0] : undefined);

  return chosen ? { kind: 'found', value: chosen.id } : describeOptions(label, entities);
}

function fieldsWhere(flags: Partial<Record<SessionField, boolean>>): SessionField[] {
  return Object.entries(flags)
    .filter(([, isOn]) => isOn)
    .map(([field]) => field as SessionField);
}

function toResolvedSession(record: ChargingSessionRecord): ResolvedSession {
  return {
    sessionId: record.id,
    vehicleId: record.vehicleId,
    locationId: record.locationId,
    energyKwh: record.energyKwh,
    ratePerKwh: record.ratePerKwh,
    chargedAt: record.chargedAt,
    notes: record.notes
  };
}

function providedFields(args: ProposeSessionArgs): SessionField[] {
  return fieldsWhere({
    vehicleId: !!args.vehicle,
    locationId: !!args.location,
    // A missing value is the only absent one: 0 and empty strings are real values that validation reports on
    energyKwh: args.energyKwh != null,
    // 0 is a valid rate and an empty string is not, so only a missing value counts as absent
    ratePerKwh: args.ratePerKwh != null,
    chargedAt: !!args.chargedAt,
    notes: !!args.notes
  });
}

function resolveCreate(args: ProposeSessionArgs, ctx: ResolveContext): Resolution {
  if (ctx.mode === 'edit') {
    return unresolved('You are editing a session. Add a new one from the sessions list.');
  }

  if (!isPositiveNumber(args.energyKwh)) {
    return clarify(ENERGY_QUESTION);
  }

  // != null because a rate of 0 (free charging) is valid
  if (args.ratePerKwh != null && !isValidRate(args.ratePerKwh)) {
    return unresolved('That rate does not look right.');
  }

  const vehicles = toVehicleEntities(ctx.vehicles);
  const locations = toLocationEntities(ctx.locations);
  const vehicle = args.vehicle
    ? resolveEntity('vehicle', 'vehicle', args.vehicle, vehicles, ctx.handles)
    : defaultEntity('vehicle', ctx.preferences.lastVehicleId, vehicles);

  if (vehicle.kind !== 'found') {
    return vehicle;
  }

  const location = args.location
    ? resolveEntity('location', 'location', args.location, locations, ctx.handles)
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
    ctx.locations.find((candidate) => candidate.id === location.value)?.defaultRate ?? 0;
  const provided = providedFields(args);

  return {
    kind: 'resolved',
    action: 'create',
    session: {
      vehicleId: vehicle.value,
      locationId: location.value,
      energyKwh: args.energyKwh,
      ratePerKwh: args.ratePerKwh ?? defaultRate,
      chargedAt,
      notes: args.notes
    },
    provided,
    defaulted: fieldsWhere({
      vehicleId: !args.vehicle,
      locationId: !args.location,
      // == null because a rate of 0 was given and is not a default
      ratePerKwh: args.ratePerKwh == null,
      chargedAt: !args.chargedAt
    })
  };
}

function findUpdateTarget(
  handle: Handle | undefined,
  ctx: ResolveContext
): Found<ChargingSessionRecord> | Unresolved {
  if (ctx.mode === 'add') {
    return unresolved('Open that session from the sessions list to change it.');
  }

  if (!handle) {
    return ctx.editing
      ? { kind: 'found', value: ctx.editing }
      : clarify('Which session do you want to change?');
  }

  const target = ctx.handles.get(handle);

  if (target?.kind !== 'session') {
    return unresolved('I could not find that session.');
  }

  const record = ctx.editing?.id === target.id ? ctx.editing : ctx.sessions.get(target.id);

  if (!record) {
    return unresolved('I could not find that session.');
  }

  // The open form is the only thing an edit page can safely change
  return ctx.mode === 'edit' && ctx.editing?.id !== record.id
    ? unresolved('I can only change the session you have open.')
    : { kind: 'found', value: record };
}

function resolveUpdate(args: ProposeSessionArgs, ctx: ResolveContext): Resolution {
  const target = findUpdateTarget(args.session, ctx);

  if (target.kind !== 'found') {
    return target;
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
    return unresolved('That rate does not look right.');
  }

  const base = toResolvedSession(target.value);
  const vehicle = args.vehicle
    ? resolveEntity(
        'vehicle',
        'vehicle',
        args.vehicle,
        toVehicleEntities(ctx.vehicles),
        ctx.handles
      )
    : ({ kind: 'found', value: base.vehicleId } as const);

  if (vehicle.kind !== 'found') {
    return vehicle;
  }

  const location = args.location
    ? resolveEntity(
        'location',
        'location',
        args.location,
        toLocationEntities(ctx.locations),
        ctx.handles
      )
    : ({ kind: 'found', value: base.locationId } as const);

  if (location.kind !== 'found') {
    return location;
  }

  const chargedAt = args.chargedAt ? parseLocalDateTime(args.chargedAt) : base.chargedAt;

  // == null because a timestamp of 0 is a valid date
  if (chargedAt == null) {
    return clarify(DATE_QUESTION);
  }

  return {
    kind: 'resolved',
    action: 'update',
    session: {
      ...base,
      vehicleId: vehicle.value,
      locationId: location.value,
      energyKwh: args.energyKwh ?? base.energyKwh,
      ratePerKwh: args.ratePerKwh ?? base.ratePerKwh,
      chargedAt,
      notes: args.notes ?? base.notes
    },
    provided,
    defaulted: []
  };
}

export function resolveSessionProposal(args: ProposeSessionArgs, ctx: ResolveContext): Resolution {
  return args.action === 'update' ? resolveUpdate(args, ctx) : resolveCreate(args, ctx);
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
      vehicle: findName(toVehicleEntities(ctx.vehicles), session.vehicleId, UNKNOWN_VEHICLE),
      location: findName(toLocationEntities(ctx.locations), session.locationId, UNKNOWN_LOCATION),
      energy: formatEnergy(session.energyKwh, 2),
      rate: formatRate(session.ratePerKwh, 3),
      chargedAt: formatDateTime(session.chargedAt, ctx.dateTimePrefs),
      notes: session.notes
    },
    defaulted: resolution.defaulted
  };
}

export function toProposalOutcome(resolution: Resolution, ctx: ResolveContext): ProposalOutcome {
  if (resolution.kind !== 'resolved') {
    return resolution;
  }

  // Form pages patch the open form, so nothing needs approving in the panel
  if (ctx.mode !== 'list') {
    return { kind: 'applied', summary: 'I filled in the form. Review it, then save.' };
  }

  return { kind: 'awaiting_approval', card: buildApprovalCard(resolution, ctx) };
}

function resolveFilterHandle(
  handles: HandleMap,
  handle: Handle | undefined,
  kind: HandleKind
): Result<string | undefined> {
  if (!handle) {
    return success(undefined);
  }

  const target = handles.get(handle);

  return target?.kind === kind ? success(target.id) : failure(`Unknown ${kind} handle`);
}

function resolveDateRange(
  from: string | undefined,
  to: string | undefined
): Result<DateRange | undefined> {
  if (!from && !to) {
    return success(undefined);
  }

  const start = from ? parseLocalDateTime(from) : 0;
  const parsedTo = to ? parseLocalDateTime(to) : undefined;
  // Inputs have minute precision, so the range runs to the end of that minute
  const end = to ? (parsedTo == null ? undefined : parsedTo + 59_999) : Number.MAX_SAFE_INTEGER;

  // == null because 0 is a valid timestamp
  return start == null || end == null ? failure('Invalid date range') : success({ start, end });
}

export async function runFindSessions(
  args: FindSessionsArgs,
  deps: FindSessionsDeps
): Promise<Result<FindSessionsResult>> {
  const vehicleId = resolveFilterHandle(deps.handles, args.vehicle, 'vehicle');
  const locationId = resolveFilterHandle(deps.handles, args.location, 'location');
  const dateRange = resolveDateRange(args.from, args.to);

  if (!vehicleId.success) {
    return vehicleId;
  }

  if (!locationId.success) {
    return locationId;
  }

  if (!dateRange.success) {
    return dateRange;
  }

  const found = await deps.getSessionList({
    vehicleId: vehicleId.data,
    locationId: locationId.data,
    dateRange: dateRange.data
  });

  if (!found.success) {
    return found;
  }

  const limit = Math.min(args.limit ?? MAX_FIND_SESSIONS_RESULTS, MAX_FIND_SESSIONS_RESULTS);
  const sessions = [...found.data].sort((a, b) => b.chargedAt - a.chargedAt).slice(0, limit);
  const vehicles = toVehicleEntities(deps.vehicles);
  const locations = toLocationEntities(deps.locations);

  const issued = sessions.reduce(
    (acc, session) => {
      const next = issueHandle(acc.handles, 'session', session.id);

      return {
        handles: next.handles,
        summaries: [...acc.summaries, toSessionSummary(session, next.handle, vehicles, locations)]
      };
    },
    { handles: deps.handles, summaries: [] as SessionSummary[] }
  );

  return success({ summaries: issued.summaries, sessions, handles: issued.handles });
}

export function toSessionFormPatch(
  session: ResolvedSession,
  fields?: SessionField[]
): Partial<SessionFormData> {
  const full: Partial<SessionFormData> = {
    vehicleId: session.vehicleId,
    locationId: session.locationId,
    // No rounding, so a three decimal rate survives the trip into the form
    energyKwh: `${session.energyKwh}`,
    ratePerKwh: `${session.ratePerKwh}`,
    chargedAt: timestampToDatetimeLocal(session.chargedAt),
    notes: session.notes ?? ''
  };

  return Object.fromEntries(
    Object.entries(full).filter(([field]) => !fields || fields.includes(field as SessionField))
  );
}

export function toCreateSessionInput(session: ResolvedSession) {
  return {
    vehicleId: session.vehicleId,
    locationId: session.locationId,
    energyKwh: session.energyKwh,
    ratePerKwh: session.ratePerKwh,
    chargedAt: session.chargedAt,
    notes: session.notes
  };
}

const assistantDraftSchema = z.object({
  sessionId: z.string().optional(),
  vehicleId: z.string(),
  locationId: z.string(),
  energyKwh: z.number(),
  ratePerKwh: z.number(),
  chargedAt: z.number(),
  notes: z.string().optional()
});

// Navigation state survives reloads and can be edited, so it is validated before it reaches the form
export function parseAssistantDraft(state: unknown): ResolvedSession | undefined {
  const draft = (state as { assistantDraft?: unknown } | null)?.assistantDraft;
  const parsed = assistantDraftSchema.safeParse(draft);

  return parsed.success ? parsed.data : undefined;
}
