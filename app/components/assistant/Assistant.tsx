import { createPortal } from 'react-dom';
import type { ChargingSessionRecord } from '../../data/data-types';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import { useUserPreferences } from '../../hooks/useUserPreferences';
import { AssistantButton } from './AssistantButton';
import { AssistantPanel } from './AssistantPanel';

type AssistantProps = {
  // The sessions the list is showing, which are the only ones the assistant may change
  sessionsInView: ChargingSessionRecord[];
};

export function Assistant(props: AssistantProps) {
  const { isOpen, isDisabled, send } = useAssistantContext();
  const { preferences } = useUserPreferences();

  // Turned off by the user in Settings, or by the server's kill switch until reload
  if (!preferences.assistantIsEnabled || isDisabled) {
    return null;
  }

  // todo - follow up if needed: slide the panel down on close, which means keeping it mounted until the animation ends
  // Portaled out of the page, whose enter animation creates a stacking context that would put the tab bar on top
  if (isOpen) {
    return createPortal(
      <AssistantPanel onSend={(msg) => send(msg, props.sessionsInView)} />,
      document.body
    );
  }

  return createPortal(<AssistantButton />, document.body);
}
