// USD per 1M tokens, standard (non-batch) paid-tier list prices, checked Dec 2026.
// Gemini's free tier costs $0; these numbers give the paid-equivalent cost.
// Add an entry here whenever OPENAI_MODEL or GEMINI_MODEL in .env changes, otherwise cost shows "–".
export const PRICING = {
  "gemini-3.5-flash-lite": { input: 0.3, output: 2.5 },
  "gpt-5.4-mini": { input: 0.75, output: 4.5 },
};

export function estimateCost(model, usage) {
  const price = PRICING[model];
  if (!price) return null;
  return (usage.inputTokens * price.input + usage.outputTokens * price.output) / 1e6;
}
