import clsx from 'clsx';
import { ASSISTANT_BUTTON_BOTTOM_CLASS } from '../../constants';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import { useLayoutConfig } from '../../hooks/useLayoutConfig';
import { Icon } from '../Icon';

export function AssistantButton() {
  const { open } = useAssistantContext();
  const { hideTabBar } = useLayoutConfig();

  return (
    <button
      type="button"
      aria-label="Open assistant"
      onClick={open}
      className={clsx(
        'assistant-button bg-primary fixed right-4 z-30 flex h-12 w-12 items-center justify-center rounded-full text-white shadow-lg',
        hideTabBar ? ASSISTANT_BUTTON_BOTTOM_CLASS.form : ASSISTANT_BUTTON_BOTTOM_CLASS.tabs
      )}
    >
      <Icon name="message-circle" size="lg" />
    </button>
  );
}
