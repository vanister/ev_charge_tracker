import clsx from 'clsx';
import type { AssistantMessage } from '../../types/assistant-types';
import { Icon } from '../Icon';

type ApprovalCardStatusProps = {
  cardState: AssistantMessage['cardState'];
};

export function ApprovalCardStatus(props: ApprovalCardStatusProps) {
  const isSaved = props.cardState === 'saved';

  return (
    <p
      className={clsx('approval-card-status flex items-center gap-1.5 text-sm font-medium', {
        'text-secondary': isSaved,
        'text-body-secondary': !isSaved
      })}
    >
      <Icon name={isSaved ? 'check-circle' : 'x-circle'} size="sm" />
      {isSaved ? 'Saved' : 'Discarded'}
    </p>
  );
}
