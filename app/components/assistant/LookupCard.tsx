import { useAssistantContext } from '../../hooks/useAssistantContext';
import type { ApprovalType, AssistantMessage } from '../../types/assistant-types';
import { Card } from './Card';

type LookupCardProps = {
  message: AssistantMessage;
  onApprove: (messageId: string, type: ApprovalType) => Promise<void>;
};

// The question itself is the message above, so the card has no body of its own
export function LookupCard(props: LookupCardProps) {
  const { discard, isSending } = useAssistantContext();
  const { cardState, id } = props.message;

  return (
    <Card
      className="lookup-card"
      cardState={cardState}
      isDisabled={isSending}
      onApprove={() => props.onApprove(id, 'lookup')}
      onDiscard={() => discard(id)}
    />
  );
}
