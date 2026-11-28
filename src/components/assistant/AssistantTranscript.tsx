import { useEffect, useRef } from 'react';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import { AssistantMessage } from './AssistantMessage';

export function AssistantTranscript() {
  const { messages, isSending } = useAssistantContext();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, isSending]);

  return (
    <div className="assistant-transcript min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-2">
      {messages.length === 0 && (
        <p className="text-body-tertiary text-sm">Try: Charged 30 kWh at home yesterday.</p>
      )}

      {messages.map((message) => (
        <AssistantMessage key={message.id} message={message} />
      ))}

      {isSending && <p className="text-body-tertiary text-sm italic">Thinking...</p>}

      <div ref={endRef} />
    </div>
  );
}
