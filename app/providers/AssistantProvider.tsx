import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import type { Turn } from '../../shared/assistant-types';
import { MAX_MESSAGE_CHARS } from '../../shared/assistant-tools';
import { ASSISTANT_DEFAULT_ERROR_NOTICE, DEFAULT_GAS_PRICE_CENTS } from '../constants';
import { AssistantContext } from '../contexts/AssistantContext';
import type { ChargingSessionRecord } from '../data/data-types';
import {
  buildAssistantRequest,
  createFailedReply,
  createMessage,
  toAssistantReply,
  toHistory
} from '../helpers/assistantHelpers';
import { readPreferences } from '../helpers/preferenceHelpers';
import { buildSessionContext, resolveProposal } from '../helpers/sessionAssistantHelpers';
import { useImmerState } from '../hooks/useImmerState';
import { useVehiclesAndLocations } from '../hooks/useVehiclesAndLocations';
import { useSaveAssistantSession } from '../hooks/useSaveAssistantSession';
import { useSettings } from '../hooks/useSettings';
import type {
  AssistantData,
  AssistantMessage,
  AssistantPanelSize,
  AssistantReply
} from '../types/assistant-types';
import { postAssistantMessage } from '../utilities/assistantClient';

type AssistantProviderProps = {
  children: ReactNode;
};

type AssistantState = {
  messages: AssistantMessage[];
  isOpen: boolean;
  panelSize: AssistantPanelSize;
  isSending: boolean;
  // A disabled assistant stays hidden until the page reloads, so this is never stored
  isDisabled: boolean;
};

const INITIAL_STATE: AssistantState = {
  messages: [],
  isOpen: false,
  panelSize: 'half',
  isSending: false,
  isDisabled: false
};

// Owns the one conversation, which lasts across pages until the user starts a new one
export function AssistantProvider(props: AssistantProviderProps) {
  const [state, setState] = useImmerState<AssistantState>(INITIAL_STATE);
  // Bumped on a new conversation, so a reply to the old one is dropped
  const conversationRef = useRef(0);
  // Guards a double send in the same render, before isSending reaches the closure
  const isSendingRef = useRef(false);
  const { activeVehicles, activeLocations } = useVehiclesAndLocations();
  const { getSettings } = useSettings();
  const saveSession = useSaveAssistantSession();

  // Preferences and settings are read on each send, since this provider outlives the pages that change them
  const loadData = useCallback(
    async (sessions: ChargingSessionRecord[]): Promise<AssistantData> => {
      const settings = await getSettings();

      return {
        vehicles: activeVehicles,
        locations: activeLocations,
        sessions,
        preferences: readPreferences(),
        // == null because a gas price of 0 is a real value
        defaultGasPriceCents:
          settings.success && settings.data?.gasPriceCents != null
            ? settings.data.gasPriceCents
            : DEFAULT_GAS_PRICE_CENTS,
        dateTimePrefs: settings.success
          ? { dateFormat: settings.data?.dateFormat, timeFormat: settings.data?.timeFormat }
          : undefined
      };
    },
    [activeVehicles, activeLocations, getSettings]
  );

  const requestReply = useCallback(
    async (
      message: string,
      history: Turn[],
      sessionsInView: ChargingSessionRecord[]
    ): Promise<AssistantReply> => {
      const data = await loadData(sessionsInView);
      const context = buildSessionContext(
        data,
        Date.now(),
        Intl.DateTimeFormat().resolvedOptions().timeZone
      );
      const result = await postAssistantMessage(buildAssistantRequest(message, history, context));

      // The Worker only sends a sessions tool to the sessions area, so any other tool is a bad
      // response
      return toAssistantReply(result, (call) =>
        call.tool === 'proposeSession'
          ? resolveProposal(call.args, data, Date.now())
          : createMessage('notice', ASSISTANT_DEFAULT_ERROR_NOTICE)
      );
    },
    [loadData]
  );

  const send = useCallback(
    async (msg: string, sessionsInView: ChargingSessionRecord[]) => {
      const message = msg.trim();

      if (isSendingRef.current || !message || message.length > MAX_MESSAGE_CHARS) {
        return;
      }

      const conversation = conversationRef.current;
      const history = toHistory(state.messages);
      isSendingRef.current = true;

      setState((draft) => {
        draft.isSending = true;
        draft.messages.push(createMessage('user', message));
      });

      // An unexpected throw still ends the send with a notice, so the input never stays locked
      const reply = await requestReply(message, history, sessionsInView).catch((error) => {
        console.error('Assistant send failed:', error);
        return createFailedReply();
      });

      if (conversation !== conversationRef.current) {
        return;
      }

      isSendingRef.current = false;

      setState((draft) => {
        draft.isSending = false;
        draft.isDisabled = draft.isDisabled || reply.isDisabled;

        // One pending card at a time, so a revised proposal cannot be approved alongside the one it revises
        if (reply.message?.card) {
          draft.messages
            .filter((earlier) => earlier.cardState === 'pending')
            .forEach((earlier) => {
              earlier.cardState = 'replaced';
            });
        }

        if (reply.message) {
          draft.messages.push(reply.message);
        }
      });
    },
    [state.messages, setState, requestReply]
  );

  const approve = useCallback(
    async (messageId: string) => {
      const card = state.messages.find((candidate) => candidate.id === messageId)?.card;

      if (!card) {
        return;
      }

      const result = await saveSession(card);

      // On failure the error toast is already showing, so the card stays open to retry
      if (!result.success) {
        return;
      }

      setState((draft) => {
        const approved = draft.messages.find((candidate) => candidate.id === messageId);

        if (approved) {
          approved.cardState = 'approved';
        }
      });
    },
    [state.messages, setState, saveSession]
  );

  const discard = useCallback(
    (messageId: string) => {
      setState((draft) => {
        const discarded = draft.messages.find((candidate) => candidate.id === messageId);

        if (discarded) {
          discarded.cardState = 'discarded';
        }
      });
    },
    [setState]
  );

  const newConversation = useCallback(() => {
    conversationRef.current += 1;
    isSendingRef.current = false;

    setState((draft) => {
      draft.messages = [];
      draft.isSending = false;
    });
  }, [setState]);

  const open = useCallback(() => {
    setState((draft) => {
      draft.isOpen = true;
      draft.panelSize = 'half';
    });
  }, [setState]);

  const close = useCallback(() => {
    setState((draft) => {
      draft.isOpen = false;
    });
  }, [setState]);

  const togglePanelSize = useCallback(() => {
    setState((draft) => {
      draft.panelSize = draft.panelSize === 'half' ? 'full' : 'half';
    });
  }, [setState]);

  const value = useMemo(
    () => ({
      messages: state.messages,
      isOpen: state.isOpen,
      panelSize: state.panelSize,
      isSending: state.isSending,
      isDisabled: state.isDisabled,
      open,
      close,
      togglePanelSize,
      newConversation,
      send,
      approve,
      discard
    }),
    [state, open, close, togglePanelSize, newConversation, send, approve, discard]
  );

  return <AssistantContext.Provider value={value}>{props.children}</AssistantContext.Provider>;
}
