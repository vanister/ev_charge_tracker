// Hand-written in the documented OpenAI-style format, not captured from a live call
export const SAMPLE_STREAM = [
  'data: {"id":"id-1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":"Logging "}}]}',
  'data: {"id":"id-1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":"that now."}}]}',
  'data: {"id":"id-1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call_1","type":"function","function":{"name":"proposeSession","arguments":""}}]}}]}',
  'data: {"id":"id-1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":"{\\"action\\":\\"create\\","}}]}}]}',
  'data: {"id":"id-1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":"\\"energyKwh\\":30}"}}]}}]}',
  'data: [DONE]'
].join('\n\n');
