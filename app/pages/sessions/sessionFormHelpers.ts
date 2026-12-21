import { timestampToDatetimeLocal } from '../../utilities/dateUtils';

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
