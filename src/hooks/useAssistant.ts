import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AssistantRequest, Turn } from '../../shared/assistant-contracts';
import { MAX_MESSAGE_CHARS } from '../../shared/assistant-tools';
import { ASSISTANT_DEFAULT_ERROR_NOTICE, ASSISTANT_MAX_FOLLOW_UPS } from '../constants';
import {
  capHistory,
  createEntry,
  getAssistantErrorNotice,
  outcomeToEntry
} from '../helpers/assistantHelpers';
import type {
  AssistantScope,
  TranscriptEntry,
  ToolCallEvent,
  UseAssistantResult
} from '../types/assistant-types';
import { streamAssistant } from '../utilities/assistantClient';
import { useImmerState } from './useImmerState';

type StreamOutcome = { failed: boolean; toolCall?: ToolCallEvent };

export function useAssistant(
  scope: AssistantScope | undefined,
  onDisabled: () => void
): UseAssistantResult {
  const [transcript, setTranscript] = useImmerState<TranscriptEntry[]>([]);
  const [isSending, setIsSending] = useState(false);
  const historyRef = useRef<Turn[]>([]);
  const abortRef = useRef<AbortController | undefined>(undefined);
  const isSendingRef = useRef(false);
  const scopeRef = useRef(scope);
  const onDisabledRef = useRef(onDisabled);
  const scopeKey = scope ? `${scope.area}:${scope.mode}` : '';
  const [activeScopeKey, setActiveScopeKey] = useState(scopeKey);

  useEffect(() => {
    scopeRef.current = scope;
    onDisabledRef.current = onDisabled;
  });

  // A conversation belongs to one area and mode, so a change starts it over
  if (activeScopeKey !== scopeKey) {
    setActiveScopeKey(scopeKey);
    setTranscript([]);
    setIsSending(false);
  }

  const abortRequest = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = undefined;
    isSendingRef.current = false;
  }, []);

  useEffect(() => {
    historyRef.current = [];
    return abortRequest;
  }, [scopeKey, abortRequest]);

  const addEntry = useCallback(
    (entry: TranscriptEntry) => {
      setTranscript((draft) => {
        draft.push(entry);
      });
    },
    [setTranscript]
  );

  const appendText = useCallback(
    (entryId: string, text: string) => {
      setTranscript((draft) => {
        const entry = draft.find((candidate) => candidate.id === entryId);

        if (entry) {
          entry.text += text;
        }
      });
    },
    [setTranscript]
  );

  const setCardState = useCallback(
    (entryId: string, cardState: TranscriptEntry['cardState']) => {
      setTranscript((draft) => {
        const entry = draft.find((candidate) => candidate.id === entryId);

        if (entry) {
          entry.cardState = cardState;
        }
      });
    },
    [setTranscript]
  );

  const pushTurn = useCallback((turn: Turn) => {
    historyRef.current = [...historyRef.current, turn];
  }, []);

  const consumeStream = useCallback(
    async (
      currentScope: AssistantScope,
      request: AssistantRequest,
      signal: AbortSignal
    ): Promise<StreamOutcome> => {
      let textEntryId: string | undefined;
      let pendingText = '';
      let toolCall: ToolCallEvent | undefined;
      let hasTerminalEvent = false;

      // Streamed text joins the history once complete, so turns stay in the order they happened
      const flushText = () => {
        if (pendingText) {
          pushTurn({ role: 'assistant', text: pendingText });
        }

        pendingText = '';
        textEntryId = undefined;
      };

      const addNotice = (text: string | undefined) => {
        if (text) {
          addEntry(createEntry('notice', text));
        }
      };

      for await (const result of streamAssistant(request, fetch, signal)) {
        if (signal.aborted) {
          return { failed: false };
        }

        if (!result.success) {
          flushText();
          addNotice(ASSISTANT_DEFAULT_ERROR_NOTICE);
          return { failed: true };
        }

        const event = result.data;

        if (event.type === 'text_delta') {
          pendingText += event.text;

          if (textEntryId) {
            appendText(textEntryId, event.text);
          } else {
            const entry = createEntry('assistant', event.text);
            textEntryId = entry.id;
            addEntry(entry);
          }
        }

        if (event.type === 'proposal') {
          flushText();

          const entry = outcomeToEntry(currentScope.onProposal(event));
          addEntry(entry);
          pushTurn({ role: 'assistant', text: entry.text });
        }

        if (event.type === 'tool_call') {
          toolCall = event;
          hasTerminalEvent = true;
        }

        if (event.type === 'done') {
          hasTerminalEvent = true;
        }

        if (event.type === 'error') {
          flushText();
          addNotice(getAssistantErrorNotice(event.code));

          if (event.code === 'disabled') {
            onDisabledRef.current();
          }

          return { failed: true };
        }
      }

      // An aborted stream ends without an event, and its late text must not reach a conversation that was reset
      if (signal.aborted) {
        return { failed: false };
      }

      flushText();

      // A stream that closes without done, error or a tool call was cut short, so the reply cannot be trusted as complete
      if (!hasTerminalEvent) {
        addNotice(ASSISTANT_DEFAULT_ERROR_NOTICE);
        return { failed: true };
      }

      return { failed: false, toolCall };
    },
    [addEntry, appendText, pushTurn]
  );

  const buildFollowUp = useCallback(
    async (
      currentScope: AssistantScope,
      toolCall: ToolCallEvent,
      signal: AbortSignal
    ): Promise<AssistantRequest | undefined> => {
      const result = await currentScope.runTool(toolCall);

      if (signal.aborted) {
        return undefined;
      }

      if (!result.success) {
        addEntry(createEntry('notice', ASSISTANT_DEFAULT_ERROR_NOTICE));
        return undefined;
      }

      pushTurn({
        role: 'tool_call',
        callId: toolCall.callId,
        tool: toolCall.tool,
        args: toolCall.args
      });

      // The result travels in toolResult, so the history sent holds only the call
      const request: AssistantRequest = {
        area: currentScope.area,
        history: capHistory(historyRef.current),
        context: currentScope.buildContext(),
        toolResult: result.data
      };

      pushTurn({ role: 'tool_result', callId: toolCall.callId, result: result.data.result });

      return request;
    },
    [addEntry, pushTurn]
  );

  const send = useCallback(
    async (text: string) => {
      const currentScope = scopeRef.current;
      const message = text.trim();

      if (!currentScope || isSendingRef.current || !message || message.length > MAX_MESSAGE_CHARS) {
        return;
      }

      const controller = new AbortController();
      const { signal } = controller;
      abortRef.current = controller;
      isSendingRef.current = true;
      setIsSending(true);

      addEntry(createEntry('user', message));

      let request: AssistantRequest | undefined = {
        area: currentScope.area,
        message,
        history: capHistory(historyRef.current),
        context: currentScope.buildContext()
      };
      const turnsBeforeSend = historyRef.current.length;
      pushTurn({ role: 'user', text: message });

      // A failed send leaves no assistant turn, so its user turn is dropped to keep the history alternating
      const rollBack = () => {
        historyRef.current = historyRef.current.slice(0, turnsBeforeSend);
      };

      try {
        for (let followUps = 0; request; followUps += 1) {
          const outcome = await consumeStream(currentScope, request, signal);

          if (signal.aborted) {
            break;
          }

          if (outcome.failed) {
            rollBack();
            break;
          }

          if (!outcome.toolCall) {
            break;
          }

          if (followUps >= ASSISTANT_MAX_FOLLOW_UPS) {
            addEntry(createEntry('notice', ASSISTANT_DEFAULT_ERROR_NOTICE));
            rollBack();
            break;
          }

          request = await buildFollowUp(currentScope, outcome.toolCall, signal);

          if (!request && !signal.aborted) {
            rollBack();
          }
        }
      } catch {
        if (!signal.aborted) {
          addEntry(createEntry('notice', ASSISTANT_DEFAULT_ERROR_NOTICE));
        }
      } finally {
        // A reset already cleared the sending state for the request it aborted
        if (!signal.aborted) {
          abortRef.current = undefined;
          isSendingRef.current = false;
          setIsSending(false);
        }
      }
    },
    [addEntry, buildFollowUp, consumeStream, pushTurn]
  );

  const approve = useCallback(
    async (entryId: string) => {
      const entry = transcript.find((candidate) => candidate.id === entryId);
      const currentScope = scopeRef.current;

      if (!currentScope || !entry?.card || entry.cardState !== 'pending') {
        return;
      }

      const result = await currentScope.approve(entry.card);

      // On failure the scope has already shown the error, so the card stays open to retry
      if (result.success) {
        setCardState(entryId, 'saved');
      }
    },
    [transcript, setCardState]
  );

  const discard = useCallback(
    (entryId: string) => {
      setCardState(entryId, 'discarded');
    },
    [setCardState]
  );

  const openInForm = useCallback(
    (entryId: string) => {
      const card = transcript.find((candidate) => candidate.id === entryId)?.card;

      if (card) {
        scopeRef.current?.openInForm(card);
      }
    },
    [transcript]
  );

  const reset = useCallback(() => {
    abortRequest();
    historyRef.current = [];
    setIsSending(false);
    setTranscript([]);
  }, [abortRequest, setTranscript]);

  return useMemo(
    () => ({ transcript, isSending, send, approve, discard, openInForm, reset }),
    [transcript, isSending, send, approve, discard, openInForm, reset]
  );
}
