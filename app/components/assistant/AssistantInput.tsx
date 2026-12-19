import clsx from 'clsx';
import { useState, type KeyboardEvent } from 'react';
import { MAX_MESSAGE_CHARS } from '../../../shared/assistant-tools';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import { useAssistantInputFocus } from '../../hooks/useAssistantInputFocus';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { Icon } from '../Icon';

const DEFAULT_MAX_ROWS = 2;

type AssistantInputProps = {
  onSend: (msg: string) => void;
  // The most lines the textarea grows to before it scrolls
  maxRows?: number;
};

export function AssistantInput(props: AssistantInputProps) {
  const { maxRows = DEFAULT_MAX_ROWS } = props;
  const { isSending } = useAssistantContext();
  const { isOnline } = useOnlineStatus();
  const [msg, setMsg] = useState('');
  const isDisabled = isSending || !isOnline;
  const inputRef = useAssistantInputFocus(isDisabled);

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (isDisabled || !msg.trim()) {
      return;
    }

    props.onSend(msg);
    setMsg('');
  };

  // Enter sends and Shift+Enter starts a new line, while an IME composition keeps Enter for itself
  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) {
      return;
    }

    e.preventDefault();
    e.currentTarget.form?.requestSubmit();
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={clsx(
        'assistant-input',
        // Without viewport-fit=cover the safe area inset reads 0, so touch screens get a fixed space to clear the
        // home indicator
        'space-y-1 px-4 pt-3 pb-3 pointer-coarse:pb-12',
        'border-default border-t',
        // A focused field on a touch screen means the keyboard is up and already covers the home indicator
        'pointer-coarse:focus-within:pb-2'
      )}
    >
      {!isOnline && (
        <p className="text-body-secondary text-xs">The assistant needs an internet connection</p>
      )}

      <div className="flex items-end gap-2">
        <textarea
          ref={inputRef}
          rows={1}
          value={msg}
          maxLength={MAX_MESSAGE_CHARS}
          // Read only instead of disabled, since a disabled field loses focus and the keyboard
          // closes on every send
          readOnly={isDisabled}
          aria-disabled={isDisabled}
          placeholder="Message the assistant"
          aria-label="Message the assistant"
          onKeyDown={handleKeyDown}
          onChange={(e) => setMsg(e.target.value)}
          // Grows with the text up to maxRows lines, plus the vertical padding and border
          style={{ maxHeight: `calc(${maxRows}lh + 1rem + 2px)` }}
          className={clsx(
            'field-sizing-content min-w-0 flex-1 resize-none',
            'rounded-lg border px-3 py-2',
            'bg-background border-default text-body placeholder-body-tertiary',
            'focus:ring-primary focus:ring-2 focus:outline-none',
            // Read only fields have no disabled state, so the dim comes from the attribute
            'read-only:opacity-50'
          )}
        />

        <button
          type="submit"
          aria-label="Send message"
          disabled={isDisabled || !msg.trim()}
          // Tapping the button would blur the field first on iOS, and the keyboard closing moves
          // the button before the tap lands, so it took two taps
          onMouseDown={(e) => e.preventDefault()}
          className={clsx(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
            'bg-primary text-white',
            'disabled:cursor-not-allowed disabled:opacity-50'
          )}
        >
          <Icon name="send" size="md" />
        </button>
      </div>
    </form>
  );
}
