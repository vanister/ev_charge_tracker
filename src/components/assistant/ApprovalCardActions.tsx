import { useState } from 'react';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import { Button } from '../Button';

type ApprovalCardActionsProps = {
  messageId: string;
};

export function ApprovalCardActions(props: ApprovalCardActionsProps) {
  const { approve, discard, openInForm } = useAssistantContext();
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    setIsSaving(true);

    try {
      await approve(props.messageId);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="approval-card-actions flex flex-wrap gap-2">
      <Button
        variant="primary"
        className="px-4 py-2 text-sm"
        disabled={isSaving}
        onClick={handleSave}
      >
        {isSaving ? 'Saving...' : 'Save'}
      </Button>
      <Button
        variant="secondary"
        className="px-4 py-2 text-sm"
        disabled={isSaving}
        onClick={() => openInForm(props.messageId)}
      >
        Open in form
      </Button>
      <Button
        variant="ghost"
        className="px-3 text-sm"
        disabled={isSaving}
        onClick={() => discard(props.messageId)}
      >
        Discard
      </Button>
    </div>
  );
}
