import type {
  ChargingSessionRecord,
  LocationRecord,
  VehicleRecord
} from '../../app/data/data-types';

// Cut from a redacted backup Pigeon provided: its vehicle, locations and last 31 days of sessions
export const BACKUP_NOW = 1798001331383;

export const BACKUP_VEHICLES: VehicleRecord[] = [
  {
    id: 'f10c3a0e-ddac-41fa-ba61-ceee0fcb21f7',
    name: 'Red Stallion',
    make: 'Ford',
    model: 'Mustang Mach-E',
    year: 2022,
    trim: 'Premium Extended Range AWD',
    batteryCapacity: 91,
    range: 290,
    icon: '🚗',
    createdAt: 1772753801190,
    isActive: 1
  }
];

export const BACKUP_LOCATIONS: LocationRecord[] = [
  {
    id: '173a87ac-a585-489b-9c6f-cc1795f6004a',
    name: 'Home',
    icon: 'home',
    color: '#3b82f6',
    defaultRate: 0.42,
    createdAt: 1772706226473,
    isActive: 1,
    order: 0
  },
  {
    id: '2029dd2d-cd98-44c3-80da-a65a038cfe9e',
    name: 'DC Fast Charger',
    icon: 'zap',
    color: '#fb923c',
    defaultRate: 0.32,
    createdAt: 1772706226473,
    isActive: 1,
    order: 1
  },
  {
    id: '324e99a7-7579-42f9-9097-613cb55f2c1f',
    name: 'Work',
    icon: 'building',
    color: '#64748b',
    defaultRate: 0.17,
    createdAt: 1772706226473,
    isActive: 1,
    order: 3
  },
  {
    id: 'aff62986-de8b-4294-8806-bd033b7e4d46',
    name: 'Other',
    icon: 'map-pin',
    color: '#c084fc',
    defaultRate: 0,
    createdAt: 1772706226473,
    isActive: 1,
    order: 2
  }
];

// Newest first, as the sessions list shows them
export const BACKUP_SESSIONS: ChargingSessionRecord[] = [
  {
    vehicleId: 'f10c3a0e-ddac-41fa-ba61-ceee0fcb21f7',
    locationId: '173a87ac-a585-489b-9c6f-cc1795f6004a',
    energyKwh: 27.4,
    ratePerKwh: 0.42,
    chargedAt: 1797870540000,
    odometer: 44744,
    gasPriceCents: 400,
    id: 'e626e333-1781-45df-9e4b-4ad904a54dea',
    costCents: 1151
  },
  {
    vehicleId: 'f10c3a0e-ddac-41fa-ba61-ceee0fcb21f7',
    locationId: '173a87ac-a585-489b-9c6f-cc1795f6004a',
    energyKwh: 27.7,
    ratePerKwh: 0.42,
    chargedAt: 1797816594265,
    odometer: 44744,
    gasPriceCents: 400,
    id: 'fa8bbfdc-45c7-4142-aa5b-5a99ddeadeca',
    costCents: 1163
  },
  {
    vehicleId: 'f10c3a0e-ddac-41fa-ba61-ceee0fcb21f7',
    locationId: 'aff62986-de8b-4294-8806-bd033b7e4d46',
    energyKwh: 5,
    ratePerKwh: 0,
    chargedAt: 1797715800000,
    odometer: 44705,
    gasPriceCents: 400,
    id: '7e902bf9-6f40-4c52-a5f4-a824a48e0c99',
    costCents: 0
  },
  {
    vehicleId: 'f10c3a0e-ddac-41fa-ba61-ceee0fcb21f7',
    locationId: 'aff62986-de8b-4294-8806-bd033b7e4d46',
    energyKwh: 12,
    ratePerKwh: 0,
    chargedAt: 1797703200000,
    odometer: 44700,
    gasPriceCents: 400,
    id: '83c68a25-7990-4675-9adc-9b2fc13edd63',
    costCents: 0
  },
  {
    vehicleId: 'f10c3a0e-ddac-41fa-ba61-ceee0fcb21f7',
    locationId: '173a87ac-a585-489b-9c6f-cc1795f6004a',
    energyKwh: 59.6,
    ratePerKwh: 0.42,
    chargedAt: 1796999580000,
    odometer: 44615,
    gasPriceCents: 400,
    id: '56e1df2f-4a76-4159-939e-1b2058225482',
    costCents: 2503
  },
  {
    vehicleId: 'f10c3a0e-ddac-41fa-ba61-ceee0fcb21f7',
    locationId: '173a87ac-a585-489b-9c6f-cc1795f6004a',
    energyKwh: 42,
    ratePerKwh: 0.42,
    chargedAt: 1796509320000,
    odometer: 44500,
    gasPriceCents: 419,
    id: '6c576fa8-a5e1-469f-a52d-4faa5ef12101',
    costCents: 1764
  },
  {
    vehicleId: 'f10c3a0e-ddac-41fa-ba61-ceee0fcb21f7',
    locationId: '173a87ac-a585-489b-9c6f-cc1795f6004a',
    energyKwh: 22.5,
    ratePerKwh: 0.42,
    chargedAt: 1796054400000,
    odometer: 44400,
    gasPriceCents: 419,
    id: '1d80536c-5f78-4ee7-962f-e4667ba18727',
    costCents: 945
  },
  {
    vehicleId: 'f10c3a0e-ddac-41fa-ba61-ceee0fcb21f7',
    locationId: '173a87ac-a585-489b-9c6f-cc1795f6004a',
    energyKwh: 40.9,
    ratePerKwh: 0.42,
    gasPriceCents: 419,
    chargedAt: 1795813500000,
    odometer: 44381,
    id: 'abf1e2a7-0533-4e15-a9a2-9f6082f0c574',
    costCents: 1718
  },
  {
    vehicleId: 'f10c3a0e-ddac-41fa-ba61-ceee0fcb21f7',
    locationId: '173a87ac-a585-489b-9c6f-cc1795f6004a',
    energyKwh: 65.1,
    ratePerKwh: 0.42,
    gasPriceCents: 419,
    chargedAt: 1795714200000,
    odometer: 44208,
    id: '4ec06781-fec3-49a6-b324-0d2b132ce150',
    costCents: 2734
  }
];
