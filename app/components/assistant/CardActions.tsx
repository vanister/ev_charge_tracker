import { useState } from 'react';
import { Button } from '../Button';

type CardActionsProps = {
  onApprove: () => Promise<void>;
  onDiscard: () => void;
  // Set while another request is running
  isDisabled?: boolean;
};

export function CardActions(props: CardActionsProps) {
  const [isApproving, setIsApproving] = useState(false);

  const handleApprove = async () => {
    setIsApproving(true);

    try {
      await props.onApprove();
    } finally {
      setIsApproving(false);
    }
  };

  return (
    <div className="card-actions flex gap-2">
      <Button
        variant="primary"
        className="px-4 py-2 text-sm"
        disabled={isApproving || props.isDisabled}
        onClick={handleApprove}
      >
        {isApproving ? 'Approving...' : 'Approve'}
      </Button>
      <Button
        variant="ghost"
        className="px-3 text-sm"
        disabled={isApproving || props.isDisabled}
        onClick={props.onDiscard}
      >
        Discard
      </Button>
    </div>
  );
}
