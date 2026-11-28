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
        {row.value}
        {row.isDefaulted && (
          <span className="bg-surface border-default text-body-tertiary ml-2 rounded border px-1.5 py-0.5 text-xs">
            default
          </span>
        )}
      </dd>
    </div>
  );
}
