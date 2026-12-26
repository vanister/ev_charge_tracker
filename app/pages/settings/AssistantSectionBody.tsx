import { ButtonRow } from '../../components/ButtonRow';
import { useUserPreferences } from '../../hooks/useUserPreferences';

const ASSISTANT_OPTIONS = ['On', 'Off'] as const;

export function AssistantSectionBody() {
  const { preferences, updatePreferences } = useUserPreferences();

  const handleChange = (value: string) => {
    updatePreferences({ assistantIsEnabled: value === 'On' });
  };

  return (
    <div className="assistant-section-body flex flex-col gap-2">
      <p className="text-body-secondary text-xs">
        Adds and edits sessions using natural language on the Sessions list. Conversations are never
        saved and only last until you start a new one or reload the app. Only your messages, your
        vehicle and location names, the sessions in view and any sessions you let the assistant look
        up are sent to a cloud AI model for processing. Off hides it completely.
      </p>
      <ButtonRow
        options={ASSISTANT_OPTIONS}
        value={preferences.assistantIsEnabled ? 'On' : 'Off'}
        onChange={handleChange}
      />
    </div>
  );
}
