import { createContext } from 'react';
import type { AssistantScope, UseAssistantResult } from '../types/assistant-types';

export type AssistantContextValue = UseAssistantResult & {
  isOpen: boolean;
  isCollapsed: boolean;
  isDisabled: boolean;
  scope: AssistantScope | undefined;
  open: () => void;
  close: () => void;
  setCollapsed: (value: boolean) => void;
  registerScope: (scope: AssistantScope) => void;
  clearScope: () => void;
};

export const AssistantContext = createContext<AssistantContextValue | null>(null);
