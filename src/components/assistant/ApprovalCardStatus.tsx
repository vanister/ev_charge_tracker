import clsx from 'clsx';
import type { AssistantMessage } from '../../types/assistant-types';
import { Icon } from '../Icon';

type ApprovalCardStatusProps = {
  cardState: AssistantMessage['cardState'];
};

export function ApprovalCardStatus(props: ApprovalCardStatusProps) {
  const isApproved = props.cardState === 'approved';

  return (
    <p
      className={clsx('approval-card-status flex items-center gap-1.5 text-sm font-medium', {
        'text-secondary': isApproved,
        'text-body-secondary': !isApproved
      })}
    >
      <Icon name={isApproved ? 'check-circle' : 'x-circle'} size="sm" />
      {isApproved ? 'Approved' : 'Discarded'}
    </p>
  );
}
