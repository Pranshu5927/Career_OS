import { readSSE } from "./sse.js";

// Every provider exposes the same interface:
//   stream({ apiKey, model, system, messages, onText, signal }) -> { text, usage: { inputTokens, outputTokens } }
// messages: [{ role: "user" | "assistant", content: string }]
export const PROVIDERS = {
  gemini: { label: "Gemini", stream: streamGemini },
  openai: { label: "OpenAI", stream: streamOpenAI },
};

async function httpError(response) {
  const body = await response.text();
  const error = new Error(`HTTP ${response.status}: ${body.slice(0, 400)}`);
  error.status = response.status;
  return error;
}

async function streamGemini({ apiKey, model, system, messages, onText, signal }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
  const response = await fetch(url, {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
      generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
    }),
  });
  if (!response.ok) throw await httpError(response);

  let text = "";
  const usage = { inputTokens: 0, outputTokens: 0 };
  for await (const event of readSSE(response)) {
    for (const part of event.candidates?.[0]?.content?.parts ?? []) {
      if (part.text && !part.thought) {
        text += part.text;
        onText?.(part.text);
      }
    }
    if (event.usageMetadata) {
      const u = event.usageMetadata;
      usage.inputTokens = u.promptTokenCount ?? 0;
      // Thinking tokens are billed as output.
      usage.outputTokens = (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0);
    }
  }
  return { text, usage };
}

async function streamOpenAI({ apiKey, model, system, messages, onText, signal }) {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      stream: true,
      stream_options: { include_usage: true },
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, ...messages],
    }),
  });
  if (!response.ok) throw await httpError(response);

  let text = "";
  const usage = { inputTokens: 0, outputTokens: 0 };
  for await (const event of readSSE(response)) {
    const chunk = event.choices?.[0]?.delta?.content;
    if (chunk) {
      text += chunk;
      onText?.(chunk);
    }
    if (event.usage) {
      usage.inputTokens = event.usage.prompt_tokens ?? 0;
      usage.outputTokens = event.usage.completion_tokens ?? 0;
    }
  }
  return { text, usage };
}
