import { createContext } from 'react';
import type { AssistantArea } from '../../shared/assistant-types';
import type {
  AssistantMessage,
  AssistantPanelSize,
  ClientAssistantArea
} from '../types/assistant-types';

export type AssistantContextValue = {
  // The active area's messages
  messages: AssistantMessage[];
  activeArea: AssistantArea;
  isOpen: boolean;
  panelSize: AssistantPanelSize;
  isSending: boolean;
  isDisabled: boolean;
  open: () => void;
  close: () => void;
  togglePanelSize: () => void;
  newConversation: () => void;
  activate: (area: AssistantArea) => void;
  send: (msg: string, assistantArea: ClientAssistantArea) => Promise<void>;
  approve: (messageId: string) => Promise<void>;
  approveLookup: (messageId: string, assistantArea: ClientAssistantArea) => Promise<void>;
  discard: (messageId: string) => void;
};

export const AssistantContext = createContext<AssistantContextValue | null>(null);
