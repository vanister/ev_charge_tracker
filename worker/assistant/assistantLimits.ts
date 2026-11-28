export {
  MAX_FIND_SESSIONS_RESULTS,
  MAX_HISTORY_TURNS,
  MAX_MESSAGE_CHARS,
  TOOLS_VERSION
} from '../../shared/assistant-tools';

// The only place the model is named, so a swap is a one-line change
export const MODEL_NAME = '@cf/google/gemma-4-26b-a4b-it';
export const PROMPT_VERSION = '1';
export const MAX_REQUEST_BYTES = 32 * 1024;
export const MAX_OUTPUT_TOKENS = 512;
export const MAX_TOOL_CALLS_PER_MESSAGE = 2;
