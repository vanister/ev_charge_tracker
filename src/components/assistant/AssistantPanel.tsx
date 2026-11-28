import clsx from 'clsx';
import { ASSISTANT_PANEL_HEIGHT_CLASS } from '../../constants';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import { Button } from '../Button';
import { Icon } from '../Icon';
import { AssistantInput } from './AssistantInput';
import { AssistantTranscript } from './AssistantTranscript';

export function AssistantPanel() {
  const { panelSize, close, togglePanelSize } = useAssistantContext();
  const isFull = panelSize === 'full';

  return (
    <div
      role="dialog"
      aria-label="Assistant"
      className={clsx(
        'assistant-panel bg-surface border-default fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-2xl flex-col rounded-t-2xl border shadow-2xl',
        ASSISTANT_PANEL_HEIGHT_CLASS[panelSize]
      )}
    >
      <div className="flex items-center justify-between px-4 pt-3 pb-1">
        <h2 className="text-body text-sm font-semibold">Assistant</h2>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            aria-label={isFull ? 'Shrink assistant' : 'Expand assistant'}
            onClick={togglePanelSize}
          >
            <Icon name={isFull ? 'minimize-2' : 'maximize-2'} size="md" />
          </Button>
          <Button variant="ghost" aria-label="Close assistant" onClick={close}>
            <Icon name="x" size="md" />
          </Button>
        </div>
      </div>

      <AssistantTranscript />
      <AssistantInput />
    </div>
  );
}
