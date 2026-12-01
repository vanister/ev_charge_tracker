import clsx from 'clsx';
import { ASSISTANT_PANEL_HEIGHT_CLASS } from '../../constants';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import { Button } from '../Button';
import { Icon } from '../Icon';
import { AssistantInput } from './AssistantInput';
import { AssistantTranscript } from './AssistantTranscript';

type AssistantPanelProps = {
  onSend: (msg: string) => void;
};

export function AssistantPanel(props: AssistantPanelProps) {
  const { panelSize, close, togglePanelSize, newConversation } = useAssistantContext();
  const isFull = panelSize === 'full';

  return (
    <div
      role="dialog"
      aria-label="Assistant"
      className={clsx(
        'assistant-panel',
        'fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-2xl flex-col',
        'bg-surface border-default rounded-t-2xl border shadow-2xl',
        'motion-safe:animate-panel-up',
        // Keeps the base layer theme color fade while also easing between half and full height
        'motion-safe:transition-[height,background-color,color,border-color]',
        'motion-safe:duration-200 motion-safe:ease-out',
        ASSISTANT_PANEL_HEIGHT_CLASS[panelSize]
      )}
    >
      <div className="flex items-center justify-between px-4 pt-3 pb-1">
        <div className="flex items-center gap-1">
          <Button variant="ghost" aria-label="New conversation" onClick={newConversation}>
            <Icon name="plus" size="md" />
          </Button>
          <h2 className="text-body text-sm font-semibold">Assistant</h2>
        </div>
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
      <AssistantInput onSend={props.onSend} />
    </div>
  );
}
