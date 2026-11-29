import clsx from 'clsx';
import type { ApprovalRow } from '../../types/assistant-types';

type ApprovalCardRowProps = {
  row: ApprovalRow;
};

export function ApprovalCardRow(props: ApprovalCardRowProps) {
  const { row } = props;

  return (
    <div className="approval-card-row flex justify-between gap-3">
      <dt className="text-body-secondary">{row.label}</dt>
      <dd className="text-body text-right">
        {row.isDefaulted && (
          <span
            className={clsx(
              'mr-2 rounded border px-1.5 py-0.5 text-xs',
              'bg-surface border-default text-body-tertiary'
            )}
          >
            default
          </span>
        )}
        {row.value}
      </dd>
    </div>
  );
}
