import { PROVIDERS } from "./providers.js";
import { validateAnalysis } from "./schema.js";
import { buildSystemPrompt, buildUserPrompt, buildRetryPrompt } from "./prompt.js";
import { estimateCost } from "./pricing.js";

export function parseAndValidate(text, validIds) {
  let value;
  try {
    value = JSON.parse(text);
  } catch (e) {
    return { value: null, errors: [`Reply is not parseable JSON: ${e.message}`] };
  }
  return { value, errors: validateAnalysis(value, validIds) };
}

// Streams one analysis; on validation failure, retries exactly once with the errors fed back to the model.
export async function analyze({ provider, model, apiKey, jd, profile, onText, onAttempt, signal }) {
  const validIds = new Set(profile.experiences.map((e) => e.id));
  const system = buildSystemPrompt();
  const messages = [{ role: "user", content: buildUserPrompt(jd, profile) }];
  const usage = { inputTokens: 0, outputTokens: 0 };
  const attempts = [];
  const start = performance.now();
  let ttftMs = null;

  for (let attempt = 1; attempt <= 2; attempt++) {
    onAttempt?.(attempt, attempts.at(-1)?.errors ?? []);
    const reply = await PROVIDERS[provider].stream({
      apiKey,
      model,
      system,
      messages,
      signal,
      onText: (chunk) => {
        ttftMs ??= performance.now() - start;
        onText?.(chunk);
      },
    });
    usage.inputTokens += reply.usage.inputTokens;
    usage.outputTokens += reply.usage.outputTokens;

    const { value, errors } = parseAndValidate(reply.text, validIds);
    attempts.push({ attempt, text: reply.text, value, errors });
    if (errors.length === 0) break;
    messages.push({ role: "assistant", content: reply.text }, { role: "user", content: buildRetryPrompt(errors) });
  }

  const last = attempts.at(-1);
  const valid = last.errors.length === 0;
  return {
    provider,
    model,
    valid,
    firstTryValid: attempts[0].errors.length === 0,
    retried: attempts.length > 1,
    analysis: valid ? last.value : null,
    attempts,
    usage,
    latencyMs: Math.round(performance.now() - start),
    ttftMs: ttftMs === null ? null : Math.round(ttftMs),
    costUsd: estimateCost(model, usage),
  };
}
