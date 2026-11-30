import clsx from 'clsx';
import type { CardState } from '../../types/assistant-types';
import type { IconName } from '../../types/shared-types';
import { Icon } from '../Icon';

const STATUS: Record<Exclude<CardState, 'pending'>, { icon: IconName; label: string }> = {
  approved: { icon: 'check-circle', label: 'Approved' },
  discarded: { icon: 'x-circle', label: 'Discarded' },
  replaced: { icon: 'edit', label: 'Replaced by a newer proposal' }
};

type ApprovalCardStatusProps = {
  cardState: Exclude<CardState, 'pending'>;
};

export function ApprovalCardStatus(props: ApprovalCardStatusProps) {
  const { icon, label } = STATUS[props.cardState];

  return (
    <p
      className={clsx('approval-card-status flex items-center gap-1.5 text-sm font-medium', {
        'text-secondary': props.cardState === 'approved',
        'text-body-secondary': props.cardState !== 'approved'
      })}
    >
      <Icon name={icon} size="sm" />
      {label}
    </p>
  );
}
