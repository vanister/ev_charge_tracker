import { timestampToDatetimeLocal } from '../../utilities/dateUtils';
import type { SessionFormData } from './session-types';

export function datetimeLocalToTimestamp(datetimeStr: string): number {
  return new Date(datetimeStr).getTime();
}

export function calculateCostCents(energyKwh: number, ratePerKwh: number): number {
  return Math.round(energyKwh * ratePerKwh * 100);
}

export function getDefaultDateTime(): string {
  return timestampToDatetimeLocal(Date.now());
}

// Mirrors the manual edits: a typed rate sticks, while a new location brings its default rate back
export function resolveHasManualRate(patch: Partial<SessionFormData>, current: boolean): boolean {
  if ('ratePerKwh' in patch) {
    return true;
  }

  return 'locationId' in patch ? false : current;
}
