import clsx from 'clsx';
import { useEffect, useRef } from 'react';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import { ApprovalCard } from './ApprovalCard';

export function AssistantTranscript() {
  const { transcript } = useAssistantContext();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [transcript]);

  return (
    <div className="assistant-transcript min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-2">
      {transcript.length === 0 && (
        <p className="text-body-tertiary text-sm">Try: Charged 30 kWh at home yesterday.</p>
      )}

      {transcript.map((entry) => (
        <div
          key={entry.id}
          className={clsx('flex flex-col', entry.role === 'user' ? 'items-end' : 'items-start')}
        >
          <p
            className={clsx(
              'max-w-[85%] rounded-2xl px-3 py-2 text-sm break-words',
              entry.role === 'user' && 'bg-primary text-white',
              entry.role === 'assistant' && 'bg-background text-body',
              entry.role === 'notice' && 'text-body-secondary italic'
            )}
          >
            {entry.text}
          </p>

          {entry.card && (
            <div className="w-full">
              <ApprovalCard entry={entry} />
            </div>
          )}
        </div>
      ))}

      <div ref={endRef} />
    </div>
  );
}
