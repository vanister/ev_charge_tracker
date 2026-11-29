import { getApprovalRows } from '../../helpers/assistantHelpers';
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
    <div className="approval-card bg-background border-default mt-2 w-full space-y-3 rounded-xl border p-3">
      <p className="text-body text-sm font-semibold">
        {card.action === 'update' ? 'Update session' : 'New session'}
      </p>

      <dl className="space-y-1 text-sm">
        {getApprovalRows(card).map((row) => (
          <ApprovalCardRow key={row.label} row={row} />
        ))}
      </dl>

      {cardState === 'pending' ? (
        <ApprovalCardActions onSave={() => approve(id)} onDiscard={() => discard(id)} />
      ) : (
        <ApprovalCardStatus cardState={cardState} />
      )}
    </div>
  );
}
