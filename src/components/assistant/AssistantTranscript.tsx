import { useEffect, useRef } from 'react';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import { AssistantMessage } from './AssistantMessage';
import { AssistantThinking } from './AssistantThinking';

export function AssistantTranscript() {
  const { messages, isSending } = useAssistantContext();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, isSending]);

  return (
    <div className="assistant-transcript min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-2">
      {messages.length === 0 && (
        <div className="text-body-tertiary space-y-2 text-sm">
          <p>I can add a charging session, or change one shown in your sessions list.</p>
          <p>
            Try &ldquo;Charged 30 kWh at home last night&rdquo; or &ldquo;Make the Nov 14 session 40
            kWh&rdquo;.
          </p>
        </div>
      )}

      {messages.map((message) => (
        <AssistantMessage key={message.id} message={message} />
      ))}

      {isSending && <AssistantThinking />}

      <div ref={endRef} />
    </div>
  );
}
