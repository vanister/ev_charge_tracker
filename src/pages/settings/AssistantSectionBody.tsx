import { ButtonRow } from '../../components/ButtonRow';
import { useUserPreferences } from '../../hooks/useUserPreferences';

const ASSISTANT_OPTIONS = ['On', 'Off'] as const;

export function AssistantSectionBody() {
  const { preferences, updatePreferences } = useUserPreferences();

  const handleChange = (value: string) => {
    updatePreferences({ isAssistantEnabled: value === 'On' });
  };

  return (
    <div className="assistant-section-body flex flex-col gap-2">
      <p className="text-body text-sm font-medium">Chat assistant</p>
      <p className="text-body-secondary text-xs">
        Adds and edits sessions from a sentence on the Sessions list. Your message, your vehicle and
        location names and the sessions in view are sent to a cloud AI model. Off hides it
        completely.
      </p>
      <ButtonRow
        options={ASSISTANT_OPTIONS}
        value={preferences.isAssistantEnabled ? 'On' : 'Off'}
        onChange={handleChange}
      />
    </div>
  );
}
