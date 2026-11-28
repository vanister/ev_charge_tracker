import { useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { failure, success } from '../../../shared/resultUtils';
import type { AssistantScope } from '../../contexts/AssistantContext';
import type { ChargingSessionRecord, LocationRecord, VehicleRecord } from '../../data/data-types';
import { ChargingSessionRecordSchema } from '../../data/schemas';
import { useAssistantScope } from '../../hooks/useAssistantScope';
import { useSessions } from '../../hooks/useSessions';
import { useToast } from '../../hooks/useToast';
import type { AssistantMode } from '../../types/assistant-types';
import type { UserPreferences } from '../../types/preference-types';
import type { DateTimeFormatPrefs } from '../../types/shared-types';
import { resolveSessionProposal, toProposalOutcome } from './resolveSessionProposal';
import type { HandleMap, ResolveContext, SessionFormData } from './session-types';
import { buildSessionContext } from './sessionAssistantContext';
import { toCreateSessionInput, toSessionFormPatch } from './sessionAssistantForm';

// Everything the page already loaded is passed in, so the assistant never fetches its own copy
type UseSessionAssistantOptions = {
  mode: AssistantMode;
  vehicles: VehicleRecord[];
  locations: LocationRecord[];
  preferences: UserPreferences;
  updatePreferences: (partial: Partial<UserPreferences>) => void;
  editing?: ChargingSessionRecord;
  dateTimePrefs?: DateTimeFormatPrefs;
  patchForm?: (patch: Partial<SessionFormData>) => void;
  onSaved?: () => void;
  clock?: () => number;
  timeZone?: string;
};

const SESSION_INPUT_SCHEMA = ChargingSessionRecordSchema.omit({ id: true, costCents: true });

export function useSessionAssistant(options: UseSessionAssistantOptions) {
  const {
    mode,
    vehicles,
    locations,
    preferences,
    updatePreferences,
    editing,
    dateTimePrefs,
    patchForm,
    onSaved,
    clock = Date.now,
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  } = options;

  const navigate = useNavigate();
  const { showToast } = useToast();
  const { createSession, updateSession } = useSessions();
  // Handles given to the model live as long as the page, so the same record keeps the same handle
  const handlesRef = useRef<HandleMap>(new Map());

  const scope = useMemo<AssistantScope>(() => {
    // Inactive records are never offered, even on pages that load them for display
    const activeVehicles = vehicles.filter((vehicle) => vehicle.isActive === 1);
    const activeLocations = locations.filter((location) => location.isActive === 1);

    const resolveContext = (): ResolveContext => ({
      mode,
      handles: handlesRef.current,
      vehicles: activeVehicles,
      locations: activeLocations,
      preferences,
      editing,
      now: clock(),
      dateTimePrefs
    });

    return {
      area: 'sessions',
      mode,
      buildContext: () => {
        const built = buildSessionContext(
          {
            mode,
            vehicles: activeVehicles,
            locations: activeLocations,
            editing,
            handles: handlesRef.current
          },
          clock(),
          timeZone
        );

        handlesRef.current = built.handles;

        return built.context;
      },
      onProposal: (args) => {
        const context = resolveContext();
        const resolution = resolveSessionProposal(args, context);

        if (resolution.kind === 'resolved' && mode !== 'list') {
          patchForm?.(toSessionFormPatch(resolution.session, resolution.provided));
        }

        return toProposalOutcome(resolution, context);
      },
      approve: async (card) => {
        const input = SESSION_INPUT_SCHEMA.safeParse(toCreateSessionInput(card.session));

        if (!input.success) {
          showToast({ message: 'Those session details are not valid', variant: 'error' });
          return failure('Invalid session details');
        }

        const updateId = card.action === 'update' ? card.session.sessionId : undefined;
        const result = updateId
          ? await updateSession(updateId, input.data)
          : await createSession(input.data);

        if (!result.success) {
          showToast({ message: `Failed to save session: ${result.error}`, variant: 'error' });
          return failure(result.error);
        }

        updatePreferences({
          lastVehicleId: card.session.vehicleId,
          lastLocationId: card.session.locationId
        });
        showToast({ message: updateId ? 'Session updated' : 'Session added', variant: 'success' });
        onSaved?.();

        return success();
      },
      openInForm: (card) => {
        const editId = card.action === 'update' ? card.session.sessionId : undefined;

        navigate(editId ? `/sessions/${editId}/edit` : '/sessions/add', {
          state: { assistantDraft: card.session }
        });
      }
    };
  }, [
    mode,
    vehicles,
    locations,
    preferences,
    updatePreferences,
    editing,
    dateTimePrefs,
    patchForm,
    onSaved,
    clock,
    timeZone,
    navigate,
    showToast,
    createSession,
    updateSession
  ]);

  useAssistantScope(scope);
}
