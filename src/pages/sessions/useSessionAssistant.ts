import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ToolResult } from '../../../shared/assistant-contracts';
import type { ChargingSessionRecord, LocationRecord, VehicleRecord } from '../../data/data-types';
import { ChargingSessionRecordSchema } from '../../data/schemas';
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat';
import { useAssistantScope } from '../../hooks/useAssistantScope';
import { useLocations } from '../../hooks/useLocations';
import { useSessions } from '../../hooks/useSessions';
import { useToast } from '../../hooks/useToast';
import { useUserPreferences } from '../../hooks/useUserPreferences';
import { useVehicles } from '../../hooks/useVehicles';
import type { ApprovalCard, AssistantScope } from '../../types/assistant-types';
import type { Result } from '../../types/shared-types';
import { failure, success } from '../../utilities/resultUtils';
import type { SessionFormData } from './session-types';
import {
  buildSessionContext,
  resolveSessionProposal,
  runFindSessions,
  toCreateSessionInput,
  toProposalOutcome,
  toSessionFormPatch,
  type HandleMap,
  type ResolveContext
} from './sessionAssistantHelpers';

type UseSessionAssistantOptions = {
  mode: AssistantScope['mode'];
  sessionId?: string;
  patchForm?: (patch: Partial<SessionFormData>) => void;
  onSaved?: () => void;
  clock?: () => number;
  timeZone?: string;
};

type LoadedData = {
  vehicles: VehicleRecord[];
  locations: LocationRecord[];
  editing?: ChargingSessionRecord;
  isLoaded: boolean;
};

const SESSION_INPUT_SCHEMA = ChargingSessionRecordSchema.omit({ id: true, costCents: true });

export function useSessionAssistant(options: UseSessionAssistantOptions) {
  const {
    mode,
    sessionId,
    patchForm,
    onSaved,
    clock = Date.now,
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  } = options;

  const navigate = useNavigate();
  const { showToast } = useToast();
  const { getVehicleList } = useVehicles();
  const { getLocationList } = useLocations();
  const { getSession, getSessionList, createSession, updateSession } = useSessions();
  const { preferences, updatePreferences } = useUserPreferences();
  const { prefs: dateTimePrefs } = useDateTimeFormat();
  const [data, setData] = useState<LoadedData>({ vehicles: [], locations: [], isLoaded: false });
  // Both live for the conversation only: handles the model was given and sessions it looked up
  const handlesRef = useRef<HandleMap>(new Map());
  const seenSessionsRef = useRef<ReadonlyMap<string, ChargingSessionRecord>>(new Map());

  // Scope callbacks read the latest values from here, so the scope itself stays stable
  const latestRef = useRef({
    data,
    preferences,
    updatePreferences,
    dateTimePrefs,
    patchForm,
    onSaved,
    showToast,
    navigate,
    getSessionList,
    createSession,
    updateSession
  });

  useEffect(() => {
    latestRef.current = {
      data,
      preferences,
      updatePreferences,
      dateTimePrefs,
      patchForm,
      onSaved,
      showToast,
      navigate,
      getSessionList,
      createSession,
      updateSession
    };
  });

  useEffect(() => {
    let isCancelled = false;

    const load = async () => {
      const [vehicles, locations, editing] = await Promise.all([
        getVehicleList(),
        getLocationList(),
        mode === 'edit' && sessionId ? getSession(sessionId) : Promise.resolve(success(undefined))
      ]);

      if (isCancelled || !vehicles.success || !locations.success || !editing.success) {
        return;
      }

      setData({
        vehicles: vehicles.data,
        locations: locations.data,
        editing: editing.data,
        isLoaded: mode !== 'edit' || !!editing.data
      });
    };

    load();

    return () => {
      isCancelled = true;
    };
  }, [mode, sessionId, getVehicleList, getLocationList, getSession]);

  // The assistant cannot add anything without a vehicle and a location to attach it to
  const isReady = data.isLoaded && data.vehicles.length > 0 && data.locations.length > 0;

  const scope = useMemo<AssistantScope | undefined>(() => {
    if (!isReady) {
      return undefined;
    }

    const buildResolveContext = (): ResolveContext => {
      const latest = latestRef.current;

      return {
        mode,
        handles: handlesRef.current,
        vehicles: latest.data.vehicles,
        locations: latest.data.locations,
        preferences: latest.preferences,
        editing: latest.data.editing,
        sessions: seenSessionsRef.current,
        now: clock(),
        dateTimePrefs: latest.dateTimePrefs
      };
    };

    const buildContext: AssistantScope['buildContext'] = () => {
      const { data: latest } = latestRef.current;
      const built = buildSessionContext(
        {
          mode,
          vehicles: latest.vehicles,
          locations: latest.locations,
          editing: latest.editing,
          handles: handlesRef.current
        },
        clock(),
        timeZone
      );

      handlesRef.current = built.handles;

      return built.context;
    };

    const runTool: AssistantScope['runTool'] = async (call): Promise<Result<ToolResult>> => {
      if (call.tool !== 'findSessions') {
        return failure('Unknown tool');
      }

      const latest = latestRef.current;
      const found = await runFindSessions(call.args, {
        getSessionList: latest.getSessionList,
        handles: handlesRef.current,
        vehicles: latest.data.vehicles,
        locations: latest.data.locations
      });

      if (!found.success) {
        return found;
      }

      handlesRef.current = found.data.handles;
      seenSessionsRef.current = new Map([
        ...seenSessionsRef.current,
        ...found.data.sessions.map((session): [string, ChargingSessionRecord] => [
          session.id,
          session
        ])
      ]);

      return success({ callId: call.callId, result: found.data.summaries });
    };

    const onProposal: AssistantScope['onProposal'] = (proposal) => {
      const context = buildResolveContext();
      const resolution = resolveSessionProposal(proposal.args, context);

      if (resolution.kind === 'resolved' && mode !== 'list') {
        latestRef.current.patchForm?.(toSessionFormPatch(resolution.session, resolution.provided));
      }

      return toProposalOutcome(resolution, context);
    };

    const approve: AssistantScope['approve'] = async (card) => {
      const latest = latestRef.current;
      const input = SESSION_INPUT_SCHEMA.safeParse(toCreateSessionInput(card.session));

      if (!input.success) {
        latest.showToast({ message: 'Those session details are not valid', variant: 'error' });
        return failure('Invalid session details');
      }

      const updateId = card.action === 'update' ? card.session.sessionId : undefined;
      const result = updateId
        ? await latest.updateSession(updateId, input.data)
        : await latest.createSession(input.data);

      if (!result.success) {
        latest.showToast({ message: `Failed to save session: ${result.error}`, variant: 'error' });
        return failure(result.error);
      }

      latest.updatePreferences({
        lastVehicleId: card.session.vehicleId,
        lastLocationId: card.session.locationId
      });
      latest.showToast({
        message: updateId ? 'Session updated' : 'Session added',
        variant: 'success'
      });
      latest.onSaved?.();

      return success();
    };

    const openInForm = (card: ApprovalCard) => {
      const editId = card.action === 'update' ? card.session.sessionId : undefined;

      // Replaces the entry the open panel pushed, so Back does not land on a panel that is gone
      latestRef.current.navigate(editId ? `/sessions/${editId}/edit` : '/sessions/add', {
        replace: true,
        state: { assistantDraft: card.session }
      });
    };

    return {
      area: 'sessions',
      mode,
      sessionId,
      buildContext,
      runTool,
      onProposal,
      approve,
      openInForm
    };
  }, [isReady, mode, sessionId, clock, timeZone]);

  useAssistantScope(scope);
}
