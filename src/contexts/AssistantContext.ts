import { createContext } from 'react';
import type { AssistantArea, SessionContext } from '../../shared/assistant-contracts';
import type { ProposeSessionArgs } from '../../shared/assistant-tools';
import type { Result } from '../../shared/result-types';
import type {
  ApprovalCard,
  AssistantMessage,
  AssistantMode,
  AssistantPanelSize,
  ProposalOutcome
} from '../types/assistant-types';

// What a page hands the assistant so it can build context and apply proposals for that page
export type AssistantScope = {
  area: AssistantArea;
  mode: AssistantMode;
  buildContext: () => SessionContext;
  onProposal: (args: ProposeSessionArgs) => ProposalOutcome;
  approve: (card: ApprovalCard) => Promise<Result<void>>;
  openInForm: (card: ApprovalCard) => void;
};

export type AssistantContextValue = {
  scope: AssistantScope | undefined;
  messages: AssistantMessage[];
  isOpen: boolean;
  panelSize: AssistantPanelSize;
  isSending: boolean;
  isDisabled: boolean;
  open: () => void;
  close: () => void;
  togglePanelSize: () => void;
  send: (text: string) => Promise<void>;
  approve: (messageId: string) => Promise<void>;
  discard: (messageId: string) => void;
  openInForm: (messageId: string) => void;
  registerScope: (scope: AssistantScope) => void;
  clearScope: () => void;
};

export const AssistantContext = createContext<AssistantContextValue | null>(null);
