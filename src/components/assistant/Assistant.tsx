import { createPortal } from 'react-dom';
import type { ChargingSessionRecord } from '../../data/data-types';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import { AssistantButton } from './AssistantButton';
import { AssistantPanel } from './AssistantPanel';

type AssistantProps = {
  // The sessions the list is showing, which are the only ones the assistant may change
  sessionsInView: ChargingSessionRecord[];
};

export function Assistant(props: AssistantProps) {
  const { isOpen, isDisabled, send } = useAssistantContext();

  // A disabled assistant stays hidden until reload
  if (isDisabled) {
    return null;
  }

  // Portaled out of the page, whose enter animation creates a stacking context that would put the tab bar on top
  if (isOpen) {
    return createPortal(
      <AssistantPanel onSend={(text) => send(text, props.sessionsInView)} />,
      document.body
    );
  }

  return createPortal(<AssistantButton />, document.body);
}
