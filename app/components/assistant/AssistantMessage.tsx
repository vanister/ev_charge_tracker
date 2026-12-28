import clsx from 'clsx';
import type { AssistantMessage as AssistantMessageData } from '../../types/assistant-types';
import { LookupCard } from './LookupCard';
import { ProposalCard } from './ProposalCard';

type AssistantMessageProps = {
  message: AssistantMessageData;
  onApprove: (messageId: string) => Promise<void>;
};

export function AssistantMessage(props: AssistantMessageProps) {
  const { message } = props;

  return (
    <div
      className={clsx(
        'assistant-message flex flex-col',
        message.role === 'user' ? 'items-end' : 'items-start'
      )}
    >
      {/* A lookup's question is the body of its card, so it gets no bubble of its own */}
      {message.card?.type !== 'lookup' && (
        <p
          className={clsx('max-w-[85%] rounded-2xl px-3 py-2 text-sm break-words', {
            'bg-primary text-white': message.role === 'user',
            'bg-background text-body': message.role === 'assistant',
            'text-body-secondary italic': message.role === 'notice'
          })}
        >
          {message.text}
        </p>
      )}

      {message.card?.type === 'proposal' && (
        <ProposalCard message={message} onApprove={props.onApprove} />
      )}
      {message.card?.type === 'lookup' && (
        <LookupCard message={message} onApprove={props.onApprove} />
      )}
    </div>
  );
}
