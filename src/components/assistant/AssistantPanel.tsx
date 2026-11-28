import clsx from 'clsx';
import { ASSISTANT_BOTTOM_CLASS } from '../../constants';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import { useLayoutConfig } from '../../hooks/useLayoutConfig';
import { Button } from '../Button';
import { Icon } from '../Icon';
import { AssistantInput } from './AssistantInput';
import { AssistantTranscript } from './AssistantTranscript';
import { useAssistantPanelGestures } from './useAssistantPanelGestures';

export function AssistantPanel() {
  const { transcript, isCollapsed, close, setCollapsed } = useAssistantContext();
  const { hideTabBar } = useLayoutConfig();
  const { bottomOffset, handleProps, focusProps } = useAssistantPanelGestures({
    transcript,
    isCollapsed,
    close,
    setCollapsed
  });
  const lastLine = transcript.at(-1)?.text ?? 'Ask the assistant';

  return (
    <div
      role="dialog"
      aria-label="Assistant"
      className={clsx(
        'assistant-panel bg-surface border-default fixed inset-x-0 z-40 mx-auto flex max-w-2xl flex-col border shadow-2xl',
        isCollapsed
          ? clsx(
              'rounded-2xl',
              hideTabBar ? ASSISTANT_BOTTOM_CLASS.form : ASSISTANT_BOTTOM_CLASS.tabs
            )
          : 'h-[60vh] rounded-t-2xl'
      )}
      style={isCollapsed ? undefined : { bottom: bottomOffset }}
      {...focusProps}
    >
      <button
        type="button"
        aria-label={isCollapsed ? 'Expand assistant' : 'Collapse assistant'}
        className="w-full touch-none px-4 pt-2 pb-2"
        {...handleProps}
      >
        <span className="bg-border mx-auto block h-1 w-10 rounded-full" />
        {isCollapsed && (
          <span className="text-body-secondary mt-2 block truncate text-left text-sm">
            {lastLine}
          </span>
        )}
      </button>

      {!isCollapsed && (
        <>
          <div className="flex items-center justify-between px-4 pb-1">
            <h2 className="text-body text-sm font-semibold">Assistant</h2>
            <Button variant="ghost" aria-label="Close assistant" onClick={close}>
              <Icon name="x" size="md" />
            </Button>
          </div>

          <AssistantTranscript />
          <AssistantInput />
        </>
      )}
    </div>
  );
}
