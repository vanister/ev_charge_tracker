import { useCallback, useState, type ReactNode } from 'react';
import { AssistantContext } from '../contexts/AssistantContext';
import { useAssistant } from '../hooks/useAssistant';
import type { AssistantScope } from '../types/assistant-types';
import { popPanelEntry, pushPanelEntry } from '../utilities/assistantHistoryUtils';

type AssistantProviderProps = {
  children: ReactNode;
};

export function AssistantProvider({ children }: AssistantProviderProps) {
  const [scope, setScope] = useState<AssistantScope | undefined>();
  const [isOpen, setIsOpen] = useState(false);
  const [isCollapsed, setCollapsed] = useState(false);
  // Plain state on purpose: a disabled assistant stays hidden until the page reloads
  const [isDisabled, setIsDisabled] = useState(false);

  const disable = useCallback(() => setIsDisabled(true), []);
  const assistant = useAssistant(scope, disable);

  // Done in handlers rather than effects, because StrictMode runs effects twice and would push twice
  const open = useCallback(() => {
    setIsOpen(true);
    setCollapsed(false);
    pushPanelEntry();
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
    popPanelEntry();
  }, []);

  const registerScope = useCallback((next: AssistantScope) => setScope(next), []);

  const clearScope = useCallback(() => {
    setScope(undefined);
    setIsOpen(false);
  }, []);

  return (
    <AssistantContext.Provider
      value={{
        ...assistant,
        isOpen,
        isCollapsed,
        isDisabled,
        scope,
        open,
        close,
        setCollapsed,
        registerScope,
        clearScope
      }}
    >
      {children}
    </AssistantContext.Provider>
  );
}
