export type UserPreferences = {
  lastVehicleId?: string;
  lastLocationId?: string;
  recentSessionsLimit: number;
  // Opt-out for the chat assistant; off means it never renders, so nothing is sent
  assistantIsEnabled: boolean;
  sessionsFilterTimeRange?: string;
  sessionsFilterVehicleId?: string;
  sessionsFilterLocationId?: string;
  sessionsFilterIsOpen?: boolean;
  dashboardFilterTimeRange?: string;
  dashboardFilterVehicleId?: string;
  dashboardFilterLocationId?: string;
  dashboardFilterIsOpen?: boolean;
  maintenanceFilterVehicleId?: string;
};
