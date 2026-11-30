import clsx from 'clsx';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import type { AssistantMessage } from '../../types/assistant-types';
import { ApprovalCardActions } from './ApprovalCardActions';
import { ApprovalCardRow } from './ApprovalCardRow';
import { ApprovalCardStatus } from './ApprovalCardStatus';

type ApprovalCardProps = {
  message: AssistantMessage;
};

export function ApprovalCard(props: ApprovalCardProps) {
  const { approve, discard } = useAssistantContext();
  const { card, cardState, id } = props.message;

  if (!card) {
    return null;
  }

  return (
    <div
      className={clsx(
        'approval-card',
        'mt-2 w-full space-y-3 rounded-xl border p-3',
        'bg-background border-default'
      )}
    >
      <p className="text-body text-sm font-semibold">
        {card.sessionId ? 'Update session' : 'New session'}
      </p>

      <dl className="space-y-1 text-sm">
        {card.rows.map((row) => (
          <ApprovalCardRow key={row.label} row={row} />
        ))}
      </dl>

      {!cardState || cardState === 'pending' ? (
        <ApprovalCardActions onApprove={() => approve(id)} onDiscard={() => discard(id)} />
      ) : (
        <ApprovalCardStatus cardState={cardState} />
      )}
    </div>
  );
}
