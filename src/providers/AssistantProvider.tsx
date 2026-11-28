import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import type { Turn } from '../../shared/assistant-contracts';
import { MAX_MESSAGE_CHARS } from '../../shared/assistant-tools';
import { AssistantContext, type AssistantScope } from '../contexts/AssistantContext';
import {
  appendExchange,
  buildAssistantRequest,
  createMessage,
  toAssistantReply
} from '../helpers/assistantHelpers';
import { useImmerState } from '../hooks/useImmerState';
import type { AssistantMessage, AssistantPanelSize } from '../types/assistant-types';
import { postAssistantMessage } from '../utilities/assistantClient';

type AssistantProviderProps = {
  children: ReactNode;
};

type AssistantState = {
  scope: AssistantScope | undefined;
  messages: AssistantMessage[];
  history: Turn[];
  isOpen: boolean;
  panelSize: AssistantPanelSize;
  isSending: boolean;
  // A disabled assistant stays hidden until the page reloads, so this is never stored
  isDisabled: boolean;
};

const INITIAL_STATE: AssistantState = {
  scope: undefined,
  messages: [],
  history: [],
  isOpen: false,
  panelSize: 'half',
  isSending: false,
  isDisabled: false
};

export function AssistantProvider(props: AssistantProviderProps) {
  const [state, setState] = useImmerState<AssistantState>(INITIAL_STATE);
  // Bumped whenever the conversation starts over, so a reply to an old conversation is dropped
  const conversationRef = useRef(0);
  // Guards a double send in the same render, before isSending reaches the closure
  const isSendingRef = useRef(false);

  const startConversation = useCallback((draft: AssistantState) => {
    conversationRef.current += 1;
    isSendingRef.current = false;
    draft.messages = [];
    draft.history = [];
    draft.isSending = false;
  }, []);

  const registerScope = useCallback(
    (scope: AssistantScope) => {
      setState((draft) => {
        // A conversation belongs to one area and mode, so a different page starts it over
        if (draft.scope?.area !== scope.area || draft.scope?.mode !== scope.mode) {
          startConversation(draft);
        }

        draft.scope = scope;
      });
    },
    [setState, startConversation]
  );

  const clearScope = useCallback(() => {
    setState((draft) => {
      startConversation(draft);
      draft.scope = undefined;
      draft.isOpen = false;
    });
  }, [setState, startConversation]);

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

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      const { scope, history } = state;

      if (!scope || isSendingRef.current || !message || message.length > MAX_MESSAGE_CHARS) {
        return;
      }

      const conversation = conversationRef.current;
      isSendingRef.current = true;

      setState((draft) => {
        draft.isSending = true;
        draft.messages.push(createMessage('user', message));
      });

      const result = await postAssistantMessage(buildAssistantRequest(scope, message, history));

      if (conversation !== conversationRef.current) {
        return;
      }

      const reply = toAssistantReply(result, scope);
      isSendingRef.current = false;

      setState((draft) => {
        draft.isSending = false;
        draft.isDisabled = draft.isDisabled || reply.isDisabled;
        draft.panelSize = reply.shouldShrinkPanel ? 'half' : draft.panelSize;

        if (reply.message) {
          draft.messages.push(reply.message);
        }

        if (reply.assistantTurn) {
          draft.history = appendExchange(draft.history, message, reply.assistantTurn);
        }
      });
    },
    [state, setState]
  );

  const approve = useCallback(
    async (messageId: string) => {
      const card = state.messages.find((candidate) => candidate.id === messageId)?.card;

      if (!state.scope || !card) {
        return;
      }

      const result = await state.scope.approve(card);

      // On failure the scope has already shown the error, so the card stays open to retry
      if (!result.success) {
        return;
      }

      setState((draft) => {
        const saved = draft.messages.find((candidate) => candidate.id === messageId);

        if (saved) {
          saved.cardState = 'saved';
        }
      });
    },
    [state, setState]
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

  const openInForm = useCallback(
    (messageId: string) => {
      const card = state.messages.find((candidate) => candidate.id === messageId)?.card;

      if (card) {
        state.scope?.openInForm(card);
      }
    },
    [state]
  );

  const value = useMemo(
    () => ({
      scope: state.scope,
      messages: state.messages,
      isOpen: state.isOpen,
      panelSize: state.panelSize,
      isSending: state.isSending,
      isDisabled: state.isDisabled,
      open,
      close,
      togglePanelSize,
      send,
      approve,
      discard,
      openInForm,
      registerScope,
      clearScope
    }),
    [
      state,
      open,
      close,
      togglePanelSize,
      send,
      approve,
      discard,
      openInForm,
      registerScope,
      clearScope
    ]
  );

  return <AssistantContext.Provider value={value}>{props.children}</AssistantContext.Provider>;
}
