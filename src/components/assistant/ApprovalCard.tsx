import clsx from 'clsx';
import { useState } from 'react';
import { getApprovalRows } from '../../helpers/assistantHelpers';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import type { TranscriptEntry } from '../../types/assistant-types';
import { Button } from '../Button';
import { Icon } from '../Icon';

type ApprovalCardProps = {
  entry: TranscriptEntry;
};

export function ApprovalCard({ entry }: ApprovalCardProps) {
  const { approve, discard, openInForm } = useAssistantContext();
  const [isBusy, setIsBusy] = useState(false);
  const { card, cardState } = entry;

  if (!card) {
    return null;
  }

  const handleSave = async () => {
    setIsBusy(true);

    try {
      await approve(entry.id);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="approval-card bg-background border-default mt-2 space-y-3 rounded-xl border p-3">
      <p className="text-body text-sm font-semibold">
        {card.action === 'update' ? 'Update session' : 'New session'}
      </p>

      <dl className="space-y-1 text-sm">
        {getApprovalRows(card).map((row) => (
          <div key={row.label} className="flex justify-between gap-3">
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
        ))}
      </dl>

      {cardState === 'pending' ? (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            className="px-4 py-2 text-sm"
            disabled={isBusy}
            onClick={handleSave}
          >
            {isBusy ? 'Saving...' : 'Save'}
          </Button>
          <Button
            variant="secondary"
            className="px-4 py-2 text-sm"
            disabled={isBusy}
            onClick={() => openInForm(entry.id)}
          >
            Open in form
          </Button>
          <Button
            variant="ghost"
            className="px-3 text-sm"
            disabled={isBusy}
            onClick={() => discard(entry.id)}
          >
            Discard
          </Button>
        </div>
      ) : (
        <p
          className={clsx(
            'flex items-center gap-1.5 text-sm font-medium',
            cardState === 'saved' ? 'text-secondary' : 'text-body-secondary'
          )}
        >
          <Icon name={cardState === 'saved' ? 'check-circle' : 'x-circle'} size="sm" />
          {cardState === 'saved' ? 'Saved' : 'Discarded'}
        </p>
      )}
    </div>
  );
}
