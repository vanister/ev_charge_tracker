import { useAssistantContext } from '../../hooks/useAssistantContext';
import type { ApprovalType, AssistantMessage } from '../../types/assistant-types';
import { Card } from './Card';
import { ProposalCardRow } from './ProposalCardRow';

type ProposalCardProps = {
  message: AssistantMessage;
  onApprove: (messageId: string, type: ApprovalType) => Promise<void>;
};

export function ProposalCard(props: ProposalCardProps) {
  const { discard } = useAssistantContext();
  const { card, cardState, id } = props.message;

  if (!card) {
    return null;
  }

  return (
    <Card
      className="proposal-card"
      cardState={cardState}
      onApprove={() => props.onApprove(id, 'proposal')}
      onDiscard={() => discard(id)}
    >
      <p className="text-body text-sm font-semibold">
        {card.sessionId ? 'Update session' : 'New session'}
      </p>

      <dl className="space-y-1 text-sm">
        {card.rows.map((row) => (
          <ProposalCardRow key={row.label} row={row} />
        ))}
      </dl>
    </Card>
  );
}
