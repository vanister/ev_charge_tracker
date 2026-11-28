import { MAX_MESSAGE_CHARS } from '../../../shared/assistant-tools';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import { useImmerState } from '../../hooks/useImmerState';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { Icon } from '../Icon';

export function AssistantInput() {
  const { send, isSending } = useAssistantContext();
  const { isOnline } = useOnlineStatus();
  const [form, setForm] = useImmerState({ text: '' });
  const isDisabled = isSending || !isOnline;

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (isDisabled || !form.text.trim()) {
      return;
    }

    send(form.text);
    setForm((draft) => {
      draft.text = '';
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="assistant-input border-default space-y-1 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      {!isOnline && (
        <p className="text-body-secondary text-xs">The assistant needs an internet connection</p>
      )}

      <div className="flex items-center gap-2">
        <input
          type="text"
          value={form.text}
          maxLength={MAX_MESSAGE_CHARS}
          disabled={isDisabled}
          placeholder="Message the assistant"
          aria-label="Message the assistant"
          onChange={(e) =>
            setForm((draft) => {
              draft.text = e.target.value;
            })
          }
          className="bg-background border-default text-body placeholder-body-tertiary focus:ring-primary min-w-0 flex-1 rounded-lg border px-3 py-2 focus:ring-2 focus:outline-none disabled:opacity-50"
        />

        <button
          type="submit"
          aria-label="Send message"
          disabled={isDisabled || !form.text.trim()}
          className="bg-primary flex h-10 w-10 items-center justify-center rounded-lg text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Icon name="send" size="md" />
        </button>
      </div>
    </form>
  );
}
