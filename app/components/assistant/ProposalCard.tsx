import { useAssistantContext } from '../../hooks/useAssistantContext';
import type { AssistantMessage } from '../../types/assistant-types';
import { Card } from './Card';
import { ProposalCardRow } from './ProposalCardRow';

type ProposalCardProps = {
  message: AssistantMessage;
  onApprove: (messageId: string) => Promise<void>;
};

export function ProposalCard(props: ProposalCardProps) {
  const { discard } = useAssistantContext();
  const { card, id } = props.message;

  if (card?.type !== 'proposal') {
    return null;
  }

  const { proposal } = card;

  return (
    <Card
      className="proposal-card"
      cardState={card.state}
      onApprove={() => props.onApprove(id)}
      onDiscard={() => discard(id)}
    >
      <p className="text-body text-sm font-semibold">
        {proposal.sessionId ? 'Update session' : 'New session'}
      </p>

      <dl className="space-y-1 text-sm">
        {proposal.rows.map((row) => (
          <ProposalCardRow key={row.label} row={row} />
        ))}
      </dl>
    </Card>
  );
}
