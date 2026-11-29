import { useState } from 'react';
import { Button } from '../Button';

type ApprovalCardActionsProps = {
  onSave: () => Promise<void>;
  onDiscard: () => void;
};

export function ApprovalCardActions(props: ApprovalCardActionsProps) {
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    setIsSaving(true);

    try {
      await props.onSave();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="approval-card-actions flex gap-2">
      <Button
        variant="primary"
        className="px-4 py-2 text-sm"
        disabled={isSaving}
        onClick={handleSave}
      >
        {isSaving ? 'Saving...' : 'Save'}
      </Button>
      <Button
        variant="ghost"
        className="px-3 text-sm"
        disabled={isSaving}
        onClick={props.onDiscard}
      >
        Discard
      </Button>
    </div>
  );
}
