import { useEffect } from 'react';
import type { AssistantScope } from '../contexts/AssistantContext';
import { useAssistantContext } from './useAssistantContext';

export function useAssistantScope(scope: AssistantScope) {
  const { registerScope, clearScope } = useAssistantContext();

  useEffect(() => {
    registerScope(scope);
  }, [scope, registerScope]);

  // Separate from registering so a refreshed scope does not end the conversation in between
  useEffect(() => clearScope, [clearScope]);
}
