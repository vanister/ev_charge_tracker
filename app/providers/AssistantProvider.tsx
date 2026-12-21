import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import type { AssistantArea } from '../../shared/assistant-types';
import { MAX_MESSAGE_CHARS } from '../../shared/assistant-tools';
import { AssistantContext } from '../contexts/AssistantContext';
import { createFailedReply, createMessage, toHistory } from '../helpers/assistantHelpers';
import { useImmerState } from '../hooks/useImmerState';
import { useSaveAssistantSession } from '../hooks/useSaveAssistantSession';
import type {
  AssistantMessage,
  AssistantPanelSize,
  ClientAssistantArea
} from '../types/assistant-types';

type AssistantProviderProps = {
  children: ReactNode;
};

type AssistantState = {
  conversations: Record<AssistantArea, AssistantMessage[]>;
  activeArea: AssistantArea;
  isOpen: boolean;
  panelSize: AssistantPanelSize;
  isSending: boolean;
  // A disabled assistant stays hidden until the page reloads, so this is never stored
  isDisabled: boolean;
};

const INITIAL_STATE: AssistantState = {
  conversations: { sessions: [] },
  activeArea: 'sessions',
  isOpen: false,
  panelSize: 'half',
  isSending: false,
  isDisabled: false
};

// Owns one conversation per area, which lasts across pages until the user starts a new one
export function AssistantProvider(props: AssistantProviderProps) {
  const [state, setState] = useImmerState<AssistantState>(INITIAL_STATE);
  // Bumped per area on a new conversation, so a reply to the old one is dropped
  const conversationRef = useRef<Record<AssistantArea, number>>({ sessions: 0 });
  // Guards a double send in the same render, before isSending reaches the closure
  const isSendingRef = useRef(false);
  const saveSession = useSaveAssistantSession();

  const send = useCallback(
    async (msg: string, assistantArea: ClientAssistantArea) => {
      const { area, requestReply } = assistantArea;
      const message = msg.trim();

      if (isSendingRef.current || !message || message.length > MAX_MESSAGE_CHARS) {
        return;
      }

      const conversation = conversationRef.current[area];
      const history = toHistory(state.conversations[area]);
      isSendingRef.current = true;

      setState((draft) => {
        draft.isSending = true;
        draft.conversations[area].push(createMessage('user', message));
      });

      // An unexpected throw still ends the send with a notice, so the input never stays locked
      const reply = await requestReply(message, history).catch((error) => {
        console.error('Assistant send failed:', error);
        const failedReply = createFailedReply();

        return failedReply;
      });

      if (conversation !== conversationRef.current[area]) {
        return;
      }

      isSendingRef.current = false;

      setState((draft) => {
        draft.isSending = false;
        draft.isDisabled = draft.isDisabled || reply.isDisabled;

        // One pending card at a time, so a revised proposal cannot be approved alongside the one it revises
        if (reply.message?.card) {
          draft.conversations[area]
            .filter((earlier) => earlier.cardState === 'pending')
            .forEach((earlier) => {
              earlier.cardState = 'replaced';
            });
        }

        if (reply.message) {
          draft.conversations[area].push(reply.message);
        }
      });
    },
    [state.conversations, setState]
  );

  const approve = useCallback(
    async (messageId: string) => {
      // Captured now, since the user may switch pages while the save runs
      const { activeArea } = state;
      const card = state.conversations[activeArea].find(
        (candidate) => candidate.id === messageId
      )?.card;

      if (!card) {
        return;
      }

      const result = await saveSession(card);

      // On failure the error toast is already showing, so the card stays open to retry
      if (!result.success) {
        return;
      }

      setState((draft) => {
        const approved = draft.conversations[activeArea].find(
          (candidate) => candidate.id === messageId
        );

        if (approved) {
          approved.cardState = 'approved';
        }
      });
    },
    [state, setState, saveSession]
  );

  const discard = useCallback(
    (messageId: string) => {
      setState((draft) => {
        const discarded = draft.conversations[draft.activeArea].find(
          (candidate) => candidate.id === messageId
        );

        if (discarded) {
          discarded.cardState = 'discarded';
        }
      });
    },
    [setState]
  );

  const newConversation = useCallback(() => {
    const { activeArea } = state;

    conversationRef.current[activeArea] += 1;
    isSendingRef.current = false;

    setState((draft) => {
      draft.conversations[activeArea] = [];
      draft.isSending = false;
    });
  }, [state, setState]);

  // Each page opens on its own conversation, so leaving a page closes the panel
  const activate = useCallback(
    (area: AssistantArea) => {
      setState((draft) => {
        if (area === draft.activeArea) {
          return;
        }

        draft.activeArea = area;
        draft.isOpen = false;
      });
    },
    [setState]
  );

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
      messages: state.conversations[state.activeArea],
      activeArea: state.activeArea,
      isOpen: state.isOpen,
      panelSize: state.panelSize,
      isSending: state.isSending,
      isDisabled: state.isDisabled,
      open,
      close,
      togglePanelSize,
      newConversation,
      activate,
      send,
      approve,
      discard
    }),
    [state, open, close, togglePanelSize, newConversation, activate, send, approve, discard]
  );

  return <AssistantContext.Provider value={value}>{props.children}</AssistantContext.Provider>;
}
