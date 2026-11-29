import { createContext } from 'react';
import type { ChargingSessionRecord } from '../data/data-types';
import type { AssistantMessage, AssistantPanelSize } from '../types/assistant-types';

export type AssistantContextValue = {
  messages: AssistantMessage[];
  isOpen: boolean;
  panelSize: AssistantPanelSize;
  isSending: boolean;
  isDisabled: boolean;
  // Bumped after each approved card is saved, so the sessions list knows to reload
  approvedCount: number;
  open: () => void;
  close: () => void;
  togglePanelSize: () => void;
  newConversation: () => void;
  send: (msg: string, sessionsInView: ChargingSessionRecord[]) => Promise<void>;
  approve: (messageId: string) => Promise<void>;
  discard: (messageId: string) => void;
};

export const AssistantContext = createContext<AssistantContextValue | null>(null);
