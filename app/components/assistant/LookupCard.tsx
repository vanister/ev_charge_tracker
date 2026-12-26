import { useAssistantContext } from '../../hooks/useAssistantContext';
import type { AssistantMessage } from '../../types/assistant-types';
import { Card } from './Card';

type LookupCardProps = {
  message: AssistantMessage;
  onApprove: (messageId: string) => Promise<void>;
};

export function LookupCard(props: LookupCardProps) {
  const { discard, isSending } = useAssistantContext();
  const { card, id, text } = props.message;

  if (card?.type !== 'lookup') {
    return null;
  }

  return (
    <Card
      className="lookup-card"
      cardState={card.state}
      isDisabled={isSending}
      onApprove={() => props.onApprove(id)}
      onDiscard={() => discard(id)}
    >
      <p className="text-body text-sm break-words">{text}</p>
    </Card>
  );
}
