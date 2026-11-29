import { useAssistantContext } from '../../hooks/useAssistantContext';
import { Icon } from '../Icon';

export function AssistantButton() {
  const { open } = useAssistantContext();

  return (
    <button
      type="button"
      aria-label="Open assistant"
      onClick={open}
      className="assistant-button bg-primary fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-30 flex h-12 w-12 items-center justify-center rounded-full text-white shadow-lg"
    >
      <Icon name="message-circle" size="lg" />
    </button>
  );
}
