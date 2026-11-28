import { useAssistantContext } from '../../hooks/useAssistantContext';
import { AssistantButton } from './AssistantButton';
import { AssistantPanel } from './AssistantPanel';

export function Assistant() {
  const { scope, isOpen, isDisabled } = useAssistantContext();

  // Pages opt in by registering a scope, and a disabled assistant stays hidden until reload
  if (!scope || isDisabled) {
    return null;
  }

  if (isOpen) {
    return <AssistantPanel />;
  }

  return <AssistantButton />;
}
