import { useContext } from 'react';
import { AssistantContext } from '../contexts/AssistantContext';

export function useAssistantContext() {
  const context = useContext(AssistantContext);

  if (!context) {
    throw new Error('useAssistantContext must be used within AssistantProvider');
  }

  return context;
}
