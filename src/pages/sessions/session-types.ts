import type { Handle } from '../../../shared/assistant-contracts';
import type { ChargingSessionRecord, LocationRecord, VehicleRecord } from '../../data/data-types';
import type { AssistantMode, ResolvedSession, SessionField } from '../../types/assistant-types';
import type { UserPreferences } from '../../types/preference-types';
import type { DateTimeFormatPrefs } from '../../types/shared-types';

export type SessionFormData = {
  vehicleId: string;
  locationId: string;
  energyKwh: string;
  ratePerKwh: string;
  gasPriceStr: string;
  chargedAt: string;
  notes: string;
  odometerStr: string;
};

export type SessionInputData = {
  vehicleId: string;
  locationId: string;
  energyKwh: number;
  ratePerKwh: number;
  chargedAt: number;
  notes: string;
  odometer?: number;
};

export type HandleKind = 'vehicle' | 'location' | 'session';

export type HandleTarget = {
  kind: HandleKind;
  id: string;
};

export type HandleMap = ReadonlyMap<Handle, HandleTarget>;

export type NamedEntity = {
  id: string;
  name: string;
};

export type SessionContextInput = {
  mode: AssistantMode;
  vehicles: VehicleRecord[];
  locations: LocationRecord[];
  editing?: ChargingSessionRecord;
  handles: HandleMap;
};

export type ResolveContext = {
  mode: AssistantMode;
  handles: HandleMap;
  vehicles: VehicleRecord[];
  locations: LocationRecord[];
  preferences: UserPreferences;
  editing?: ChargingSessionRecord;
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
