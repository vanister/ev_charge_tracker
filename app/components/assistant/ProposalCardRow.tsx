import clsx from 'clsx';
import type { ProposalRow } from '../../types/assistant-types';

type ProposalCardRowProps = {
  row: ProposalRow;
};

export function ProposalCardRow(props: ProposalCardRowProps) {
  const { row } = props;

  return (
    <div className="proposal-card-row flex justify-between gap-3">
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
