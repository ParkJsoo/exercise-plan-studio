// The quote and tool endpoints always use the fixed local model.
export const fixedModel = 'qwen3:4b-instruct-2507-q4_K_M';
export const modelNames: ReadonlyMap<string, string> = new Map([
  [fixedModel, 'Qwen3 4B'],
  ['qwen3:8b-q4_K_M', 'Qwen3 8B'],
  ['qwen3:14b-q4_K_M', 'Qwen3 14B'],
  ['qwen3.5:9b', 'Qwen3.5 9B'],
  ['gemma4:e4b', 'Gemma 4 E4B'],
]);
