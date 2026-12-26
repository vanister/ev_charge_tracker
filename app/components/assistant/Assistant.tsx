import { useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import { useAssistantPanelExit } from '../../hooks/useAssistantPanelExit';
import { useUserPreferences } from '../../hooks/useUserPreferences';
import type { ClientAssistantArea } from '../../types/assistant-types';
import { AssistantButton } from './AssistantButton';
import { AssistantPanel } from './AssistantPanel';

type AssistantProps = {
  // Built by the page from its own data
  assistantArea: ClientAssistantArea;
};

export function Assistant(props: AssistantProps) {
  const { isOpen, isDisabled, send, approveLookup, activate } = useAssistantContext();
  const { preferences } = useUserPreferences();
  const { area } = props.assistantArea;
  const { isPanelShown, isExiting, finishExit } = useAssistantPanelExit(isOpen);

  // Before paint, so the previous page's conversation never shows on this page
  useLayoutEffect(() => {
    activate(area);
  }, [activate, area]);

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
        onSend={(msg) => send(msg, props.assistantArea)}
        onApproveLookup={(messageId) => approveLookup(messageId, props.assistantArea)}
      />,
      document.body
    );
  }

  return createPortal(<AssistantButton />, document.body);
}
