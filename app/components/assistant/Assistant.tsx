import { createPortal } from 'react-dom';
import type { ChargingSessionRecord } from '../../data/data-types';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import { useAssistantPanelExit } from '../../hooks/useAssistantPanelExit';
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
  const { isPanelShown, isExiting, finishExit } = useAssistantPanelExit(isOpen);

  // Turned off by the user in Settings, or by the server's kill switch until reload
  if (!preferences.assistantIsEnabled || isDisabled) {
    return null;
  }

  // Portaled out of the page, whose enter animation creates a stacking context that would put the tab bar on top
  if (isPanelShown) {
    return createPortal(
      <AssistantPanel
        isExiting={isExiting}
        onExited={finishExit}
        onSend={(msg) => send(msg, props.sessionsInView)}
      />,
      document.body
    );
  }

  return createPortal(<AssistantButton />, document.body);
}
