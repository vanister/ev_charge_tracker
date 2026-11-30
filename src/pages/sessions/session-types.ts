import type { ChargingSessionRecord } from '../../data/data-types';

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

// Cost is derived from energy and rate on save
export type CreateSessionInput = Omit<ChargingSessionRecord, 'id' | 'costCents'>;
