import clsx from 'clsx';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import { Icon } from '../Icon';

export function AssistantButton() {
  const { open } = useAssistantContext();

  return (
    // Spans the app's content column so the button lines up with its right edge on wide screens;
    // the layer ignores clicks so the content under it stays usable
    <div
      className={clsx(
        'assistant-button',
        'pointer-events-none fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-30',
        'mx-auto flex max-w-2xl justify-end'
      )}
    >
      <button
        type="button"
        aria-label="Open assistant"
        onClick={open}
        className={clsx(
          'pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full',
          'bg-primary text-white shadow-lg'
        )}
      >
        <Icon name="message-circle" size="lg" />
      </button>
    </div>
  );
}
