import clsx from 'clsx';
import type { AssistantMessage as AssistantMessageData } from '../../types/assistant-types';
import { ApprovalCard } from './ApprovalCard';
import { LookupCard } from './LookupCard';

type AssistantMessageProps = {
  message: AssistantMessageData;
  onApproveLookup: (messageId: string) => Promise<void>;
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
      <p
        className={clsx('max-w-[85%] rounded-2xl px-3 py-2 text-sm break-words', {
          'bg-primary text-white': message.role === 'user',
          'bg-background text-body': message.role === 'assistant',
          'text-body-secondary italic': message.role === 'notice'
        })}
      >
        {message.text}
      </p>

      {message.card && <ApprovalCard message={message} />}
      {message.lookup && <LookupCard message={message} onApprove={props.onApproveLookup} />}
    </div>
  );
}
