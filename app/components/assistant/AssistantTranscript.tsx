import { useEffect, useRef } from 'react';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import { AssistantEmptyState } from './AssistantEmptyState';
import { AssistantMessage } from './AssistantMessage';
import { AssistantThinking } from './AssistantThinking';
import type { ApprovalType } from '../../types/assistant-types';

type AssistantTranscriptProps = {
  onApprove: (messageId: string, type: ApprovalType) => Promise<void>;
};

export function AssistantTranscript(props: AssistantTranscriptProps) {
  const { messages, isSending, activeArea } = useAssistantContext();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, isSending]);

  return (
    <div className="assistant-transcript min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-2">
      {messages.length === 0 && <AssistantEmptyState area={activeArea} />}

      {messages.map((message) => (
        <AssistantMessage key={message.id} message={message} onApprove={props.onApprove} />
      ))}

      {isSending && <AssistantThinking />}

      <div ref={endRef} />
    </div>
  );
}
