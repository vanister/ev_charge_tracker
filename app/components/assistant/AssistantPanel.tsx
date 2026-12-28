import clsx from 'clsx';
import { ASSISTANT_PANEL_HEIGHT_CLASS, ASSISTANT_PANEL_KEYBOARD_CLASS } from '../../constants';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { useSoftwareKeyboard } from '../../hooks/useSoftwareKeyboard';
import { Button } from '../Button';
import { Icon } from '../Icon';
import { AssistantInput } from './AssistantInput';
import { AssistantTranscript } from './AssistantTranscript';

const EXIT_ANIMATION_NAME = 'panel-down';

type AssistantPanelProps = {
  // Closed, but kept mounted until it slides out
  isExiting: boolean;
  onExited: () => void;
  onSend: (msg: string) => void;
  onApprove: (messageId: string) => Promise<void>;
};

export function AssistantPanel(props: AssistantPanelProps) {
  const { panelSize, close, togglePanelSize, newConversation } = useAssistantContext();
  const isFull = panelSize === 'full';
  const isKeyboardOpen = useSoftwareKeyboard();

  // A closing panel is already on its way out
  useEscapeKey(close, !props.isExiting);

  // Only the panel's own exit counts, since child animations bubble their end events up here
  const handleAnimationEnd = (e: React.AnimationEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || e.animationName !== EXIT_ANIMATION_NAME) {
      return;
    }

    props.onExited();
  };

  return (
    <div
      role="dialog"
      aria-label="Assistant"
      // Keeps the closing panel from taking clicks or focus while it slides out
      inert={props.isExiting}
      onAnimationEnd={handleAnimationEnd}
      className={clsx(
        'assistant-panel',
        'fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-2xl flex-col',
        'bg-surface border-default rounded-t-2xl border shadow-2xl',
        // Keeps the base layer theme color fade while also easing between half and full height
        'motion-safe:transition-[height,background-color,color,border-color]',
        'motion-safe:duration-200 motion-safe:ease-out',
        ASSISTANT_PANEL_HEIGHT_CLASS[panelSize],
        props.isExiting ? 'motion-safe:animate-panel-down' : 'motion-safe:animate-panel-up',
        { [ASSISTANT_PANEL_KEYBOARD_CLASS]: isKeyboardOpen }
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

      <AssistantTranscript onApprove={props.onApprove} />
      <AssistantInput onSend={props.onSend} />
    </div>
  );
}
