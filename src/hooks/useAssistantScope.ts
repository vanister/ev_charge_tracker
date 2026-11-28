import { useEffect } from 'react';
import type { AssistantScope } from '../types/assistant-types';
import { useAssistantContext } from './useAssistantContext';

export function useAssistantScope(scope: AssistantScope | undefined) {
  const { registerScope, clearScope } = useAssistantContext();

  useEffect(() => {
    if (scope) {
      registerScope(scope);
    }
  }, [scope, registerScope]);

  // Separate from registering so a refreshed scope does not close the panel in between
  useEffect(() => clearScope, [clearScope]);
}
