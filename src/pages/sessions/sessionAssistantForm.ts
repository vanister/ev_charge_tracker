import { z } from 'zod';
import type { ResolvedSession, SessionField } from '../../types/assistant-types';
import { timestampToDatetimeLocal } from '../../utilities/dateUtils';
import type { SessionFormData } from './session-types';

const assistantDraftSchema = z.object({
  sessionId: z.string().optional(),
  vehicleId: z.string(),
  locationId: z.string(),
  energyKwh: z.number(),
  ratePerKwh: z.number(),
  chargedAt: z.number(),
  notes: z.string().optional()
});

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

// Navigation state survives reloads and can be edited, so it is validated before it reaches the form
export function parseAssistantDraft(state: unknown): ResolvedSession | undefined {
  const draft = (state as { assistantDraft?: unknown } | null)?.assistantDraft;
  const parsed = assistantDraftSchema.safeParse(draft);

  return parsed.success ? parsed.data : undefined;
}
