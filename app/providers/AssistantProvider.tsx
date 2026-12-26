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
  AssistantReply,
  ClientAssistantArea,
  SessionProposal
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

  // One round trip, with onReply settling whatever started it
  const runRequest = useCallback(
    async (
      area: AssistantArea,
      request: () => Promise<AssistantReply>,
      onReply?: (messages: AssistantMessage[], reply: AssistantReply) => void
    ) => {
      const conversation = conversationRef.current[area];
      isSendingRef.current = true;

      setState((draft) => {
        draft.isSending = true;
      });

      // An unexpected throw still ends the send with a notice, so the input never stays locked
      const reply = await request().catch((error) => {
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
        onReply?.(draft.conversations[area], reply);

        // One pending card at a time, so a revised proposal cannot be approved alongside the one it revises
        if (reply.message?.card?.type === 'proposal') {
          replacePending(draft.conversations[area]);
        }

        if (reply.message) {
          draft.conversations[area].push(reply.message);
        }
      });
    },
    [setState]
  );

  const send = useCallback(
    async (msg: string, assistantArea: ClientAssistantArea) => {
      const { area, requestReply } = assistantArea;
      const message = msg.trim();

      if (isSendingRef.current || !message || message.length > MAX_MESSAGE_CHARS) {
        return;
      }

      const history = toHistory(state.conversations[area]);

      setState((draft) => {
        // Approving an earlier lookup now would put its answer after this message
        replacePending(
          draft.conversations[area].filter((earlier) => earlier.card?.type === 'lookup')
        );
        draft.conversations[area].push(createMessage('user', message));
      });

      await runRequest(area, () => requestReply(message, history));
    },
    [state.conversations, setState, runRequest]
  );

  const approveLookup = useCallback(
    async (messageId: string, assistantArea: ClientAssistantArea) => {
      const { area, answerLookup } = assistantArea;
      const messages = state.conversations[area];
      const index = messages.findIndex((candidate) => candidate.id === messageId);
      const card = messages[index]?.card;
      const question = messages
        .slice(0, index)
        .reverse()
        .find(({ role }) => role === 'user');
      const lookup =
        card?.type === 'lookup' && card.state === 'pending' ? card.findSessions : undefined;

      if (isSendingRef.current || !lookup || !question) {
        return;
      }

      const history = toHistory(messages.slice(0, messages.indexOf(question)));

      await runRequest(
        area,
        () => answerLookup(question.text, history, lookup),
        (conversation, reply) => {
          const approved = conversation.find((candidate) => candidate.id === messageId);

          // A failed follow-up leaves the card open to approve again
          if (
            approved?.card?.type !== 'lookup' ||
            !reply.message ||
            reply.message.role === 'notice'
          ) {
            return;
          }

          approved.card.state = 'approved';
          approved.card.matched = reply.matched;
        }
      );
    },
    [state.conversations, runRequest]
  );

  const approveProposal = useCallback(
    async (messageId: string, proposal: SessionProposal, area: AssistantArea) => {
      const result = await saveSession(proposal);

      // On failure the error toast is already showing, so the card stays open to retry
      if (!result.success) {
        return;
      }

      setState((draft) => {
        const approved = draft.conversations[area].find((candidate) => candidate.id === messageId);

        if (approved?.card) {
          approved.card.state = 'approved';
        }
      });
    },
    [setState, saveSession]
  );

  const approve = useCallback(
    async (messageId: string, assistantArea: ClientAssistantArea) => {
      const { area } = assistantArea;
      const card = state.conversations[area].find((candidate) => candidate.id === messageId)?.card;

      if (card?.type === 'proposal') {
        await approveProposal(messageId, card.proposal, area);
      }

      if (card?.type === 'lookup') {
        await approveLookup(messageId, assistantArea);
      }
    },
    [state.conversations, approveProposal, approveLookup]
  );

  const discard = useCallback(
    (messageId: string) => {
      setState((draft) => {
        const discarded = draft.conversations[draft.activeArea].find(
          (candidate) => candidate.id === messageId
        );

        if (discarded?.card) {
          discarded.card.state = 'discarded';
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

function replacePending(messages: AssistantMessage[]) {
  messages
    .flatMap(({ card }) => (card?.state === 'pending' ? [card] : []))
    .forEach((card) => {
      card.state = 'replaced';
    });
}
