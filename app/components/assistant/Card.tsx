import clsx from 'clsx';
import type { ReactNode } from 'react';
import type { CardState } from '../../types/assistant-types';
import { CardActions } from './CardActions';
import { CardStatus } from './CardStatus';

type CardProps = {
  // The kebab name of the card being rendered
  className: string;
  cardState?: CardState;
  // Set while another request is running
  isDisabled?: boolean;
  onApprove: () => Promise<void>;
  onDiscard: () => void;
  children?: ReactNode;
};

// Something the user approves or discards, then shows what they chose
export function Card(props: CardProps) {
  return (
    <div
      className={clsx(
        'card',
        props.className,
        'mt-2 w-full space-y-3 rounded-xl border p-3',
        'bg-background border-default'
      )}
    >
      {props.children}

      {!props.cardState || props.cardState === 'pending' ? (
        <CardActions
          isDisabled={props.isDisabled}
          onApprove={props.onApprove}
          onDiscard={props.onDiscard}
        />
      ) : (
        <CardStatus cardState={props.cardState} />
      )}
    </div>
  );
}
