import clsx from 'clsx';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import type { AssistantMessage } from '../../types/assistant-types';
import { ApprovalCardActions } from './ApprovalCardActions';
import { ApprovalCardStatus } from './ApprovalCardStatus';

type LookupCardProps = {
  message: AssistantMessage;
  onApprove: (messageId: string) => Promise<void>;
};

// The question itself is the message above, so the card only holds the answer to it
export function LookupCard(props: LookupCardProps) {
  const { discard, isSending } = useAssistantContext();
  const { cardState, id } = props.message;

  return (
    <div
      className={clsx(
        'lookup-card',
        'mt-2 w-full rounded-xl border p-3',
        'bg-background border-default'
      )}
    >
      {!cardState || cardState === 'pending' ? (
        <ApprovalCardActions
          isDisabled={isSending}
          onApprove={() => props.onApprove(id)}
          onDiscard={() => discard(id)}
        />
      ) : (
        <ApprovalCardStatus cardState={cardState} />
      )}
    </div>
  );
}
