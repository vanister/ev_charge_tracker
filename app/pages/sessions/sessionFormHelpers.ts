import { DEFAULT_GAS_PRICE_CENTS } from '../../constants';
import type {
  ChargingSessionRecord,
  CreateSessionInput,
  LocationRecord
} from '../../data/data-types';
import type { SessionFormData } from './session-types';
import { timestampToDatetimeLocal } from '../../utilities/dateUtils';

export const DEFAULT_SESSION_FORM_DATA = {
  vehicleId: '',
  locationId: '',
  energyKwh: '',
  ratePerKwh: '',
  gasPriceStr: '',
  chargedAt: '',
  notes: '',
  odometerStr: ''
};

export function toSessionForm(session: ChargingSessionRecord): SessionFormData {
  const form = {
    vehicleId: session.vehicleId,
    locationId: session.locationId,
    energyKwh: toDecimalInput(session.energyKwh),
    ratePerKwh: toDecimalInput(session.ratePerKwh),
    gasPriceStr: ((session.gasPriceCents ?? DEFAULT_GAS_PRICE_CENTS) / 100).toFixed(2),
    chargedAt: timestampToDatetimeLocal(session.chargedAt),
    notes: session.notes ?? '',
    odometerStr: `${session.odometer ?? ''}`
  };

  return form;
}

export function toSessionInput(form: SessionFormData): CreateSessionInput {
  const input = {
    vehicleId: form.vehicleId,
    locationId: form.locationId,
    energyKwh: +form.energyKwh,
    ratePerKwh: +form.ratePerKwh,
    gasPriceCents: form.gasPriceStr ? Math.round(+form.gasPriceStr * 100) : undefined,
    chargedAt: datetimeLocalToTimestamp(form.chargedAt),
    notes: form.notes.trim() || undefined,
    odometer: form.odometerStr ? Math.round(+form.odometerStr) : undefined
  };

  return input;
}

// Picking a location also fills in its default rate
export function getLocationChange(
  locationId: string,
  locations: LocationRecord[]
): Partial<SessionFormData> {
  const location = locations.find((l) => l.id === locationId);
  const change = location
    ? { locationId, ratePerKwh: toDecimalInput(location.defaultRate) }
    : { locationId };

  return change;
}

export function datetimeLocalToTimestamp(datetimeStr: string): number {
  const timestamp = new Date(datetimeStr).getTime();

  return timestamp;
}

export function calculateCostCents(energyKwh: number, ratePerKwh: number): number {
  const costCents = Math.round(energyKwh * ratePerKwh * 100);

  return costCents;
}

export function getDefaultDateTime(): string {
  const defaultDateTime = timestampToDatetimeLocal(Date.now());

  return defaultDateTime;
}

// Pads to two decimals but never rounds, since saving a rounded rate would change the session's cost
export function toDecimalInput(value: number): string {
  const padded = value.toFixed(2);
  const decimalInput = +padded === value ? padded : `${value}`;

  return decimalInput;
}
